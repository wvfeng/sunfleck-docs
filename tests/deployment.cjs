const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const path = require('node:path');
const { createRequire } = require('node:module');
const { gunzipSync } = require('node:zlib');
const modules = process.env.SUNFLECK_BROWSER_TEST_MODULES || 'tests/web';
const { chromium } = createRequire(path.resolve(modules, 'package.json'))('playwright-core');

async function checkPackage(request, base, manifest) {
  const files = new Map(manifest.files.map(file => [file.path, file]));
  const directory = path.posix.dirname(manifest.entry);
  for (const script of ['main.js', 'sunfleck.js', 'host.js', 'renderer.js', 'text-input.js', 'assets.js']) {
    const name = directory + '/' + script;
    assert.ok(files.has(name), 'Missing versioned ' + script);
    const module = await request.get(new URL(name, base).href);
    assert.equal(module.status(), 200, name);
    assert.match(module.headers()['content-type'], /javascript/i);
    assert.equal(createHash('sha256').update(await module.body()).digest('hex'), files.get(name).sha256, name);
    await module.dispose();
  }
  for (const role of ['wasm', 'font', 'mono', 'fallback']) {
    const payload = manifest.payloads[role];
    assert.ok(payload.parts.length, 'Missing ' + role);
    const chunks = [];
    for (const part of payload.parts) {
      assert.equal(part.path, 'assets/' + role + '-' + part.sha256.slice(0, 20) + '.bin');
      assert.ok(part.bytes > 0 && part.bytes <= 512 * 1024, part.path);
      assert.deepEqual(files.get(part.path), part, part.path);
      const response = await request.get(new URL(part.path, base).href);
      assert.equal(response.status(), 200, part.path);
      const compressed = await response.body();
      await response.dispose();
      assert.equal(compressed.length, part.bytes, part.path);
      assert.equal(createHash('sha256').update(compressed).digest('hex'), part.sha256, part.path);
      chunks.push(compressed);
    }
    // bundle.py splits a single gzip stream in manifest order.
    const bytes = gunzipSync(Buffer.concat(chunks));
    assert.equal(bytes.length, payload.bytes, role + ' uncompressed length');
    if (role === 'wasm') {
      assert.equal(bytes.subarray(0, 8).toString('hex'), '0061736d01000000', 'WebAssembly header');
    }
  }
  if (files.has('sunfleck.wasm')) {
    const wasm = await request.get(new URL('sunfleck.wasm', base).href);
    assert.match(wasm.headers()['content-type'], /application\/wasm/);
  }
}

async function run() {
  const base = process.argv[2] || 'http://127.0.0.1:8791/nested/guide/';
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, reducedMotion: 'no-preference' });
    const manifest = await (await page.request.get(new URL('resources.json', base).href)).json();
    assert.equal(manifest.version, 2);
    assert.match(manifest.entry, /^assets\/[a-f0-9]{20}\/main\.js$/);
    const sitePath = name => new URL(name, base).pathname;
    const entry = sitePath(manifest.entry);
    const parts = role => manifest.payloads[role].parts.map(part => sitePath(part.path));
    const required = [...parts('wasm'), ...parts('font'), ...parts('mono')];
    const fallback = new Set(parts('fallback'));
    const stale = new Set(['main.js', 'host.js', 'renderer.js', 'text-input.js', 'sunfleck.js', 'assets.js',
      'sunfleck.wasm', 'sunfleck.data', 'resources.json', 'blue-marble.jpg'].map(sitePath));
    const traffic = [];
    page.on('request', request => traffic.push(new URL(request.url())));
    const ready = async id => {
      await page.waitForFunction(id => document.body?.dataset.page === id && document.body.dataset.ready === 'true', id);
      assert.ok(await page.locator('#loading').isHidden());
      assert.equal(await page.locator('#status').textContent(), '');
    };
    const initial = new URL('?verify=1&check=cache#/Button', base).href;
    const assertBoot = () => {
      const loaded = new Set(traffic.map(url => url.pathname));
      for (const file of [entry, ...required]) assert.ok(loaded.has(file), 'Missing request for ' + file);
      assert.deepEqual([...loaded].filter(file => stale.has(file) || fallback.has(file) || file.includes('blue-marble')), []);
    };

    // Hold a single transfer. Progress while it is pending requires real parallel downloads.
    let resume;
    const gate = new Promise(resolve => { resume = resolve; });
    let held;
    const intercept = url => stale.has(url.pathname) || required.includes(url.pathname);
    await page.route(intercept, async route => {
      const file = new URL(route.request().url()).pathname;
      if (stale.has(file)) return route.fulfill({ status: 200, body: 'throw new Error("stale deployment")' });
      if (!held) {
        held = file;
        await gate;
      }
      await route.continue();
    });
    try {
      await page.goto(initial, { waitUntil: 'commit' });
      await page.locator('#loading').waitFor();
      await page.waitForFunction(() => document.querySelector('.sun').getAnimations().some(a =>
        a.playState === 'running' && a.currentTime > 0));
      await page.waitForFunction(() => {
        const value = Number(document.querySelector('[role="progressbar"]').getAttribute('aria-valuenow'));
        return value > 0 && value < 100 && document.querySelector('#percent').textContent === value + '%';
      });
      assert.ok((await page.locator('#stage').innerText()).trim());
      assert.ok(held && traffic.some(url => required.includes(url.pathname) && url.pathname !== held));
    } finally {
      resume();
    }
    await ready('Button');
    assertBoot();
    await page.unroute(intercept);
    await page.reload();
    await ready('Button');
    assertBoot();

    // Chromium hard reload, equivalent to Ctrl+F5. No route handlers disable caching here.
    traffic.length = 0;
    const session = await page.context().newCDPSession(page);
    await Promise.all([
      page.waitForEvent('framenavigated', frame => frame === page.mainFrame()),
      session.send('Page.reload', { ignoreCache: true }),
    ]);
    await session.detach();
    await ready('Button');
    assert.equal(page.url(), initial);
    assertBoot();
    const photo = page.waitForResponse(response => new URL(response.url()).pathname.includes('blue-marble'));
    await page.evaluate(() => { location.hash = '#/Image'; });
    assert.equal((await photo).status(), 200);
    await ready('Image');
    await page.waitForFunction(() => window.documentation.snapshot().views[0].nodes.some(node =>
      node.name === '阿波罗 17 号拍摄的地球 · NASA'));
    await page.evaluate(() => { location.hash = '#/does-not-exist'; });
    await ready('not-found');
    await page.goto(new URL('?verify=1#/Icon', base).href);
    await ready('Icon');
    await page.goto(new URL('?verify=1#/missing-component', base).href);
    await ready('not-found');
    await page.evaluate(() => { location.hash = '#/quick'; });
    await ready('quick');
    const failure = page.locator('#failure button');
    const target = parts('wasm')[0];
    const selected = url => url.pathname === target;
    const unavailable = route => route.fulfill({ status: 503, body: 'unavailable' });
    const attempts = [];
    await page.route(selected, route => {
      attempts.push(new URL(route.request().url()));
      // A truncated transfer can return HTTP 200. Retry only the damaged part.
      return attempts.length === 1 ? route.fulfill({ status: 200, body: Buffer.from([31, 139]) }) : route.continue();
    });
    await page.reload();
    await ready('quick');
    assert.equal(attempts.length, 2, 'One automatic retry on transient failure');
    assert.ok(attempts[1].searchParams.get('_retry'), 'Retry must bypass the damaged cache entry');
    await page.unroute(selected);

    attempts.length = 0;
    await page.route(selected, route => {
      attempts.push(new URL(route.request().url()));
      return unavailable(route);
    });
    await page.reload();
    await failure.waitFor();
    assert.match(await page.locator('#status').textContent(), /HTTP 503/);
    assert.equal(attempts.length, 2, 'Stop retrying after the second failure');
    assert.ok(attempts[1].searchParams.get('_retry'));
    await page.unroute(selected);
    await failure.click();
    await ready('quick');
    const recovered = new URL(page.url());
    assert.equal(recovered.hash, '#/quick');
    assert.equal(recovered.searchParams.get('verify'), '1');
    assert.ok(recovered.searchParams.get('_retry'));

    // The inline bootstrap must still present recovery when the entry module cannot be imported.
    const boot = url => url.pathname === entry;
    await page.route(boot, unavailable);
    await page.goto(initial);
    await failure.waitFor();
    assert.ok((await page.locator('#status').textContent()).trim());
    await page.unroute(boot);
    await failure.click();
    await ready('Button');
    assert.equal(new URL(page.url()).searchParams.get('check'), 'cache');
    assert.equal(new URL(page.url()).hash, '#/Button');
    assert.deepEqual(traffic.filter(url => stale.has(url.pathname)), []);
    await checkPackage(page.request, base, manifest);
    console.log('Versioned assets, progress, reload, deferred image, deep links and load recovery passed.');
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
