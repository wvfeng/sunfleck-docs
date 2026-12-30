import createModule from './sunfleck.js';
import { attachHost, loadHostedFont } from './host.js';
import assets from './assets.js';

const loading = window.docLoading;
const retryToken = new URL(location.href).searchParams.get('_retry');
function assetUrl(path) {
  const url = new URL('../../' + path, import.meta.url);
  if (retryToken) url.searchParams.set('_retry', retryToken);
  return url;
}

async function readPart(part, progress, signal) {
  // Track the high water mark per request so retrying a damaged chunk doesn't
  // count its bytes twice or make the progress bar jump backwards.
  let reported = 0;
  for (let attempt = 0; ; ++attempt) {
    const url = assetUrl(part.path);
    if (attempt) url.searchParams.set('_retry', Math.random().toString(36).slice(2));
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal.addEventListener('abort', abort, { once: true });
    const timeout = setTimeout(abort, 30000);
    try {
      const response = await fetch(url, { signal: controller.signal, cache: attempt ? 'reload' : 'default' });
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${part.path}`);
      const reader = response.body.getReader();
      const bytes = new Uint8Array(part.bytes);
      let offset = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        bytes.set(value, offset);
        offset += value.length;
        if (offset > reported) {
          progress?.(offset - reported);
          reported = offset;
        }
      }
      if (offset !== part.bytes) throw new Error(`Incomplete download: ${part.path}`);
      if (globalThis.crypto?.subtle) {
        const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
        if (Array.from(hash, n => n.toString(16).padStart(2, '0')).join('') !== part.sha256) {
          throw new Error(`Asset mismatch: ${part.path}`);
        }
      }
      return bytes;
    } catch (error) {
      controller.abort();
      if (signal.aborted || attempt) throw error;
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
    }
  }
}

async function unpack(payload, progress) {
  if (!globalThis.DecompressionStream) throw new Error('请使用支持 gzip 解压的新版浏览器。');
  const chunks = new Array(payload.parts.length);
  const group = new AbortController();
  let next = 0;
  async function worker() {
    while (!group.signal.aborted && next < chunks.length) {
      const index = next++;
      chunks[index] = await readPart(payload.parts[index], progress, group.signal);
    }
  }
  try {
    await Promise.all(Array.from({ length: Math.min(4, chunks.length) }, worker));
  } catch (error) {
    // A failed chunk makes the whole gzip stream unusable.
    group.abort();
    throw error;
  }
  const stream = new Blob(chunks).stream().pipeThrough(new DecompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  if (bytes.length !== payload.bytes) throw new Error('解压后的资源大小不符。');
  return bytes;
}

function installFont(role, bytes) {
  const pointer = module._sf_alloc(bytes.length);
  if (!pointer) throw new Error('Out of memory');
  try {
    module.HEAPU8.set(bytes, pointer);
    check(module._sf_font(role, pointer, bytes.length), 'font');
  } finally {
    module._sf_free(pointer);
  }
}

let fullFont;
const covered = new Set(assets.characters);
function ensureInputFont(text) {
  if (fullFont) return;
  for (const char of text) {
    if (char <= ' ' || covered.has(char)) continue;
    fullFont = unpack(assets.payloads.fallback).then(async bytes => {
      installFont(0, bytes);
      await loadHostedFont(bytes);
      host?.paint();
    }).catch(error => {
      fullFont = undefined;
      console.warn('无法加载补充字体', error);
    });
    break;
  }
}

async function startRuntime() {
  const { wasm, font, mono } = assets.payloads;
  const total = [wasm, font, mono].flatMap(p => p.parts).reduce((n, part) => n + part.bytes, 0);
  let loaded = 0;
  const progress = delta => loading.progress(loaded += delta, total, '正在下载文档和字体');
  progress(0);
  const runtime = unpack(wasm, progress).then(wasmBinary => createModule({ wasmBinary }));
  const uiFont = unpack(font, progress).then(async bytes => {
    await loadHostedFont(bytes);
    return bytes;
  });
  const [instance, normal, code] = await Promise.all([runtime, uiFont, unpack(mono, progress)]);
  loading.progress(total, total, '正在绘制页面');
  module = instance;
  installFont(0, normal);
  installFont(1, code);
}

const canvas = document.querySelector('canvas');
const status = document.querySelector('#status');
let module;
let host;

function check(result, stage) {
  if (result !== 0) throw new Error(`Sunfleck ${stage}: ${result}`);
}

function withText(text, callback) {
  const bytes = new TextEncoder().encode(text);
  const pointer = module._sf_alloc(bytes.length + 1);
  if (!pointer) throw new Error('Out of memory');
  try {
    module.HEAPU8.set(bytes, pointer);
    module.HEAPU8[pointer + bytes.length] = 0;
    return callback(pointer, bytes.length);
  } finally {
    module._sf_free(pointer);
  }
}

function route() {
  const id = location.hash.replace(/^#\//, '').split('?')[0];
  if (id === '' || id === 'home') return 'overview';
  try { return decodeURIComponent(id); } catch { return 'not-found'; }
}

function updatePage() {
  document.body.dataset.page = module.UTF8ToString(module._sf_route());
  document.title = module.UTF8ToString(module._sf_title()) + ' · Sunfleck';
  status.textContent = '';
  host?.paint();
}

let imageReady;
function ensureImage() {
  imageReady ??= loadSampleImage().catch(error => {
    imageReady = undefined;
    throw error;
  });
  return imageReady;
}

async function navigate() {
  const target = route();
  try {
    if (target === 'Image') await ensureImage();
    if (target !== route()) return;
    check(withText(target, id => module._sf_navigate(id)), 'navigation');
    updatePage();
  } catch (error) {
    if (target !== route()) return;
    status.textContent = '暂时无法打开页面，请重试。';
    console.error(error);
  }
}

function drain() {
  const action = module.UTF8ToString(module._sf_action());
  if (!action) return;
  const value = module.UTF8ToString(module._sf_action_value());
  if (action === 'navigate') {
    if (route() === value) queueMicrotask(navigate);
    else location.hash = '#/' + value;
  } else if (action === 'copy') {
    const show = text => {
      status.textContent = text;
      setTimeout(() => { if (status.textContent === text) status.textContent = ''; }, 2200);
    };
    if (navigator.clipboard) navigator.clipboard.writeText(value).then(() => show('已复制代码'), () => show('复制失败'));
    else show('当前站点无法访问剪贴板');
  } else if (action === 'external') {
    window.open(value, '_blank', 'noopener,noreferrer');
  }
}

async function loadSampleImage() {
  const response = await fetch(assetUrl(assets.image));
  if (!response.ok) throw new Error(`HTTP ${response.status}: blue-marble.jpg`);
  const bitmap = await createImageBitmap(await response.blob());
  let pixels;
  const width = Math.min(360, bitmap.width);
  const height = Math.max(1, Math.round(bitmap.height * width / bitmap.width));
  try {
    const surface = document.createElement('canvas');
    surface.width = width;
    surface.height = height;
    const context = surface.getContext('2d');
    context.drawImage(bitmap, 0, 0, width, height);
    pixels = context.getImageData(0, 0, width, height).data;
  } finally {
    bitmap.close();
  }
  const pointer = module._sf_alloc(pixels.length);
  if (!pointer) throw new Error('Image allocation failed');
  try {
    module.HEAPU8.set(pixels, pointer);
    check(module._sf_sample_image(pointer, width, height), 'sample image');
  } finally {
    module._sf_free(pointer);
  }
}

try {
  await startRuntime();
  if (route() === 'Image') await ensureImage();
  check(withText(route(), id => module._sf_start(id)), 'start');
  host = attachHost(document.querySelector('canvas'), {
    wasmModule: module,
    setRenderMode: mode => module._sf_render_mode(mode),
    commands: () => {
      const sizePointer = module._sf_alloc(4);
      if (!sizePointer) throw new Error('Command allocation failed');
      try {
        const pointer = module._sf_draw_commands(sizePointer);
        const size = new DataView(module.HEAPU8.buffer).getUint32(sizePointer, true);
        if (!pointer || !size) throw new Error('Draw commands unavailable');
        return module.HEAPU8.subarray(pointer, pointer + size);
      } finally { module._sf_free(sizePointer); }
    },
    selectView: id => module._sf_select_view(id),
    snapshot: () => JSON.parse(module.UTF8ToString(module._sf_snapshot())),
    semanticAction: (id, action) => withText(id, pointer => module._sf_semantic_action(pointer, action)),
    resize: (w, h, dpi) => module._sf_resize(w, h, dpi),
    pointer: (kind, x, y) => module._sf_pointer(kind, x, y),
    key: (kind, shift) => module._sf_key(kind, shift),
    focus: value => module._sf_focus(value),
    scroll: (x, y, dy) => module._sf_scroll(x, y, dy),
    contextMenu: (x, y) => module._sf_context_menu(x, y),
    readText: () => {
      const state = JSON.parse(module.UTF8ToString(module._sf_text_read()));
      if (state?.error) throw new Error(`Text read failed: ${state.error}`);
      return state;
    },
    updateText: (session, revision, text, first, last, backward) => {
      ensureInputFont(text);
      return withText(text, (pointer, size) => module._sf_text_update(session, revision, pointer, size, first, last, backward));
    },
    previewText: (session, revision, text, first, last, backward, cs, ce) =>
      withText(text, (pointer, size) => module._sf_text_preview(session, revision, pointer, size, first, last, backward, cs, ce)),
    hitText: (session, revision, x, y) => module._sf_text_hit(session, revision, x, y),
    scrollText: (session, revision, dx, dy) => module._sf_text_scroll(session, revision, dx, dy),
    tick: () => { const result=module._sf_tick(); queueMicrotask(drain); return result; },
    pixels: (w, h) => {
      // Reacquire after every native call: memory growth invalidates old views.
      const pointer = module._sf_pixels();
      return module.HEAPU8.subarray(pointer, pointer + w * h * 4);
    },
    stop: () => module._sf_stop(),
  });

  window.addEventListener('hashchange', navigate);
  document.addEventListener('copy', event => {
    if (document.activeElement !== canvas || !event.clipboardData) return;
    check(module._sf_select_view(0), 'select main view');
    const selected = module.UTF8ToString(module._sf_selected_text());
    if (!selected) return;
    event.clipboardData.setData('text/plain', selected);
    event.preventDefault();
  });
  canvas.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' && !event.buttons) {
      check(module._sf_select_view(0), 'select main view');
      check(module._sf_pointer(1, -1, -1), 'clear hover');
    }
  });
  const previewKeys = { Escape: 4, ArrowLeft: 5, ArrowRight: 6, ArrowUp: 7, ArrowDown: 8, Home: 9, End: 10 };
  window.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      canvas.focus({ preventScroll: true });
      module._sf_search_focus();
      host.paint();
      return;
    }
    if (event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey ||
        event.shiftKey || !event.target.matches?.('input[data-sunfleck-editor]')) return;
    const key = previewKeys[event.key];
    if (key !== undefined && module._sf_input_key?.(key)) {
      event.preventDefault();
      check(module._sf_key(key, 0), 'preview key');
      host.paint();
    }
  }, true);
  if (new URL(location.href).searchParams.has('verify')) {
    window.documentation = { snapshot: () => JSON.parse(module.UTF8ToString(module._sf_snapshot())) };
  }
  updatePage();
  document.body.dataset.ready = 'true';
} catch (error) {
  loading.fail(error);
  console.error(error);
}
