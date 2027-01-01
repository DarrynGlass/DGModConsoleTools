const { test } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const ace = require('ace-builds');
const script = require('node:fs').readFileSync('DGModConsoleTools.user.js', 'utf8');
const raw = 'https://raw.githubusercontent.com/user/repo/main/';
const roll = 'https://app.roll20.net/campaigns/scripts/123';
const now = 1800000000000;
const tick = () => new Promise(resolve => setImmediate(resolve));

function fixture(t) {
  const listeners = [];
  const store = { source: '☃();  \n', writes: 0 };
  function tab(url = roll, name = 'mod', initial = 'previous') {
    const link = url;
    if (url.startsWith(raw)) url = 'https://github.com/user/repo/blob/main/' + url.slice(raw.length).split(/[?#]/)[0];
    const { window: w } = new JSDOM('<body>', { url, runScripts: 'outside-only' });
    t.after(() => { w.dispatchEvent(new w.Event('pagehide')); w.close(); });
    const d = w.document;
    const h = { w, prompts: [], writes: [], session: ace.createEditSession(initial) };
    if (url === roll) {
      d.body.innerHTML = '<div id="consolepanel"><div id="apiconsole" class="ace_editor"></div></div>' +
        '<div class="script tab-pane active"><div class="editor ace_editor"></div><textarea></textarea></div>';
      h.pane = d.querySelector('.script');
      h.pane.dataset.scriptname = name;
      h.node = d.querySelector('.editor');
      h.editor = {
        container: h.node, getSession: () => h.session, getReadOnly: () => false,
        getValue: () => h.session.getValue(),
        setValue(value) {
          h.writes.push(value);
          if (h.write) h.write(value);
          else h.session.setValue(value);
        }
      };
      h.node.env = { editor: h.editor };
      d.querySelector('#apiconsole').env = { editor: { setValue: () => store.consoleTouched = true } };
    }
    Object.assign(w, {
      unsafeWindow: w, TextEncoder, TextDecoder, alert(msg) { h.warning = msg; },
      ace: { require: ace.require, edit() { store.consoleTouched = true; } },
      confirm(msg) { h.prompts.push(msg); return h.approve?.() ?? true; },

      GM_getValue() {
        if (store.readError) throw Error();
        return structuredClone(store.record);
      },
      GM_setValue(key, record) {
        if (store.writeError) throw Error();
        store.writes++;
        store.record = structuredClone(record);
        listeners.forEach(fn => fn(key));
      },
      GM_addValueChangeListener(key, fn) { listeners.push(k => { if (key === k) fn(); }); },
      GM_xmlhttpRequest(options) {
        const address = options.url;
        store.request = { address, options };
        if (store.network) return options.onerror(Error(address));
        options.onload({ status: store.denied ? 403 : 200, finalUrl: store.final || address,
          response: store.bytes || new TextEncoder().encode(store.source).buffer });
      }
    });
    w.Date.now = () => now;
    w.console.log = () => {};
    if (url.startsWith('https://github.com/')) {
      h.rawLink = d.createElement('a');
      h.rawLink.href = link;
      h.rawLink.textContent = 'Raw';
      d.body.append(h.rawLink);
    }
    w.eval(script);
    h.button = d.querySelector('#dgmod-transfer button');
    h.status = () => d.querySelector('#dgmod-transfer [role=status]').textContent;
    h.click = async () => { h.button.click(); await tick(); };
    return h;
  }
  return { store, tab, async stage() { await tab(raw + 'Mod.js').click(); } };
}

test('Raw validation, strict decoding, storage and token redaction', async t => {
  const { tab, store } = fixture(t);
  for (const url of [raw.replace('https:', 'http:'), raw.replace('.com', '.com.evil')]) {
    assert.equal(tab(url + 'x.js').button, null);
  }
  for (const file of ['', '.', '..', '.js', 'x.txt', '%xx.js', '%00.js', '%2F.js', '%5c.js']) {
    assert.equal(tab(raw + file).button, null);
  }
  const url = raw + '%C3%89.JS';
  const a = tab(url + '?token=secret#fragment');
  store.source = '\uFEFFé \r\n';
  a.button.click();
  assert.ok(a.button.disabled);
  await a.click();
  assert.equal(store.writes, 1);
  assert.equal(store.request.address, url + '?token=secret');
  assert.equal(store.request.options.redirect, 'error');
  const r = store.record;
  assert.equal(r.filename, 'É.JS');
  assert.equal(r.sourceUrl, url);
  assert.equal(r.source, store.source);
  assert.equal(r.sourceBytes, Buffer.byteLength(store.source));
  assert.equal(r.stagedAt, now);
  assert.equal(r.schemaVersion, 1);
  for (const failure of [{network:true}, {denied:true}, {final:'https://example.org/x.js'},
    {final:raw+'other.js'}, {bytes:new Uint8Array([255]).buffer}, {source:''}, {writeError:true}, {readError:true}]) {
    Object.assign(store, failure);
    await a.click();
    assert.doesNotMatch(a.status(), /Source staged|secret/);
    assert.ok(!a.w.document.body.textContent.includes('secret'));
    assert.ok(!JSON.stringify(store.record).includes('secret'));
    delete store[Object.keys(failure)[0]];
    store.source = 'next';
  }
});

test('real Ace exact round trips and unsupported newline modes', async t => {
  const { store, stage, tab } = fixture(t);
  for (const source of ['π  \n\n', '🙂\r\n  \r\n', '  x\t', 'x\ny', 'x\r\ny',
    'a\rb', 'a\r\nb\n', '\uFEFFhello']) {
    store.source = source;
    await stage();
    const dest = tab(roll, '  mOd .JS ');
    await dest.click();
    const reject = source.includes('\uFEFF') || source.includes('a\r');
    assert.deepEqual(dest.writes, reject ? [] : [source], dest.status());
    assert.equal(dest.editor.getValue(), reject ? 'previous' : source);
  }
  store.source = 'x\r\n';
  await stage();
  const dest = tab();
  dest.session.setNewLineMode('unix');
  await dest.click();
  assert.deepEqual(dest.writes, []);
});

test('independent tabs, cancellation, fresh confirmation and console isolation', async t => {
  const { store, tab } = fixture(t);
  const a = tab(raw+'Mod.js'), b = tab(raw+'Other.js');
  const first = tab(), second = tab(roll, 'Mod - dev'), blank = tab(roll, 'Other', '  ');
  await a.click();
  const original = store.record;
  await second.click();
  assert.equal(second.prompts.length, 0);
  assert.deepEqual(second.writes, []);
  blank.approve = () => false;
  await blank.click();
  assert.deepEqual(blank.writes, []);
  assert.match(blank.prompts[0], /entire.*Save separately.*Other.*blank.*Mod.js/s);
  blank.approve = () => true;
  await blank.click();
  await first.click();
  await first.click();
  assert.equal(first.prompts.length, 2);
  assert.equal(first.writes.length, 2);
  assert.deepEqual(blank.writes, [store.source]);
  assert.equal(store.record, original);
  await b.click();
  assert.notEqual(store.record.transferId, original.transferId);
  assert.match(first.w.document.body.textContent, /Other.js/);
  first.approve = () => true;
  await first.click();
  assert.equal(first.writes.length, 2);
  assert.ok(!store.consoleTouched);
});

test('malformed, inaccessible and expired records never fall back', async t => {
  const { store, tab, stage } = fixture(t);
  await stage();
  const h = tab(), original = store.record;
  const day = 86400000;
  for (const delta of [{schemaVersion:2}, {source:''}, {filename:'Other.js'}, {sourceBytes:1},
    {sourceUrl:raw+'Mod.js?secret'}, {transferId:''}, {stagedAt:now+1}, {stagedAt:now-day-1}]) {
    store.record = {...original, ...delta};
    await h.click();
  }
  assert.match(h.status(), /Expired/);
  store.record = original;
  store.readError = true;
  await h.click();
  assert.deepEqual(h.writes, []);
  store.readError = false;
  for (const age of [day-1, day]) {
    store.record.stagedAt = now-age;
    await h.click();
  }
  assert.equal(h.writes.length, 2);
});

test('abort on stale or ambiguous bindings and competing Raw writes', async t => {
  const { store, tab, stage } = fixture(t);
  await stage();
  const next = store.record;
  await stage();
  const original = store.record;
  const other = tab(raw+'Mod.js');
  for (const change of [
    h => h.pane.classList.remove('active'),
    h => h.pane.replaceWith(h.pane.cloneNode(true)),
    h => h.pane.dataset.scriptname = 'Other',
    h => h.pane.append(h.node.cloneNode()),
    h => h.node.remove(),
    h => h.node.env.editor = {...h.editor},
    h => h.editor.getReadOnly = () => true,
    h => h.session = ace.createEditSession('previous'),
    h => h.session.setDocument(new (ace.require('ace/document').Document)('previous')),
    h => h.session.setValue('intervening edit'),
    () => store.readError = true,
    () => store.record.source = '★' + store.record.source.slice(1),
    () => other.w.GM_setValue('dgmodconsoletools.stagedSource.v1', next)
  ]) {
    store.readError = false;
    store.record = structuredClone(original);
    const h = tab();
    h.approve = () => { change(h); return true; };
    await h.click();
    assert.equal(h.prompts.length, 1);
    assert.deepEqual(h.writes, [], String(change));
  }
  for (const change of [
    h => delete h.w.ace,
    h => delete h.node.env,
    h => h.w.document.querySelector('#apiconsole').env.editor.getSession = () => h.session,
    h => h.pane.dataset.scriptname = ' ',
    h => h.editor.getReadOnly = () => true,
    h => h.pane.append(h.node.cloneNode()),
    h => h.pane.append(h.pane.cloneNode(true)),
    h => h.node.replaceWith(h.w.document.querySelector('#apiconsole'))
  ]) {
    const h = tab();
    change(h);
    await h.click();
    assert.deepEqual(h.writes, []);
    assert.equal(h.prompts.length, 0);
  }
  assert.ok(!store.consoleTouched);
});

test('Ace exceptions and readback failures only restore known text on the same target', async t => {
  const { store, tab, stage } = fixture(t);
  await stage();
  for (const kind of ['before', 'partial', 'complete', 'switch', 'readback', 'unexpected']) {
    const h = tab();
    h.write = value => {
      h.write = null;
      if (kind === 'before') throw Error();
      h.session.setValue(['partial','unexpected'].includes(kind) ? 'partial' : value);
      if (kind === 'switch') h.pane.classList.remove('active');
      if (kind === 'readback') {
        const read = h.editor.getValue;
        h.editor.getValue = () => { h.editor.getValue = read; throw Error(); };
        return;
      }
      if (kind !== 'unexpected') throw Error();
    };
    await h.click();
    const safe = ['complete','readback'].includes(kind);
    assert.deepEqual(h.writes, safe ? [store.source, 'previous'] : [store.source]);
    assert.match(h.warning || h.status(), safe ? /restored/ : /manually/);
    assert.equal(store.record.source, store.source);
  }
});

test('UTF-8 size warnings at 5 MiB ± one byte, cancellation and no truncation', async t => {
  const { store, tab } = fixture(t);
  const a = tab(raw+'Mod.js'), h = tab();
  const limit = 5 * 1024 * 1024;
  for (const n of [limit-1, limit, limit+1]) {
    store.source = 'é' + 'a'.repeat(n-2);
    a.prompts.length = h.prompts.length = 0;
    await a.click();
    assert.equal(a.prompts.length, Number(n >= limit));
    assert.equal(store.record.sourceBytes, n);
    await h.click();
    assert.equal(h.prompts.length, 1 + Number(n >= limit));
    assert.ok(h.editor.getValue() === store.source);
  }
  a.approve = h.approve = () => false;
  await a.click();
  await h.click();
  assert.equal(store.writes, 3);
  assert.equal(h.writes.length, 3);
});

test('no script execution, form submission, textarea edits or console writes', async t => {
  const { store, tab, stage } = fixture(t);
  store.source = 'window.executed = true; // <img src=x>';
  await stage();
  const h = tab();
  const d = h.w.document;
  const form = d.createElement('form');
  let submits = 0;
  form.onsubmit = event => { event.preventDefault(); submits++; };
  d.body.append(form);
  form.append(h.pane);
  await h.click();
  assert.equal(h.editor.getValue(), store.source);
  assert.equal(submits, 0);
  assert.equal(d.querySelector('textarea').value, '');
  assert.equal(d.querySelector('img'), null);
  assert.equal(h.w.executed, undefined);
  assert.ok(!store.consoleTouched);
});

test('transfer toolbar matches console buttons and stays outside editor tabs', async t => {
  const h = fixture(t).tab();
  const d = h.w.document;
  const tabs = d.createElement('div');
  tabs.className = 'tab-content';
  const style = d.createElement('style');
  style.textContent = '.tab-content > * { min-height: 630px; }';
  d.head.append(style);
  d.body.append(tabs);
  const other = d.createElement('div');
  other.className = 'script tab-pane';
  other.dataset.scriptname = 'Wiki';
  tabs.append(h.pane, other);
  await tick();
  const box = h.button.parentElement;
  assert.equal(tabs.previousElementSibling, box);
  const copy = d.querySelector('#dgmodconsoletools-toolbar button');
  assert.equal(h.button.style.cssText, copy.style.cssText);
  assert.equal(h.button.type, 'button');
  assert.equal(parseFloat(h.w.getComputedStyle(box).minHeight), 0);
  h.pane.classList.remove('active');
  other.classList.add('active');
  await tick();
  assert.equal(box.isConnected, false);
  other.classList.remove('active');
  h.pane.classList.add('active');
  h.node.hidden = true;
  await tick();
  assert.equal(box.isConnected, false);
  h.node.hidden = false;
  await tick();
  assert.match(box.textContent, /click Send Code to Roll20 beside Raw/);
  h.node.style.display = 'none';
  await tick();
  assert.equal(box.isConnected, false);
  h.node.style.display = '';
  await tick();
  assert.equal(tabs.previousElementSibling, box);
  assert.equal(tabs.children.length, 2);
  assert.equal(d.querySelectorAll('#dgmod-transfer').length, 1);
});

test('library stays clear until a writable source editor loads', async t => {
  const h = fixture(t).tab();
  const box = h.button.parentElement;
  h.node.remove();
  h.pane.textContent = 'Mod Script Library';
  await tick();
  assert.equal(box.isConnected, false);
  h.editor.getReadOnly = () => true;
  h.pane.append(h.node);
  await tick();
  assert.equal(box.isConnected, false);
  h.editor.getReadOnly = () => false;
  h.node.classList.add('ready');
  await tick();
  assert.ok(box.isConnected);
});

test('GitHub private Raw route, branch paths, token redaction and file navigation', async t => {
  const { tab, store } = fixture(t);
  const h = tab(raw + 'feature/test/One.js');
  h.w.history.replaceState({}, '', '/user/repo/blob/feature/test/One.js');
  const path = '/user/repo/raw/refs/heads/feature/test/One.js';
  h.rawLink.href = path;
  store.final = 'https://raw.githubusercontent.com/user/repo/refs/heads/feature/test/One.js?token=secret';
  await tick();
  assert.equal(h.rawLink.previousElementSibling, h.button.parentElement);
  assert.equal(h.button.textContent, 'Send Code to Roll20');
  assert.equal(store.writes, 0);
  await h.click();
  assert.equal(store.request.address, 'https://github.com' + path);
  assert.equal(store.request.options.anonymous, false);
  assert.equal(store.record.filename, 'One.js');
  assert.ok(!JSON.stringify(store.record).includes('secret'));
  assert.ok(!h.w.document.body.textContent.includes('secret'));
  h.w.history.pushState({}, '', '/user/repo/blob/main/Two.js');
  h.rawLink.href = raw + 'Two.js';
  await tick();
  assert.ok(h.button.isConnected);
  await h.click();
  assert.equal(store.writes, 1);
  store.final = undefined;
  await h.click();
  assert.equal(store.record.filename, 'Two.js');
  assert.equal(store.request.options.anonymous, true);
  for (const url of ['https://github.com.evil/user/repo/raw/main/Two.js',
    '/user/repo/raw/dev/Two.js', '/user/other/raw/main/Two.js', '/user/repo/raw/main/Other.js', raw + 'Other.js']) {
    h.rawLink.href = url;
    await tick();
    assert.ok(!h.button.isConnected);
  }
});

test('navigation while downloading cancels staging', async t => {
  const { tab, store } = fixture(t);
  const h = tab(raw + 'Mod.js');
  h.button.click();
  h.w.history.pushState({}, '', '/user/repo/blob/main/Other.js');
  await tick();
  assert.equal(store.writes, 0);
});

async function newMod(t, initial = '') {
  const f = fixture(t);
  await f.stage();
  const h = f.tab(roll, 'old', initial);
  const d = h.w.document;
  const field = d.createElement('input');
  field.defaultValue = 'untitled.js';
  h.pane.prepend(field);
  h.pane.removeAttribute('data-scriptname');
  h.pane.classList.remove('script');
  h.pane.id = 'draft';
  const tab = d.createElement('a');
  tab.href = '#draft';
  tab.textContent = 'New Mod Script';
  d.body.prepend(tab);
  await tick();
  return Object.assign(h, { field, store: f.store });
}

test('#4 blank New Mod Script receives verified source and filename', async t => {
  for (const initial of ['', '  \n']) {
    const h = await newMod(t, initial);
    assert.ok(h.button.isConnected);
    let atInput;
    h.field.oninput = () => { atInput = h.editor.getValue(); };
    await h.click();
    assert.match(h.prompts[0], /untitled.js.*Set Name to: Mod.js/s);
    assert.equal(h.field.value, 'Mod.js');
    assert.equal(atInput, h.store.source);
    assert.equal(h.pane.hasAttribute('data-scriptname'), false);
  }
});

test('#4 no rename after cancellation, changed field, mismatch or failed Ace write', async t => {
  for (const scenario of ['cancel', 'change', 'mismatch', 'failure']) {
    const h = await newMod(t, scenario === 'mismatch' ? 'work in progress' : '');
    if (scenario === 'cancel') h.approve = () => false;
    if (scenario === 'change') h.approve = () => { h.field.value = 'other.js'; return true; };
    if (scenario === 'failure') h.write = () => { throw Error(); };
    await h.click();
    assert.equal(h.field.value, scenario === 'change' ? 'other.js' : 'untitled.js');
    assert.equal(h.editor.getValue(), scenario === 'mismatch' ? 'work in progress' : '');
    if (scenario !== 'failure') assert.deepEqual(h.writes, []);
  }
});

test('Roll20 source summary expands on demand and clears stale details', async t => {
  const { tab, stage, store } = fixture(t);
  const h = tab();
  const box = h.button.parentElement;
  const toggle = box.querySelector('[aria-controls]');
  const extra = box.querySelector('#dgmod-source-details');
  assert.ok(toggle.hidden);
  await stage();
  assert.ok(!toggle.hidden && extra.hidden);
  assert.match(toggle.previousElementSibling.textContent, /Mod.js · .* bytes$/);
  toggle.click();
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.ok(!extra.hidden);
  for (const value of [store.record.sourceUrl, store.record.transferId, new Date(now).toISOString()]) {
    assert.ok(extra.textContent.includes(value));
  }
  toggle.click();
  assert.ok(extra.hidden);
  assert.equal(h.writes.length, 0);
  await h.click();
  assert.ok(extra.hidden);
  toggle.click();
  store.readError = true;
  await h.click();
  assert.ok(toggle.hidden && extra.hidden);
  assert.equal(extra.textContent, '');
});
