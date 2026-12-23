/**
 * citrana-graha-editor.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Graha edit bar — label, colour, retrograde, and delete for placed Grahas
 */
const CitranaGrahaEditor = (() => {
    const MAX_LABEL_LENGTH = 8;

    /** The parts of the Graha bar, or null when the page does not have it. */
    function getBar() {
        const find = (name) => document.getElementById(`text-edit-${name}`);
        const bar = {
            controls: find('controls'),
            input: find('input'),
            color: find('color'),
            save: find('save'),
            cancel: find('cancel'),
            remove: find('delete'),
            retrograde: find('retrograde')
        };
        if (Object.values(bar).includes(null)) {
            console.error('Text edit UI elements not found');
            return null;
        }
        return bar;
    }

    /**
     * Editing one Graha, from opening the bar until it closes. Changes show at once on the chart,
     * and are only kept when the edit is saved.
     */
    class GrahaEditSession {
        /**
         * @param {DrawingTools} tools
         * @param {Konva.Text} planetText
         * @param {(label: string, color: string, retrograde: boolean) => void} onUpdate
         * @param {object} bar - from getBar()
         */
        constructor(tools, planetText, onUpdate, bar) {
            this.tools = tools;
            this.planetText = planetText;
            this.onUpdate = onUpdate;
            this.bar = bar;
            this.listeners = new AbortController(); // ends all of them at once
            this.isDirty = false;
            this.initial = {
                // Older versions marked retrograde Grahas with a small letter in the label
                label: planetText.text().replace(/ᵣ/g, ''),
                color: planetText.fill() || '#000000',
                isRetrograde: planetText.textDecoration() === 'underline' || planetText.text().includes('ᵣ')
            };
            this.isRetrograde = this.initial.isRetrograde;
        }

        start() {
            const { bar, tools, planetText, initial } = this;
            tools.isEditingPlanet = true;
            tools.planetEditSession = this;
            planetText.draggable(false);
            planetText.text(initial.label);

            bar.input.value = initial.label;
            bar.input.removeAttribute('placeholder');
            bar.remove.style.display = 'inline-flex';
            this.showRetrograde();
            CitranaColorPicker.initGrahaBar();
            CitranaColorPicker.setValue(bar.color, initial.color, false);
            this.bindEvents();
            bar.controls.style.display = 'flex';

            // The bar has to be on the screen first
            setTimeout(() => {
                bar.input.focus();
                bar.input.value = this.isDirty ? bar.input.value : initial.label;
                bar.input.setSelectionRange(bar.input.value.length, bar.input.value.length);
            }, 100);
        }

        bindEvents() {
            const { bar, tools } = this;
            const { signal } = this.listeners;
            bar.save.addEventListener('click', () => tools.dismissPlanetEditing(), { signal });
            bar.cancel.addEventListener('click', () => tools.cancelPlanetEditing(), { signal });
            bar.remove.addEventListener('click', () => this.deletePlanet(), { signal });
            bar.retrograde.addEventListener('click', () => {
                this.isRetrograde = !this.isRetrograde;
                this.isDirty = true;
                this.showRetrograde();
            }, { signal });
            bar.input.addEventListener('input', () => this.showLabel(), { signal });
            bar.input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    tools.dismissPlanetEditing();
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    tools.cancelPlanetEditing();
                }
            }, { signal });
            CitranaColorPicker.setGrahaPickCallback((color) => {
                this.planetText.fill(color);
                this.isDirty = true;
                tools.layer.batchDraw();
            });
        }

        showLabel() {
            const { input } = this.bar;
            if (input.value.length > MAX_LABEL_LENGTH) {
                input.value = input.value.substring(0, MAX_LABEL_LENGTH);
            }
            this.planetText.text(input.value);
            this.isDirty = true;
            this.tools.layer.batchDraw();
        }

        showRetrograde() {
            this.planetText.textDecoration(this.isRetrograde ? 'underline' : '');
            this.bar.input.style.textDecoration = this.isRetrograde ? 'underline' : 'none';
            this.bar.retrograde.classList.toggle('active', this.isRetrograde);
            this.tools.layer.batchDraw();
        }

        /** Close the bar and let go of the Graha. */
        close() {
            this.listeners.abort();
            CitranaColorPicker.setGrahaPickCallback(null);
            this.bar.input.blur(); // or Firefox would still send it the next key
            this.bar.controls.style.display = 'none';
            this.bar.input.style.textDecoration = 'none';
            this.planetText.draggable(true);
            this.tools.planetEditSession = null;
            this.tools.isEditingPlanet = false;
        }

        /** @param {boolean} isSaved - false puts everything back as it was */
        finish(isSaved) {
            const label = this.bar.input.value.trim();
            const color = CitranaColorPicker.getValue(this.bar.color);
            this.close();
            if (isSaved && !this.isDirty) {
                return;
            }
            if (isSaved && label && label.length <= MAX_LABEL_LENGTH) {
                this.onUpdate?.(label, color, this.isRetrograde);
                window.app?.recordHistory('Edit Graha');
                return;
            }
            this.planetText.text(this.initial.label);
            this.planetText.fill(this.initial.color);
            this.planetText.textDecoration(this.initial.isRetrograde ? 'underline' : '');
            this.tools.layer.batchDraw();
        }

        deletePlanet() {
            this.close();
            const { _planetHouseNumber: houseNumber, _planetId: id } = this.planetText;
            window.app?.chartTemplates?.getActiveTemplate()?.removePlanetFromHouseById(houseNumber, id);
        }
    }

    /** Part of DrawingTools: these functions are added to it in citrana-drawing-commons.js. `this` is the DrawingTools. */
    const toolMethods = {
        /**
         * Make Graha text editable with live preview
         * @param {KonvaText} planetText - The Graha text object
         * @param {Function} onUpdate - Callback function to update the Graha label
         */
        makePlanetTextEditable(planetText, onUpdate) {
            // Double-click to edit Graha text (desktop)
            planetText.on('dblclick', () => {
                // Prevent multiple editing sessions
                if (this.isEditingPlanet) {
                    citranaDebug('Already editing a Graha, ignoring double-click');
                    return;
                }
                this.editPlanetText(planetText, onUpdate);
            });

            // Double-tap to edit Graha text (mobile)
            let lastTap = 0;
            let tapCount = 0;
            let tapTimer = null;

            planetText.on('tap', (e) => {
                const currentTime = new Date().getTime();
                const tapLength = currentTime - lastTap;

                if (tapLength < 500 && tapLength > 0) {
                    // Double tap detected
                    tapCount++;
                    if (tapCount === 2) {
                        clearTimeout(tapTimer);
                        tapCount = 0;

                        // Prevent multiple editing sessions
                        if (this.isEditingPlanet) {
                            citranaDebug('Already editing a Graha, ignoring double-tap');
                            return;
                        }

                        this.editPlanetText(planetText, onUpdate);
                    }
                } else {
                    tapCount = 1;
                }

                lastTap = currentTime;

                // Reset tap count after a delay
                if (tapTimer) clearTimeout(tapTimer);
                tapTimer = setTimeout(() => {
                    tapCount = 0;
                }, 500);
            });
        },

        /**
         * Edit Graha text using the floating UI
         * @param {KonvaText} planetText - The Graha text object
         * @param {Function} onUpdate - Callback function to update the Graha label
         */
        editPlanetText(planetText, onUpdate) {
            const bar = getBar();
            if (bar && !this.planetEditSession && bar.controls.style.display !== 'flex') {
                new GrahaEditSession(this, planetText, onUpdate, bar).start();
            }
        },

        /**
         * Dismiss the Graha edit bar (e.g. click outside, open drawing Edit UI, Presentation View).
         * Commits label, colour, and retrograde if the session was edited — same as Save.
         */
        dismissPlanetEditing() {
            if (this.planetEditSession?.finish) {
                this.planetEditSession.finish(true);
            }
        },

        /**
         * Discard in-progress Graha edits and close the edit bar (Cancel button / Escape).
         */
        cancelPlanetEditing() {
            if (this.planetEditSession?.finish) {
                this.planetEditSession.finish(false);
            }
        }
    };

    return {
        toolMethods
    };
})();
