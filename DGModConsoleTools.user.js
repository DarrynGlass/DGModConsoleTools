// ==UserScript==
// @name         DGModConsoleTools
// @namespace    https://github.com/DarrynGlass
// @version      0.2.0
// @description  Roll20 console controls and confirmed GitHub Raw source transfer.
// @author       Darryn Glass / OpenAI GPT-6.2
// @match        https://app.roll20.net/campaigns/scripts/*
// @match        https://raw.githubusercontent.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @grant        unsafeWindow
// @run-at       document-idle
// @noframes
// ==/UserScript==

/*
 * DGModConsoleTools
 *
 * Project Owner: Darryn Glass
 * AI Development: OpenAI GPT-6.2
 * AI Tools: ChatGPT (GPT-6.2) and GitHub integration
 * Version: 0.2.0
 *
 * Features:
 *   - Copy All
 *   - Clear
 *   - Copy & Clear
 *
 * Uses the existing Ace Editor API.
 * Does not restart the Roll20 Mod sandbox.
 *
 * Changelog:
 *   0.2.0 - Stage GitHub Raw source and replace confirmed Mod editor text.
 *   0.1.2 - Narrow MutationObserver to console panel parent.
 *           Disconnect observer on pagehide.
 *           Confirm before copying outputs >= 5 MiB.
 *   0.1.0 - Initial implementation.
 */

(function () {
    'use strict';

    const VERSION = '0.2.0';
    const PREFIX = '[DGModConsoleTools]';
    const TOOLBAR_ID = 'dgmodconsoletools-toolbar';
    const STATUS_ID = 'dgmodconsoletools-status';
    const CONSOLE_ID = 'apiconsole';
    const PANEL_ID = 'consolepanel';

    let feedbackTimer;
    let consoleObserver;
    let observedConsoleParent;
    const LARGE_OUTPUT_BYTES = 5 * 1024 * 1024;

    /**
     * Retrieve the existing Roll20 console editor.
     */
    function getEditor() {
        const element = document.getElementById(CONSOLE_ID);

        if (!element || !unsafeWindow.ace) {
            throw new Error('Roll20 console is unavailable.');
        }

        return unsafeWindow.ace.edit(element);
    }

    /**
     * Display temporary operation feedback.
     */
    function showFeedback(message, isError = false) {
        const status = document.getElementById(STATUS_ID);

        if (!status) return;

        clearTimeout(feedbackTimer);

        status.textContent = message;
        status.style.color = isError
            ? '#dc2626'
            : '#16803c';

        feedbackTimer = setTimeout(() => {
            status.textContent = '';
        }, 3000);
    }

    /**
     * Copy the complete console output.
     * Clipboard failures must propagate to the caller.
     */
    async function copyOutput(text) {
        if (!text.length) {
            showFeedback('Console is empty.');
            return false;
        }

        const byteLength = new TextEncoder().encode(text).byteLength;
        if (byteLength >= LARGE_OUTPUT_BYTES &&
            !window.confirm(`This console output is ${(byteLength / 1048576).toFixed(1)} MiB. Copying may take time or exceed clipboard limits. Continue?`)) {
            showFeedback('Copy cancelled. Console unchanged.');
            return false;
        }

        if (!navigator.clipboard?.writeText) {
            throw new Error('Clipboard access is unavailable.');
        }

        await navigator.clipboard.writeText(text);

        return true;
    }

    /**
     * Clear the console without restarting the sandbox.
     */
    function clearOutput(editor) {
        editor.setValue('', -1);
    }

    /**
     * Execute a console operation.
     */
    async function execute(action) {
        const buttons = document.querySelectorAll(
            `#${TOOLBAR_ID} button`
        );

        buttons.forEach(button => {
            button.disabled = true;
        });

        try {
            const editor = getEditor();

            if (action === 'clear') {
                clearOutput(editor);
                showFeedback('Console cleared.');
                return;
            }

            const output = editor.getValue();

            if (!await copyOutput(output)) {
                return;
            }

            if (action === 'copy-clear') {

                // Do not discard output received while copying.
                if (
                    getEditor() !== editor ||
                    editor.getValue() !== output
                ) {
                    showFeedback(
                        'Copied. Console changed; not cleared.'
                    );
                    return;
                }

                clearOutput(editor);

                showFeedback('Copied and cleared.');

            } else {
                showFeedback('Console copied.');
            }

        } catch (error) {

            console.error(PREFIX, error);

            showFeedback(
                error.message || 'Operation failed.',
                true
            );

        } finally {

            buttons.forEach(button => {
                button.disabled = false;
            });
        }
    }

    /**
     * Create a toolbar button.
     */
    function createButton(label, action, tooltip) {
        const button = document.createElement('button');

        button.type = 'button';
        button.textContent = label;
        button.title = tooltip;

        Object.assign(button.style, {
            backgroundColor: '#e6007e',
            color: '#ffffff',
            border: 'none',
            borderRadius: '4px',
            padding: '7px 12px',
            cursor: 'pointer',
            fontSize: '13px',
            fontWeight: '600'
        });

        button.addEventListener('click', () => {
            execute(action);
        });

        return button;
    }

    /**
     * Install the toolbar outside the console panel.
     */
    function installToolbar() {

        const consoleElement = document.getElementById(
            CONSOLE_ID
        );

        if (!consoleElement) return;

        const consolePanel = document.getElementById(
            PANEL_ID
        );

        const anchor = consolePanel || consoleElement;

        const existingToolbar = document.getElementById(
            TOOLBAR_ID
        );

        if (existingToolbar) {

            // Restore correct placement if Roll20 moves
            // or rebuilds the console panel.
            if (existingToolbar.nextElementSibling !== anchor) {
                anchor.before(existingToolbar);
            }

            return;
        }

        const toolbar = document.createElement('div');

        toolbar.id = TOOLBAR_ID;

        Object.assign(toolbar.style, {
            display: 'flex',
            visibility: 'visible',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px',
            marginTop: '8px',
            marginBottom: '8px',
            position: 'relative',
            width: '100%',
            boxSizing: 'border-box'
        });

        toolbar.appendChild(createButton(
            'Copy All',
            'copy',
            'Copy the entire console to the clipboard'
        ));

        toolbar.appendChild(createButton(
            'Clear',
            'clear',
            'Clear the console without restarting the sandbox'
        ));

        toolbar.appendChild(createButton(
            'Copy & Clear',
            'copy-clear',
            'Copy the console before clearing it'
        ));

        const status = document.createElement('span');

        status.id = STATUS_ID;
        status.setAttribute('role', 'status');

        Object.assign(status.style, {
            fontSize: '13px',
            marginLeft: '8px'
        });

        toolbar.appendChild(status);

        // Insert outside #consolepanel when available.
        anchor.before(toolbar);

        console.log(
            `${PREFIX} Toolbar installed before #${anchor.id}.`
        );
    }

    /**
     * Watch only the console panel's immediate parent. Roll20 rebuilds
     * the console panel as a direct child; unrelated page mutations do
     * not trigger toolbar work. Stop observing when the page is hidden.
     */
    function observeConsoleLifecycle() {
        const panel = document.getElementById(PANEL_ID);
        if (!panel || !panel.parentElement) return;

        const parent = panel.parentElement;
        if (consoleObserver && observedConsoleParent === parent) return;

        if (consoleObserver) consoleObserver.disconnect();

        observedConsoleParent = parent;
        consoleObserver = new MutationObserver(records => {
            const relevant = records.some(record =>
                [...record.addedNodes, ...record.removedNodes].some(node =>
                    node === panel ||
                    (node.nodeType === 1 && node.id === PANEL_ID)
                )
            );
            if (relevant) {
                installToolbar();
                observeConsoleLifecycle();
            }
        });

        consoleObserver.observe(parent, { childList: true });
    }

    window.addEventListener('pagehide', () => {
        if (consoleObserver) consoleObserver.disconnect();
        consoleObserver = null;
        observedConsoleParent = null;
        clearTimeout(feedbackTimer);
    }, { once: true });

    const KEY = 'dgmodconsoletools.stagedSource.v1';
    const RAW = 'https://raw.githubusercontent.com';
    const DAY = 86400000;
    const rawPage = location.origin === RAW;

    class TransferError extends Error {}
    function requireTransfer(condition, message) {
        if (!condition) throw new TransferError(message);
    }

    function provenance(address) {
        const invalid = 'Open a valid HTTPS GitHub Raw .js file.';
        let url, filename;
        try {
            url = new URL(address);
            filename = decodeURIComponent(url.pathname.split('/').pop());
        } catch { throw new TransferError(invalid); }
        requireTransfer(url.origin === RAW && !url.username && !url.password &&
            /^\/[^/]+\/[^/]+\/[^/]+\/.+/.test(url.pathname) &&
            /\.js$/i.test(filename) && normalize(filename) &&
            !/[\/\\\x00-\x1f\x7f-\x9f]/.test(filename), invalid);
        return { filename, sourceUrl: RAW + url.pathname };
    }

    function normalize(name) {
        return String(name).trim().replace(/\.js$/i, '').trim().toLowerCase();
    }

    function readStage() {
        let record;
        try { record = GM_getValue(KEY); }
        catch { throw new TransferError('Cannot read Tampermonkey storage. Check permissions.'); }
        requireTransfer(record != null, 'Stage a GitHub Raw file first.');
        const invalid = 'Invalid staged data. Stage the file again.';
        requireTransfer(record.schemaVersion === 1 && typeof record.sourceUrl === 'string' &&
            typeof record.transferId === 'string' &&
            /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(record.transferId) &&
            Number.isSafeInteger(record.stagedAt) && record.stagedAt > 0 &&
            typeof record.source === 'string' && record.source.length &&
            new TextEncoder().encode(record.source).length === record.sourceBytes, invalid);
        const info = provenance(record.sourceUrl);
        requireTransfer(info.sourceUrl === record.sourceUrl && info.filename === record.filename, invalid);
        const age = Date.now() - record.stagedAt;
        requireTransfer(age >= 0, invalid);
        requireTransfer(age <= DAY, 'Expired (' + Math.floor(age / 3600000) + ' hours old). Stage again.');
        return record;
    }

    function verifyStage(expected) {
        const current = readStage();
        requireTransfer(['transferId', 'filename', 'sourceUrl', 'stagedAt', 'sourceBytes', 'source']
            .every(key => current[key] === expected[key]), 'Staged source changed. Review and retry.');
    }

    function describe(record) {
        return [record.filename, record.sourceBytes + ' bytes', new Date(record.stagedAt).toISOString(),
            record.sourceUrl, 'Transfer ' + record.transferId].join('\n');
    }

    function checkSize(bytes, action) {
        if (bytes >= LARGE_OUTPUT_BYTES) {
            requireTransfer(window.confirm(action + ' ' + bytes + ' bytes? Large files may slow your browser.'), 'Cancelled.');
        }
    }

    async function stage() {
        const info = provenance(location.href);
        let bytes;
        try {
            const response = await fetch(info.sourceUrl + location.search, {
                redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store'
            });
            requireTransfer(response.ok && provenance(response.url).sourceUrl === info.sourceUrl, 'Unexpected response.');
            bytes = await response.arrayBuffer();
        } catch {
            throw new TransferError('Raw download failed. Check file access and redirects. Private links may expire.');
        }
        requireTransfer(bytes.byteLength, 'Empty source cannot be staged.');
        checkSize(bytes.byteLength, 'Stage');
        let source;
        try { source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
        catch { throw new TransferError('Cannot decode file as UTF-8.'); }
        const record = { ...info, schemaVersion: 1, transferId: crypto.randomUUID(),
            stagedAt: Date.now(), source, sourceBytes: bytes.byteLength };
        try { await GM_setValue(KEY, record); }
        catch { throw new TransferError('Storage write failed. Check Tampermonkey storage.'); }
        verifyStage(record);
        return 'Source staged.';
    }

    function destination() {
        const panes = document.querySelectorAll('.script.tab-pane.active');
        const pane = panes[0];
        const name = pane?.getAttribute('data-scriptname');
        requireTransfer(panes.length === 1 && name && normalize(name), 'Select one named Mod script.');
        const candidates = [...pane.querySelectorAll('.editor, .ace_editor')].filter(node =>
            node.closest('.script.tab-pane') === pane && !node.closest('#apiconsole, #consolepanel') &&
            (node.matches('.ace_editor') || node.env?.editor));
        const node = candidates[0];
        const editor = node?.env?.editor;
        const session = editor?.getSession?.();
        const doc = session?.getDocument?.();
        requireTransfer(candidates.length === 1 && editor?.container === node && node &&
            editor.getReadOnly?.() === false && typeof editor.getValue === 'function' &&
            typeof editor.setValue === 'function' && doc, 'Select one existing writable Ace source editor.');
        const consoleEditor = document.getElementById(CONSOLE_ID)?.env?.editor;
        const consoleSession = consoleEditor?.getSession?.();
        requireTransfer(editor !== consoleEditor && session !== consoleSession &&
            doc !== consoleSession?.getDocument?.(), 'Source editor shares the console. Transfer blocked.');
        const value = editor.getValue();
        requireTransfer(typeof value === 'string', 'Cannot read editor text.');
        return { pane, name, node, editor, session, doc, value };
    }

    function sameTarget(target) {
        const current = destination();
        requireTransfer(['pane', 'name', 'node', 'editor', 'session', 'doc']
            .every(key => current[key] === target[key]), 'Destination changed. Review and retry.');
        return current;
    }

    function checkIdentity(target, record) {
        const blank = !target.value.trim();
        requireTransfer(blank || normalize(target.name) === normalize(record.filename),
            record.filename + ' does not match ' + target.name + '. Select the matching Mod.');
        return blank;
    }

    function preflight(target, source) {
        const incompatible = 'Ace cannot preserve this source exactly. Check BOM and line endings.';
        requireTransfer(!source.startsWith('\uFEFF') && !/\r(?!\n)/.test(source) &&
            !(source.includes('\r\n') && /(^|[^\r])\n/.test(source)), incompatible);
        const Document = unsafeWindow.ace?.require?.('ace/document')?.Document;
        requireTransfer(Document && target.doc instanceof Document, 'Cannot verify the Roll20 Ace Document.');
        const probe = new Document('');
        const mode = target.session.getNewLineMode();
        requireTransfer(['auto', 'windows', 'unix'].includes(mode), incompatible);
        probe.setNewLineMode(mode);
        probe.setValue(source);
        requireTransfer(probe.getValue() === source, incompatible);
    }

    function replace(target, source) {
        try {
            target.editor.setValue(source, -1);
            if (sameTarget(target).value === source) return 'Replacement verified. Save separately if desired.';
        } catch { /* The write may have partially completed. */ }

        let restored = false;
        try {
            if (sameTarget(target).value === source) {
                target.editor.setValue(target.value, -1);
                restored = sameTarget(target).value === target.value;
            }
        } catch { /* Do not retry a failed rollback. */ }
        throw new TransferError(restored ? 'Transfer failed. Original text restored. Inspect before saving.' :
            'Transfer failed. Editor may be partially changed. Inspect manually before saving.');
    }

    function paste() {
        const record = readStage();
        const target = destination();
        const blank = checkIdentity(target, record);
        checkSize(record.sourceBytes, 'Insert');
        preflight(target, record.source);
        requireTransfer(window.confirm('Replace the entire editor contents? Save separately if desired.\n' +
            'Destination Mod: ' + target.name + (blank ? ' (editor is blank)' : '') +
            '\nSource: ' + describe(record)), 'Cancelled.');
        verifyStage(record);
        const current = sameTarget(target);
        requireTransfer(current.value === target.value, 'Editor contents changed. Review and retry.');
        checkIdentity(current, record);
        preflight(current, record.source);
        return replace(current, record.source);
    }

    function installTransfer() {
        const box = document.createElement('div');
        box.id = 'dgmod-transfer';
        box.style.cssText = 'background:#fff;color:#222;padding:6px;overflow-wrap:anywhere;font:13px/1.4 sans-serif';
        if (rawPage) box.style.cssText += ';position:fixed;right:8px;top:8px;max-width:40vw;z-index:9999';
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = rawPage ? 'Send Code to Roll20' : 'Paste Staged Code';
        const status = document.createElement('div');
        status.setAttribute('role', 'status');
        const metadata = document.createElement('div');
        metadata.style.whiteSpace = 'pre-wrap';
        box.append(button, status, metadata);
        const message = error => error instanceof TransferError ? error.message :
            'Transfer unavailable. Check Ace, browser resources and Tampermonkey access.';
        function refresh() {
            try { metadata.textContent = 'Active source: ' + describe(readStage()); }
            catch (error) { metadata.textContent = message(error); }
        }
        button.onclick = async () => {
            if (button.disabled) return;
            button.disabled = true;
            status.textContent = 'Checking source…';
            try { status.textContent = rawPage ? await stage() : paste(); }
            catch (error) { status.textContent = message(error); }
            finally { refresh(); button.disabled = false; }
        };
        if (rawPage) document.body.append(box);
        else {
            function mount() {
                const pane = document.querySelector('.script.tab-pane.active');
                if (pane && pane.previousElementSibling !== box) pane.before(box);
                if (!pane && status.textContent && !box.isConnected) document.body.prepend(box);
                button.disabled = !pane;
            }
            mount();
            // Ignore Ace rendering churn. Only pane changes can move this control.
            const containsPane = node => node.nodeType === 1 &&
                (node.matches('.script.tab-pane') || node.querySelector('.script.tab-pane'));
            const observer = new MutationObserver(records => {
                if (records.some(record => record.type === 'attributes'
                    ? record.target.matches('.script.tab-pane')
                    : [...record.addedNodes, ...record.removedNodes].some(containsPane))) mount();
            });
            observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
            window.addEventListener('pagehide', () => observer.disconnect(), { once: true });
        }
        refresh();
        if (typeof GM_addValueChangeListener === 'function') {
            GM_addValueChangeListener(KEY, refresh);
        }
    }

    if (rawPage) {
        try { provenance(location.href); } catch { return; }
        installTransfer();
        return;
    }
    if (location.origin !== 'https://app.roll20.net' || !location.pathname.startsWith('/campaigns/scripts/')) return;
    console.log(`${PREFIX} Version ${VERSION} initializing.`);

    installToolbar();
    observeConsoleLifecycle();
    installTransfer();

})();
