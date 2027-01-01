const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createRequire } = require('node:module');
const modules = process.env.SUNFLECK_BROWSER_TEST_MODULES || 'tests/web';
const { chromium } = createRequire(path.resolve(modules, 'package.json'))('playwright-core');

async function nodes(page) {
  return page.evaluate(() => window.documentation.snapshot().views[0].nodes);
}

async function waitForText(page, name, present = true) {
  await page.waitForFunction(({ name, present }) => {
    const visible = window.documentation.snapshot().views[0].nodes.some(node => node.name === name);
    return visible === present;
  }, { name, present });
}

async function click(page, name) {
  await waitForText(page, name);
  const node = (await nodes(page)).find(item => item.name === name && item.enabled);
  assert.ok(node, name);
  await page.mouse.click(node.x + node.width / 2, node.y + node.height / 2);
}

async function route(page, id) {
  await page.waitForFunction(id => document.body.dataset.page === id, id);
}

async function dragAndCopy(page, node, width) {
  await page.evaluate(() => {
    delete document.body.dataset.copied;
    window.addEventListener('copy', event => {
      document.body.dataset.copied = event.clipboardData.getData('text/plain');
    }, { once: true });
  });
  await page.mouse.move(node.x + 1, node.y + 10);
  await page.mouse.down();
  await page.mouse.move(node.x + width, node.y + 10, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.press('Control+c');
  return page.locator('body').getAttribute('data-copied');
}

async function checkControlExamples(page, output, renderer) {
  const visit = async id => {
    await page.evaluate(id => { location.hash = '#/' + id; }, id);
    await route(page, id);
  };
  const configure = async (label, option) => {
    const snapshot = await nodes(page);
    const title = snapshot.find(node => node.name === label);
    const picker = snapshot.find(node => node.role === 'button' && node.y === title.y && node.x > title.x);
    assert.ok(picker, label);
    await page.mouse.click(picker.x + picker.width - 12, picker.y + 16);
    await click(page, option);
    await waitForText(page, option, false);
  };
  const checkCode = async expected => {
    await click(page, '查看代码');
    await waitForText(page, '收起代码');
    assert.ok((await nodes(page)).some(node => node.role === 'status' && node.name.includes(expected)), expected);
  };
  const checkRange = async (role, min, max, value) => {
    const control = (await nodes(page)).find(node => node.role === role && node.number === value);
    assert.ok(control, role + ' missing from accessibility snapshot');
    assert.deepEqual([control.minimum, control.maximum], [min, max], role);
    const element = page.locator(`[role="${role}"][aria-valuenow="${value}"][aria-valuemin="${min}"][aria-valuemax="${max}"]`).first();
    await element.waitFor({ state: 'attached' });
    if (role === 'progressbar') {
      assert.equal(await element.evaluate(node => node.matches('button,[tabindex]')), false, 'Progress is read-only');
    }
  };
  for (const id of ['CheckBox', 'Switch', 'ToggleButton', 'RadioButton']) {
    await visit(id);
    if (id === 'CheckBox') {
      const snapshot = await nodes(page);
      for (const [label, state] of [['保存本地设置', true], ['启动时打开', false], ['同步文件夹（部分选中）', 'mixed']]) {
        const control = snapshot.find(node => node.role === 'checkbox' && node.name === label);
        assert.equal(control?.checked, state, label);
        await page.getByRole('checkbox', { name: label, exact: true })
          .and(page.locator(`[aria-checked="${state}"]`)).first().waitFor({ state: 'attached' });
      }
      await configure('高度', '72');
      assert.equal((await nodes(page)).find(node => node.name === '保存本地设置').height, 72);
      await page.screenshot({ path: path.join(output, renderer + '-checkbox.png') });
    }
    await checkCode('IsChecked="true"');
    const waitForValue = value => page.waitForFunction(value =>
      window.documentation.snapshot().views[0].nodes.some(node =>
        node.role === 'status' && /<\w+ Id="preview-target"[^>]* IsChecked="(true|false|null)"/.exec(node.name)?.[1] === value), value);
    if (id === 'CheckBox' || id === 'ToggleButton') {
      await configure('选中', '半选');
      await waitForValue('null');
      await configure('选中', '未选中');
    } else {
      await click(page, '选中');
    }
    await waitForValue('false');
    await click(page, '恢复默认');
    await waitForValue('true');
    if (id === 'CheckBox') {
      await click(page, '保存本地设置');
      await waitForValue('null');
      await click(page, '恢复默认');
      await waitForValue('true');
      await click(page, 'API');
      await click(page, 'IsChecked');
      await page.waitForFunction(() => window.documentation.snapshot().views[0].nodes.some(node =>
        node.name.startsWith('IsChecked ·') && node.name.includes('ToggleButton')));
    }
  }
  await visit('ProgressBar');
  await checkRange('progressbar', 0, 200, 62);
  await configure('最小值', '20');
  await configure('最大值', '400');
  await checkRange('progressbar', 20, 400, 62);
  await click(page, '恢复默认');
  await checkRange('progressbar', 0, 200, 62);
  await visit('Slider');
  await configure('最小值', '-10');
  await configure('步长', '0.125');
  await configure('预设值', '-1.25');
  await waitForText(page, '当前值 -1.25');
  await checkRange('slider', -10, 200, -1.25);
  await checkCode('SmallChange="0.125" Value="-1.25"');
  await click(page, '收起代码');
  await click(page, '恢复默认');
  await checkRange('slider', 10, 200, 45);
  await configure('步长', '1');
  await configure('最大值', '400');
  await checkRange('slider', 10, 400, 45);
  await checkCode('Maximum="400" SmallChange="1"');
  const slider = (await nodes(page)).find(node => node.role === 'slider');
  await page.mouse.click(slider.x + slider.width - 16, slider.y + slider.height / 2);
  await page.waitForFunction(() => {
    const nodes = window.documentation.snapshot().views[0].nodes;
    const current = nodes.find(node => node.role === 'slider')?.number;
    return current > 100 && nodes.some(n => n.name === '当前值 ' + current) &&
      nodes.some(n => n.name.startsWith('<Slider ') && n.name.includes(`Value="${current}"`));
  });
  await configure('最大值', '100');
  await waitForText(page, '当前值 100');
  await checkRange('slider', 10, 100, 100);
  await visit('SpinBox');
  await configure('步长', '6');
  await checkRange('spinbutton', 1, 48, 13);
  await checkCode('SmallChange="6"');
  await visit('TreeItem');
  await click(page, '展开');
  await checkCode('IsExpanded="false"');
  await visit('Expander');
  const checkDetails = async direction => {
    const snapshot = await nodes(page);
    const header = snapshot.find(node => node.name === '构建详情');
    const body = snapshot.find(node => node.name === '已完成编译与测试。');
    assert.ok(header?.expanded && body, 'Expander shows its content');
    if (direction === 'Down') assert.ok(body.y >= header.y + header.height);
    if (direction === 'Up') assert.ok(body.y + body.height <= header.y);
    if (direction === 'Left') assert.ok(body.x + body.width <= header.x);
    if (direction === 'Right') assert.ok(body.x >= header.x + header.width);
  };
  await checkDetails('Down');
  await click(page, '构建详情');
  await waitForText(page, '已完成编译与测试。', false);
  assert.equal((await nodes(page)).find(n => n.name === '展开' && n.role === 'checkbox')?.checked, false);
  await click(page, '展开');
  await waitForText(page, '已完成编译与测试。');
  for (const [caption, direction] of [['向上', 'Up'], ['向左', 'Left'], ['向右', 'Right']]) {
    await configure('展开方向', caption);
    await checkDetails(direction);
  }
  await checkCode('ExpandDirection="Right"');
  await click(page, '恢复默认');
  await checkDetails('Down');
  await visit('ComboBox');
  await configure('选中索引', '2');
  await checkCode('SelectedIndex="2"');
  const combo = (await nodes(page)).find(node => node.role === 'button' && node.width === 210);
  assert.equal(combo.height, 36);
  await click(page, 'API');
  await click(page, 'SelectionBoxItemTemplate');
  await page.waitForFunction(() => window.documentation.snapshot().views[0].nodes.some(node =>
    node.name.startsWith('SelectionBoxItemTemplate ·')));
  const api = await nodes(page);
  for (const prefix of ['SelectionBoxItemTemplate ·', 'ItemsSource', '提供项目或数据行', '允许的子元素为']) {
    const cell = api.find(node => node.role === 'status' && node.name.startsWith(prefix));
    assert.ok(cell, prefix);
    const copied = await dragAndCopy(page, cell, 56);
    assert.ok(copied && cell.name.startsWith(copied), prefix + ' copy');
  }
  await click(page, '通用属性');
  await waitForText(page, 'Width');
  const width = (await nodes(page)).find(node => node.role === 'status' && node.name === 'Width');
  assert.equal(await dragAndCopy(page, width, 70), 'Width');

  await visit('ContextMenu');
  const anchor = (await nodes(page)).find(node => node.name.includes('右键打开菜单'));
  await page.mouse.click(anchor.x + 20, anchor.y + 16, { button: 'right' });
  await waitForText(page, '复制文件路径');
  await click(page, '固定到顶部');
  await waitForText(page, '已固定到顶部');
  await waitForText(page, '复制文件路径', false);

  await visit('Dialog');
  await configure('遮罩强度', '0.25');
  await click(page, '打开对话框');
  await click(page, '关闭');
  await waitForText(page, '关闭', false);
  await checkCode('OverlayOpacity="0.25"');
  await visit('InfoBar');
  const notice = (await nodes(page)).find(node => node.name === '设置已保存');
  assert.ok(notice.height >= 36 && notice.height <= 48);
  await configure('状态', '警告');
  await checkCode('Severity="Warning"');
  await visit('Ellipse');
  await configure('宽度', '180');
  await configure('高度', '120');
  await checkCode('Width="180" Height="120"');
  await visit('Line');
  await configure('终点 Y', '88');
  await checkCode('Y2="88"');
  await visit('Path');
  await configure('路径', '三次曲线');
  await checkCode('Data="M 8 80 C 56 0 176 96 232 16"');
  await click(page, 'API');
  await waitForText(page, 'Data');
  assert.ok(!(await nodes(page)).some(node => node.name === 'Text'));
}

async function checkInputExamples(page, output, renderer) {
  async function open(id, title, member) {
    await page.keyboard.press('Control+k');
    await page.keyboard.insertText(id);
    await click(page, id + ' ' + title);
    await route(page, id);
    await click(page, 'API');
    await waitForText(page, member);
    await click(page, '指南');
    await waitForText(page, '使用指南');
    await click(page, '示例');
    await click(page, '查看代码');
    await waitForText(page, '收起代码');
    const snippet = (await nodes(page)).find(node => node.role === 'status' &&
      node.name.includes(id === 'NumericBox' ? '<NumericBox ' : 'sunfleck::' + id));
    assert.ok(snippet, id + ' example code');
    await click(page, '收起代码');
    await waitForText(page, '查看代码');
  }
  async function focus() {
    const preview = (await nodes(page)).find(node => node.name === '实时预览');
    const editor = (await nodes(page)).find(node => node.role === 'textbox' && node.y > preview.y);
    assert.ok(editor, 'input preview editor');
    await page.mouse.click(editor.x + 28, editor.y + editor.height / 2);
    await page.waitForFunction(() => document.activeElement?.matches('input[data-sunfleck-editor]'));
  }
  async function replace(value) {
    await page.keyboard.press('Control+a');
    await page.keyboard.insertText(value);
  }
  async function checkWeekdays(day, column) {
    const snapshot = await nodes(page);
    const headers = snapshot.filter(n => n.role === 'status' && /^[一二三四五六日]$/.test(n.name))
      .sort((a, b) => a.x - b.x);
    assert.equal(headers.map(n => n.name).join(''), '一二三四五六日');
    const cell = snapshot.find(n => n.role === 'checkbox' && n.name === day);
    assert.ok(cell && Math.abs(cell.x - headers[column].x) < 2, 'date aligned with weekday');
  }
  const confirmed = value => waitForText(page, '已确认  ' + value);
  await open('NumericBox', '数值输入', 'DisplayDigits');
  await focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await confirmed('1.36');
  await replace('11');
  await page.keyboard.press('Enter');
  await confirmed('1.36  ·  请输入 −10 到 10 之间的数值');
  await page.keyboard.press('Escape');
  await confirmed('1.36');

  await open('EditableChoice', '可编辑选择', 'mode');
  await focus();
  await replace('京');
  await waitForText(page, '南京');
  assert.deepEqual((await nodes(page)).filter(n => n.role === 'option').map(n => n.name), ['北京', '南京']);
  await click(page, '南京');
  await confirmed('南京');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await confirmed('北京');

  await open('DatePicker', '日期选择', 'nullable');
  await focus();
  await replace('2023-02-29');
  await page.keyboard.press('Enter');
  await confirmed('2024-02-29  ·  日期无效，请检查年月日');
  await page.keyboard.press('Escape');
  await confirmed('2024-02-29');
  await click(page, '▼');
  await waitForText(page, '2024-02');
  await checkWeekdays('29', 3);
  await page.screenshot({ path: path.join(output, renderer + '-date-picker.png') });
  await click(page, '16');
  await confirmed('2024-02-16');
  await waitForText(page, '2024-02', false);

  await open('Calendar', '日历', 'firstDayOfWeek');
  await click(page, '›');
  await waitForText(page, '2024-03');
  await checkWeekdays('1', 4);
  await confirmed('2024-02-29');
  await click(page, '15');
  await confirmed('2024-03-15');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await confirmed('2024-03-16');
  await page.screenshot({ path: path.join(output, renderer + '-calendar.png') });
}

async function checkOverviewCombo(page) {
  const field = (await nodes(page)).find(node => node.role === 'button' && !node.name);
  assert.ok(field, 'overview ComboBox');
  await page.mouse.click(field.x + field.width - 12, field.y + field.height / 2);
  await waitForText(page, '日本語');
  const options = (await nodes(page)).filter(node => node.role === 'option' &&
    ['简体中文', 'English', '日本語'].includes(node.name));
  assert.deepEqual(options.map(node => node.name), ['简体中文', 'English', '日本語']);
  const gap = options[0].y - field.y - field.height;
  assert.ok(gap >= 0 && gap <= 10, 'dropdown anchored to field');
  await click(page, '日本語');
  await waitForText(page, 'English', false);
}

async function checkSpinner(page) {
  await page.evaluate(() => { location.hash = '#/Spinner'; });
  await route(page, 'Spinner');
  const snapshot = await nodes(page);
  const preview = snapshot.find(node => node.name === '实时预览');
  const clip = { x: preview.x, y: preview.y + preview.height, width: 96, height: 96 };
  const first = await page.screenshot({ clip });
  let changed = false;
  for (let i = 0; i < 4 && !changed; ++i) {
    await page.waitForTimeout(135);
    changed = !first.equals(await page.screenshot({ clip }));
  }
  assert.ok(changed, 'Spinner advances without input');
  for (const text of ['Spinner 加载指示器', '在无法计算完成比例时显示等待状态。']) {
    const block = snapshot.find(node => node.name === text && node.role === 'status');
    assert.ok(block, text);
    const copied = await dragAndCopy(page, block, 116);
    assert.ok(copied && text.startsWith(copied), 'select and copy ' + text);
  }
}

// Run separately from the navigation scenarios so we start with a fresh page and scroll state.
async function checkCatalog(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
  const failures = [];
  const directory = path.resolve(__dirname, '../site/content/components');
  const files = await fs.readdir(directory, { recursive: true });
  const ids = files.filter(file => file.endsWith('.fleck')).map(file => path.basename(file, '.fleck'));
  let panels = 0;
  page.on('pageerror', error => failures.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') failures.push(message.text());
  });
  try {
    await page.goto(new URL('?verify=1&renderer=canvas2d#/overview', base).href);
    await route(page, 'overview');
    for (const id of ids) {
      await page.evaluate(id => { location.hash = '#/' + id; }, id);
      await route(page, id);
      const snapshot = await nodes(page);
      assert.ok(snapshot.some(node => node.name === '实时预览'), id);
      if (snapshot.some(node => node.name === '配置')) {
        await click(page, '恢复默认');
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        ++panels;
      }
      assert.equal(await page.locator('#status').textContent(), '', id);
      assert.deepEqual(failures, [], id + ': ' + failures.join(', '));
    }
    console.log(`Loaded ${ids.length} Fleck pages and checked ${panels} settings panels`);
  } finally {
    await page.close();
  }
}

async function run() {
  const base = process.argv[2] || 'http://127.0.0.1:8790/';
  const output = process.argv[3] || 'out/documentation/evidence';
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  await fs.mkdir(output, { recursive: true });
  try {
    await checkCatalog(browser, base);
    for (const renderer of ['canvas2d', 'webgl2']) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(new URL(`?verify=1&renderer=${renderer}#/overview`, base).href);
      await route(page, 'overview');
      await click(page, '保存');
      await waitForText(page, '已保存');
      await click(page, '撤销');
      await waitForText(page, '保存');
      await page.screenshot({ path: path.join(output, renderer + '-overview.png') });
      await checkOverviewCombo(page);
      await checkSpinner(page);
      await page.setViewportSize({ width: 1280, height: 980 });
      await checkControlExamples(page, output, renderer);
      await page.setViewportSize({ width: 1280, height: 820 });
      await page.evaluate(() => { location.hash = '#/TextBox'; });
      await route(page, 'TextBox');
      const query = (await nodes(page)).find(node => node.role === 'textbox' && node.name === 'component-query');
      assert.ok(query, 'TextBox with a clear button');
      const mid = query.y + query.height / 2;
      await page.mouse.click(query.x + 30, mid);
      const editor = page.locator('input[data-sunfleck-editor]');
      assert.equal(await editor.inputValue(), 'Sunfleck');
      await page.mouse.click(query.x + query.width - 16, mid);
      await page.waitForFunction(() => document.activeElement?.matches('input[data-sunfleck-editor]') &&
        document.activeElement.value === '');
      await page.keyboard.insertText('new query');
      await page.keyboard.press('Enter');
      assert.equal(await editor.inputValue(), 'new query');
      await page.goto(new URL(`?verify=1&renderer=${renderer}#/Button`, base).href);
      await route(page, 'Button');
      const width = (await nodes(page)).find(node => node.name === '宽度');
      const picker = (await nodes(page)).find(node => node.role === 'button' && node.y === width.y && node.x > width.x);
      await page.mouse.click(picker.x + picker.width - 12, picker.y + 16);
      await click(page, '144');
      await page.waitForFunction(() => window.documentation.snapshot().views[0].nodes.some(node =>
        node.name === '确认' && node.width === 144));
      await click(page, '查看代码');
      await waitForText(page, '收起代码');
      const code = (await nodes(page)).find(node => node.role === 'status' && node.name.startsWith('<StackPanel'));
      assert.ok(code.name.includes('Width="144"'));
      assert.ok(code.name.includes('CommandParameter="已确认"'));
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
          writeText: async text => { document.body.dataset.fullSnippet = text; }
        }});
      });
      await click(page, '复制');
      await page.waitForFunction(() => document.body.dataset.fullSnippet);
      assert.equal(await page.locator('body').getAttribute('data-full-snippet'), code.name);
      await page.evaluate(() => { delete navigator.clipboard; });
      const snippet = await dragAndCopy(page, code, 92);
      assert.ok(snippet && snippet.length < code.name.length && code.name.startsWith(snippet), snippet);
      await click(page, '确认');
      await waitForText(page, '已确认');
      await click(page, '可用');
      await page.waitForFunction(() => !window.documentation.snapshot().views[0].nodes.some(node =>
        node.name === '确认' && node.enabled));
      assert.ok((await nodes(page)).some(node => node.name.includes('IsEnabled="false"')));
      await click(page, '恢复默认');
      await page.waitForFunction(() => window.documentation.snapshot().views[0].nodes.some(node =>
        node.name === '确认' && node.enabled && node.width === 104));
      await click(page, '收起代码');
      await page.screenshot({ path: path.join(output, renderer + '-button.png') });
      await click(page, 'API');
      await waitForText(page, 'Button 属性');
      await waitForText(page, 'ContentTemplate');
      await waitForText(page, 'ContentTemplateSelector');
      await waitForText(page, '确认', false);
      await waitForText(page, 'Content');
      const apiRows = await nodes(page);
      assert.ok(apiRows.some(node => node.name === 'Content'));
      assert.ok(!apiRows.some(node => node.name === 'Width'));
      const rowHeight = apiRows.find(node => node.name === 'Command').y - apiRows.find(node => node.name === 'Content').y;
      await page.screenshot({ path: path.join(output, renderer + '-api.png') });
      assert.ok(rowHeight > 0 && rowHeight <= 40, `Button.Content row height: ${rowHeight}`);
      const contentCell = apiRows.find(node => node.role === 'status' && node.name === 'Content');
      assert.ok(contentCell?.height >= 28, `Button.Content text cell height: ${contentCell?.height}`);
      await click(page, '通用属性');
      await page.mouse.move(550, 530);
      await waitForText(page, 'Width');
      await waitForText(page, 'Content', false);
      await click(page, '指南');
      await waitForText(page, '使用指南');
      const paragraph = (await nodes(page)).find(node => node.name.startsWith('本例用 CommandParameter'));
      assert.ok(paragraph?.name.includes('CommandParameter="已确认"'));
      const prose = await dragAndCopy(page, paragraph, 104);
      assert.ok(prose && prose.length < paragraph.name.length && paragraph.name.startsWith(prose), prose);
      for (const name of ['ItemsControl', 'ListView', 'TreeView', 'ComboBox', 'DataGrid', 'ContentControl', 'ContentPresenter', 'Expander']) {
        await page.evaluate(id => { location.hash = '#/' + id; }, name);
        await route(page, name);
        if (['ItemsControl', 'ListView', 'TreeView', 'DataGrid'].includes(name)) {
          await waitForText(page, '界面设计');
          await waitForText(page, '组件开发');
          await page.screenshot({ path: path.join(output, renderer + '-' + name + '-live.png') });
        }
        await click(page, 'API');
        await waitForText(page, name + ' 属性');
        const fields = name.startsWith('Content') || name === 'Expander' ? ['ContentTemplate', 'ContentTemplateSelector']
          : name === 'DataGrid' ? ['Columns', 'RowTemplate'] : ['ItemTemplate', 'ItemTemplateSelector'];
        for (const field of fields) {
          await waitForText(page, field);
        }
        if (name === 'ItemsControl' || name === 'DataGrid' || name === 'ContentControl') {
          await page.screenshot({ path: path.join(output, renderer + '-' + name + '-api.png') });
        }
      }
      await page.evaluate(() => { location.hash = '#/Image'; });
      await route(page, 'Image');
      await waitForText(page, '阿波罗 17 号拍摄的地球 · NASA');
      const photoCaption = (await nodes(page)).find(node => node.name === '阿波罗 17 号拍摄的地球 · NASA');
      const clip = { x: photoCaption.x + 44, y: photoCaption.y - 180, width: 144, height: 144 };
      const photo = await page.screenshot({ clip });
      await page.screenshot({ path: path.join(output, renderer + '-image.png') });
      await click(page, '隐藏图片');
      await waitForText(page, '显示图片');
      assert.notDeepEqual(await page.screenshot({ clip }), photo);
      await click(page, '显示图片');
      await waitForText(page, '隐藏图片');
      assert.deepEqual(await page.screenshot({ clip }), photo);
      await click(page, 'API');
      await waitForText(page, 'Source');
      await click(page, '通用属性');
      await waitForText(page, 'Width');
      await waitForText(page, 'Source', false);
      await click(page, '快速开始');
      await route(page, 'quick');
      for (const language of ['C++', 'C#', 'C']) {
        await click(page, language);
        assert.ok((await nodes(page)).some(node => node.name === `${language} SDK 下载` && node.enabled));
        await waitForText(page, `${language} · Fleck 页面`);
        // Only the first code block is in the accessibility viewport at this size.
        const folder = { 'C++': 'cpp-fleck', 'C#': 'csharp-fleck', C: 'c-fleck' }[language];
        const project = language === 'C#' ? 'HelloSunfleck.csproj' : 'CMakeLists.txt';
        const source = await fs.readFile(path.join(__dirname, '../site/tutorials', folder, project), 'utf8');
        await waitForText(page, source.trim().replaceAll('\r\n', '\n'));
        await click(page, '使用 Fleck');
        await waitForText(page, `${language} · 纯代码界面`);
        await waitForText(page, `${language} · Fleck 页面`, false);
        await click(page, '使用 Fleck');
        await waitForText(page, `${language} · Fleck 页面`);
      }
      await page.screenshot({ path: path.join(output, renderer + '-quick.png') });
      await page.setViewportSize({ width: 1280, height: 980 });
      await checkInputExamples(page, output, renderer);
      await page.keyboard.press('Control+k');
      await page.keyboard.insertText('Slider');
      await click(page, 'Slider 滑块');
      await route(page, 'Slider');
      await page.setViewportSize({ width: 390, height: 780 });
      await click(page, '目录');
      await click(page, 'Button 按钮');
      await route(page, 'Button');
      await waitForText(page, '确认');
      await click(page, 'API');
      await waitForText(page, '组件属性');
      await waitForText(page, 'CommandMode');
      const mode = (await nodes(page)).find(node => node.name === 'CommandMode');
      await page.mouse.click(mode.x + 6, mode.y + mode.height / 2);
      await page.waitForFunction(() => window.documentation.snapshot().views[0].nodes.some(node =>
        node.name.startsWith('CommandMode ·') && node.name.includes('异步执行器') && node.height >= 42));
      await page.screenshot({ path: path.join(output, renderer + '-mobile-api.png') });
      await click(page, '指南');
      await waitForText(page, '使用指南');
      await page.screenshot({ path: path.join(output, renderer + '-mobile.png') });
      await click(page, '目录');
      await page.keyboard.press('Control+k');
      await page.keyboard.insertText('ContentPresenter');
      await waitForText(page, 'ContentControl 内容控件');
      assert.ok(!(await nodes(page)).some(node => node.name === 'ContentPresenter 内容呈现器' && node.role === 'button'));
      await click(page, 'ContentControl 内容控件');
      await route(page, 'ContentControl');
      const presenter = (await nodes(page)).find(node => node.name === 'ContentPresenter' && node.role === 'button');
      assert.ok(presenter && presenter.x + presenter.width <= 390, 'Wrapped component selector must stay reachable');
      await click(page, 'ContentPresenter');
      await route(page, 'ContentPresenter');
      await page.setViewportSize({ width: 320, height: 740 });
      await page.keyboard.press('Control+k');
      await page.keyboard.insertText('no-such-control');
      await waitForText(page, '没有找到匹配的组件，请更换关键词。');
      await page.keyboard.press('Control+a');
      await page.keyboard.insertText('  tExTBloCk ');
      await click(page, 'TextBlock 文本');
      await route(page, 'TextBlock');
      for (const label of ['Span', '指南', 'API', '示例']) {
        const control = (await nodes(page)).find(n => n.role === 'button' && n.name === label);
        assert.ok(control && control.x + control.width <= 320, label + ' must fit on a small screen');
      }
      await click(page, 'API');
      await waitForText(page, 'Text');
      await waitForText(page, '默认值', false);
      await page.setViewportSize({ width: 1280, height: 820 });
      await waitForText(page, '默认值');
      for (const [parent, child] of [
        ['ComboBox', 'ComboBoxItem'], ['ListView', 'ListViewItem'], ['TreeView', 'TreeViewItem'],
        ['ListView', 'ListItem'], ['TreeView', 'TreeItem'], ['TextBlock', 'Span'], ['TabView', 'TabItem']
      ]) {
        await page.evaluate(id => { location.hash = '#/' + id; }, parent);
        await route(page, parent);
        await click(page, child);
        await route(page, child);
        await click(page, 'API');
        await waitForText(page, child + ' 属性');
        await click(page, parent);
        await route(page, parent);
      }
      await page.setViewportSize({ width: 320, height: 740 });
      for (const [parent, current, legacy] of [
        ['ListView', 'ListViewItem', 'ListItem'], ['TreeView', 'TreeViewItem', 'TreeItem']
      ]) {
        await page.evaluate(id => { location.hash = '#/' + id; }, parent);
        await route(page, parent);
        for (const child of [current, legacy]) {
          const snapshot = await nodes(page);
          const tab = snapshot.find(n => n.role === 'button' && n.name === child);
          const preview = snapshot.find(n => n.name === '实时预览');
          assert.ok(tab && tab.x >= 0 && tab.x + tab.width <= 320 && preview && tab.y + tab.height <= preview.y,
            child + ' must fit above the live preview at 320px');
          await click(page, child);
          await route(page, child);
          await click(page, parent);
          await route(page, parent);
        }
      }
      await page.setViewportSize({ width: 1280, height: 820 });
      await page.evaluate(() => { location.hash = '#/Ellipse'; });
      await route(page, 'Ellipse');
      const dockTitle = 'DockHost 停靠工作区';
      await page.mouse.move(100, 550);
      await page.mouse.wheel(0, 10000);
      await waitForText(page, dockTitle);
      const originalY = (await nodes(page)).find(node => node.name === dockTitle).y;
      await click(page, dockTitle);
      await route(page, 'DockHost');
      await click(page, 'DockTool');
      await route(page, 'DockTool');
      await waitForText(page, 'main.fleck');
      const project = (await nodes(page)).find(node => node.role === 'treeitem' && node.name === '示例项目');
      assert.ok(project);
      await page.mouse.click(project.x + 14, project.y + project.height / 2);
      await waitForText(page, 'main.fleck', false);
      await page.mouse.click(project.x + 14, project.y + project.height / 2);
      await click(page, 'main.fleck');
      await click(page, 'DockSplit');
      await route(page, 'DockSplit');
      await waitForText(page, dockTitle);
      assert.equal((await nodes(page)).find(node => node.name === dockTitle).y, originalY);
      await page.setViewportSize({ width: 390, height: 780 });
      await click(page, '目录');
      await page.mouse.move(100, 550);
      await page.mouse.wheel(0, 10000);
      await click(page, dockTitle);
      await route(page, 'DockHost');
      await page.waitForFunction(name => !window.documentation.snapshot().views[0].nodes.some(node =>
        node.role === 'button' && node.name === name), dockTitle);
      await click(page, '目录');
      await page.waitForFunction(name => window.documentation.snapshot().views[0].nodes.some(node =>
        node.role === 'button' && node.name === name), dockTitle);
      assert.equal(await page.locator('#status').textContent(), '');
      assert.deepEqual(errors, []);
      await page.close();
      console.log(`${renderer}: text selection, bound API lists, live image source and documentation navigation passed`);
    }
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
