// ==UserScript==
// @name         DGModConsoleTools
// @namespace    https://github.com/DarrynGlass
// @version      0.1.1
// @description  Copy and clear the Roll20 Mod Script Output Console.
// @author       Darryn Glass / OpenAI GPT-6.2
// @match        https://app.roll20.net/campaigns/scripts/*
// @grant        unsafeWindow
// @run-at       document-idle
// @noframes
// ==/UserScript==

/*
 * DGModConsoleTools
 *
 * Project Owner: Darryn Glass
 * AI Development: OpenAI GPT-6.2
 * Version: 0.1.1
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
 *   0.1.1 - Move toolbar outside console panel.
 *           Remove unused clipboard permission.
 *           Improve initialization diagnostics.
 *   0.1.0 - Initial implementation.
 */

(function () {
    'use strict';

    const VERSION = '0.1.1';
    const PREFIX = '[DGModConsoleTools]';
    const TOOLBAR_ID = 'dgmodconsoletools-toolbar';
    const STATUS_ID = 'dgmodconsoletools-status';
    const CONSOLE_ID = 'apiconsole';
    const PANEL_ID = 'consolepanel';

    let feedbackTimer;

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
     * Restore the toolbar if Roll20 rebuilds the console.
     */
    const observer = new MutationObserver(() => {
        installToolbar();
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    console.log(`${PREFIX} Version ${VERSION} initializing.`);

    installToolbar();

})();
