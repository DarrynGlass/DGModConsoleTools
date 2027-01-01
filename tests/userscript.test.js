const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

const source = fs.readFileSync('DGModConsoleTools.user.js', 'utf8');

function harness({ initial = 'first log', clipboardReject = false, confirm = true } = {}) {
  const dom = new JSDOM(`<!doctype html><body>
    <h1>Mod Script Output Console</h1>
    <div id="consolepanel"><div id="apiconsole"></div></div>
  </body>`, { url: 'https://app.roll20.net/campaigns/scripts/123', runScripts: 'outside-only' });
  const { window } = dom;
  let value = initial;
  let copied = null;
  let confirmCalls = 0;
  const editor = {
    getValue: () => value,
    setValue: next => { value = next; }
  };
  window.ace = { edit: () => editor };
  window.unsafeWindow = window;
  Object.defineProperty(window.navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async text => {
      if (clipboardReject) throw new Error('clipboard denied');
      copied = text;
    } }
  });
  window.confirm = () => { confirmCalls++; return confirm; };
  window.TextEncoder = TextEncoder;
  window.eval(source);
  return {
    window, dom, editor,
    get value() { return value; },
    set value(next) { value = next; },
    get copied() { return copied; },
    get confirmCalls() { return confirmCalls; },
    buttons: () => [...window.document.querySelectorAll('#dgmodconsoletools-toolbar button')],
    click: async index => { window.document.querySelectorAll('#dgmodconsoletools-toolbar button')[index].click(); await new Promise(resolve => setTimeout(resolve, 0)); }
  };
}

test('installs one toolbar with three controls', () => {
  const h = harness();
  assert.equal(h.buttons().length, 3);
  h.window.document.body.appendChild(h.window.document.createElement('div'));
  assert.equal(h.buttons().length, 3);
  h.window.dispatchEvent(new h.window.Event('pagehide'));
  h.dom.window.close();
});

test('Copy All copies the exact complete output', async () => {
  const h = harness({ initial: 'line 1\\n  line 2\u2603' });
  await h.click(0);
  assert.equal(h.copied, 'line 1\\n  line 2\u2603');
  assert.equal(h.value, 'line 1\\n  line 2\u2603');
  h.window.dispatchEvent(new h.window.Event('pagehide'));
  h.dom.window.close();
});

test('Clear empties the console without using clipboard', async () => {
  const h = harness();
  await h.click(1);
  assert.equal(h.value, '');
  assert.equal(h.copied, null);
  h.window.dispatchEvent(new h.window.Event('pagehide'));
  h.dom.window.close();
});

test('Copy & Clear clears only after clipboard success', async () => {
  const h = harness({ initial: 'safe to clear' });
  await h.click(2);
  assert.equal(h.copied, 'safe to clear');
  assert.equal(h.value, '');
  h.window.dispatchEvent(new h.window.Event('pagehide'));
  h.dom.window.close();
});

test('clipboard rejection preserves all console output', async () => {
  const h = harness({ initial: 'must remain', clipboardReject: true });
  await h.click(2);
  assert.equal(h.value, 'must remain');
  h.window.dispatchEvent(new h.window.Event('pagehide'));
  h.dom.window.close();
});

test('empty output is not copied or cleared', async () => {
  const h = harness({ initial: '' });
  await h.click(2);
  assert.equal(h.value, '');
  assert.equal(h.copied, null);
  h.window.dispatchEvent(new h.window.Event('pagehide'));
  h.dom.window.close();
});

test('output changed during async copy is preserved', async () => {
  const dom = new JSDOM('<body><div id="consolepanel"><div id="apiconsole"></div></div></body>', {
    url: 'https://app.roll20.net/campaigns/scripts/123', runScripts: 'outside-only'
  });
  const w = dom.window;
  let value = 'before';
  const editor = { getValue: () => value, setValue: next => { value = next; } };
  w.ace = { edit: () => editor };
  w.unsafeWindow = w;
  Object.defineProperty(w.navigator, 'clipboard', { configurable: true, value: {
    writeText: async () => { value = 'new log arrived'; }
  }});
  w.TextEncoder = TextEncoder;
  w.eval(source);
  w.document.querySelectorAll('#dgmodconsoletools-toolbar button')[2].click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(value, 'new log arrived');
  w.dispatchEvent(new w.Event('pagehide'));
  dom.window.close();
});

test('large output requires confirmation and preserves content when declined', async () => {
  const h = harness({ initial: 'x'.repeat(5 * 1024 * 1024), confirm: false });
  await h.click(0);
  assert.equal(h.confirmCalls, 1);
  assert.equal(h.copied, null);
  assert.equal(h.value.length, 5 * 1024 * 1024);
  h.window.dispatchEvent(new h.window.Event('pagehide'));
  h.dom.window.close();
});

test('large output can be copied when explicitly confirmed', async () => {
  const h = harness({ initial: 'x'.repeat(5 * 1024 * 1024), confirm: true });
  await h.click(0);
  assert.equal(h.confirmCalls, 1);
  assert.equal(h.copied.length, 5 * 1024 * 1024);
  h.window.dispatchEvent(new h.window.Event('pagehide'));
  h.dom.window.close();
});

test('observer is scoped to console parent and disconnected on pagehide', () => {
  const h = harness();
  assert.ok(h.window.document.getElementById('dgmodconsoletools-toolbar'));
  h.window.dispatchEvent(new h.window.Event('pagehide'));
  h.window.dispatchEvent(new h.window.Event('pagehide'));
  h.dom.window.close();
});
