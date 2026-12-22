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
            // Check if we're in text editing mode
            const textarea = document.querySelector('.konva-textarea');
            const textEditInput = document.getElementById('text-edit-input');
            if ((textarea && document.activeElement === textarea) ||
                (textEditInput && document.activeElement === textEditInput)) {
                // Only allow Enter and Escape in text editing mode
                if (e.key === 'Enter' || e.key === 'Escape') {
                    return; // Let the textarea handle these
                }
                return; // Ignore all other keyboard shortcuts during text editing
            }

            if (e.key === 'Escape' && this.dismissActiveModalOnEscape()) {
                e.preventDefault();
                return;
            }

            if (e.key === 'Escape' && this.presentationView && !e.defaultPrevented && !this.getActiveModal()) {
                e.preventDefault();
                this.togglePresentationView();
                return;
            }

            if (e.key === 'Tab' && this.trapModalFocus(e)) {
                return;
            }

            // Typing in a field (e.g. the colour picker's HEX box) must not trigger shortcuts
            const isTyping = document.activeElement?.matches?.('input:not([type="checkbox"]), textarea, select');
            if (isTyping && !this.isModalBlockingShortcuts()) {
                return;
            }

            if ((e.key === 'i' || e.key === 'I') && !e.ctrlKey && !e.metaKey && !e.altKey) {
                const itemsModal = document.getElementById('items-modal');
                if (itemsModal?.classList.contains('active')) {
                    e.preventDefault();
                    this.itemsMenu?.close();
                    return;
                }
                if (!this.isModalBlockingShortcuts()) {
                    e.preventDefault();
                    this.itemsMenu?.open();
                }
                return;
            }

            if (this.isModalBlockingShortcuts()) {
                return;
            }

            // Ctrl/Cmd/Alt combinations belong to the browser, except undo and redo
            if (e.ctrlKey || e.metaKey || e.altKey) {
                const key = e.key.toLowerCase();
                if (!e.altKey && key === 'z' && !e.shiftKey) {
                    e.preventDefault();
                    this.undo();
                } else if (!e.altKey && (key === 'y' || (key === 'z' && e.shiftKey))) {
                    e.preventDefault();
                    this.redo();
                }
                return;
            }

            // Tool shortcuts
            if (e.key === 'v' || e.key === 'V') {
                e.preventDefault();
                this.setTool('select');
            } else if (e.key === 'a' || e.key === 'A') {
                e.preventDefault();
                this.setTool('arrow');
            } else if (e.key === 'l' || e.key === 'L') {
                e.preventDefault();
                this.setTool('line');
            } else if (e.key === 'p' || e.key === 'P') {
                e.preventDefault();
                this.setTool('pen');
            } else if ((e.key === 'k' || e.key === 'K') && this.drawingTools?.isLaserToolAvailable()) {
                e.preventDefault();
                this.setTool('laser');
            } else if (e.key === 't' || e.key === 'T') {
                e.preventDefault();
                this.setTool('text');
            } else if (e.key === 'h' || e.key === 'H') {
                e.preventDefault();
                this.setTool('hand');
            } else if (e.key >= '1' && e.key <= '5') {
                const page = parseInt(e.key, 10);
                if (this.planetSystem?.goToPage(page)) {
                    e.preventDefault();
                }
            }

            // Zoom shortcuts
            if (e.key === '+' || e.key === '=') {
                if (!this.zoomLocked) {
                    e.preventDefault();
                    this.zoomIn();
                }
            } else if (e.key === '-') {
                if (!this.zoomLocked) {
                    e.preventDefault();
                    this.zoomOut();
                }
            } else if (e.key === '0') {
                e.preventDefault();
                this.zoomToFit();
            }

            // Delete: selected Graha first, else selected drawing (Select tool only)
            if (e.key === 'Delete') {
                const chartType = this.chartTemplates?.currentChartType;
                if (chartType === 'south-indian') {
                    const selected = this.chartTemplates.southIndianTemplate?.selectedPlanet;
                    if (selected) {
                        e.preventDefault();
                        this.chartTemplates.southIndianTemplate.removePlanetFromHouseById(
                            selected.houseNumber,
                            selected.id
                        );
                        return;
                    }
                } else if (chartType === 'north-indian') {
                    const selected = this.chartTemplates.northIndianTemplate?.selectedPlanet;
                    if (selected) {
                        e.preventDefault();
                        this.chartTemplates.northIndianTemplate.removePlanetFromHouseById(
                            selected.houseNumber,
                            selected.id
                        );
                        return;
                    }
                }
                if (this.currentTool === 'select') {
                    e.preventDefault();
                    this.drawingTools.deleteSelectedShape();
                }
            }

            // Help modal shortcut
            if (e.key === '?' || e.key === '/') {
                e.preventDefault();
                const helpModal = document.getElementById('help-modal');
                if (helpModal) {
                    this.openModal(helpModal);
                }
            }
        });
    }
};
