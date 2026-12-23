/**
 * citrana-app-shortcuts.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Keyboard shortcuts
 */

/** Part of CitranaApp: these functions are added to it in citrana-app.js. `this` is the app. */
const CitranaAppShortcuts = {
    setupKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {
            // Some browsers send an event without a key when they fill in a field
            if (!e.key || this.isEditingTextInPlace() || this.handleWindowKey(e)) {
                return;
            }

            // Typing in a field (e.g. the colour picker's HEX box) must not trigger shortcuts
            const isTyping = document.activeElement?.matches?.('input:not([type="checkbox"]), textarea, select');
            if (isTyping && !this.isModalBlockingShortcuts()) {
                return;
            }
            if (this.handleItemsKey(e) || this.isModalBlockingShortcuts()) {
                return;
            }
            // Ctrl/Cmd/Alt combinations belong to the browser, except undo and redo
            if (e.ctrlKey || e.metaKey || e.altKey) {
                this.handleUndoKey(e);
                return;
            }
            this.handleCanvasKey(e);
        });
    },

    /** Text on the canvas and the Graha bar handle every key themselves. */
    isEditingTextInPlace() {
        const { activeElement } = document;
        return Boolean(activeElement) && (activeElement === document.querySelector('.konva-textarea')
            || activeElement === document.getElementById('text-edit-input'));
    },

    /** Escape and Tab in windows, and Escape in Presentation View. @returns {boolean} True when used */
    handleWindowKey(e) {
        if (e.key === 'Tab') {
            return this.trapModalFocus(e);
        }
        if (e.key !== 'Escape') {
            return false;
        }
        if (this.dismissActiveModalOnEscape()) {
            e.preventDefault();
            return true;
        }
        if (this.presentationView && !e.defaultPrevented && !this.getActiveModal()) {
            e.preventDefault();
            this.togglePresentationView();
            return true;
        }
        return false;
    },

    /** I opens and closes Canvas Items. @returns {boolean} True for this key, used or not */
    handleItemsKey(e) {
        if (e.key.toLowerCase() !== 'i' || e.ctrlKey || e.metaKey || e.altKey) {
            return false;
        }
        if (document.getElementById('items-modal')?.classList.contains('active')) {
            e.preventDefault();
            this.itemsMenu?.close();
        } else if (!this.isModalBlockingShortcuts()) {
            e.preventDefault();
            this.itemsMenu?.open();
        }
        return true;
    },

    handleUndoKey(e) {
        const key = e.key.toLowerCase();
        if (e.altKey) {
            return;
        }
        if (key === 'z' && !e.shiftKey) {
            e.preventDefault();
            this.undo();
        } else if (key === 'y' || key === 'z') {
            e.preventDefault();
            this.redo();
        }
    },

    /** Single keys: tools, Graha Library pages, zoom, Aspect Lines, Delete, and Help. */
    handleCanvasKey(e) {
        const tools = { v: 'select', a: 'arrow', l: 'line', p: 'pen', k: 'laser', t: 'text', h: 'hand' };
        const key = e.key.toLowerCase();
        const run = (action) => {
            e.preventDefault();
            action();
        };

        if (Object.hasOwn(tools, key)) {
            if (key !== 'k' || this.drawingTools?.isLaserToolAvailable()) {
                run(() => this.setTool(tools[key]));
            }
        } else if (key >= '1' && key <= '5') {
            if (this.planetSystem?.goToPage(parseInt(key, 10))) {
                e.preventDefault();
            }
        } else if (['+', '=', '-'].includes(key)) {
            if (!this.zoomLocked) {
                run(() => (key === '-' ? this.zoomOut() : this.zoomIn()));
            }
        } else if (key === '0') {
            run(() => this.zoomToFit());
        } else if (key === 'd') {
            // D for Drishti. Holding the key down must not make the lines flicker.
            run(() => !e.repeat && this.setShowAspectLines(!this.options.showAspectLines));
        } else if (key === 'delete') {
            this.handleDeleteKey(e);
        } else if (key === '?' || key === '/') {
            run(() => this.openModal(document.getElementById('help-modal')));
        }
    },

    /** The selected Graha first, else the selected drawing (Select tool only). */
    handleDeleteKey(e) {
        if (this.chartTemplates?.removeSelectedPlanet()) {
            e.preventDefault();
        } else if (this.currentTool === 'select') {
            e.preventDefault();
            this.drawingTools.deleteSelectedShape();
        }
    }
};
