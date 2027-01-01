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
      unsafeWindow: w, TextEncoder, TextDecoder,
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
      async fetch(address, options) {
        store.request = { address, options };
        if (store.network) throw Error(address);
        return { ok: !store.denied, url: store.final || address,
          arrayBuffer: async () => store.bytes || new TextEncoder().encode(store.source).buffer };
      }
    });
    w.Date.now = () => now;
    w.console.log = () => {};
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
    assert.match(h.status(), safe ? /restored/ : /manually/);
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
  form.append(h.button.parentNode, h.pane);
  await h.click();
  assert.equal(h.editor.getValue(), store.source);
  assert.equal(submits, 0);
  assert.equal(d.querySelector('textarea').value, '');
  assert.equal(d.querySelector('img'), null);
  assert.equal(h.w.executed, undefined);
  assert.ok(!store.consoleTouched);
});
