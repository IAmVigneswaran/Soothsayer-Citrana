/**
 * citrana-graha-editor.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Graha edit bar — label, colour, retrograde, and delete for placed Grahas
 */
const CitranaGrahaEditor = (() => {
    /** Part of DrawingTools: these functions are added to it in citrana-drawing-tools.js. `this` is the DrawingTools. */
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
            const textEditControls = document.getElementById('text-edit-controls');
            if (textEditControls && textEditControls.style.display === 'flex') {
                citranaDebug('Text edit controls already visible, ignoring edit request');
                return;
            }

            const textEditInput = document.getElementById('text-edit-input');
            const textEditColor = document.getElementById('text-edit-color');
            const saveButton = document.getElementById('text-edit-save');
            const cancelButton = document.getElementById('text-edit-cancel');
            const deleteButton = document.getElementById('text-edit-delete');
            const retrogradeButton = document.getElementById('text-edit-retrograde');

            if (!textEditControls || !textEditInput || !textEditColor || !saveButton || !cancelButton) {
                console.error('Text edit UI elements not found');
                return;
            }

            const initialText = planetText.text().replace(/ᵣ/g, '');
            const initialColor = planetText.fill() || '#000000';
            const initialRetrograde = planetText.textDecoration() === 'underline' || planetText.text().includes('ᵣ');
            let retrogradeState = initialRetrograde;
            let sessionDirty = false;

            const editingPlanetText = planetText;

            const markSessionDirty = () => {
                sessionDirty = true;
            };

            const restoreInitialAppearance = () => {
                editingPlanetText.text(initialText);
                editingPlanetText.fill(initialColor);
                editingPlanetText.textDecoration(initialRetrograde ? 'underline' : '');
                this.layer.batchDraw();
            };

            const removeSessionListeners = () => {
                saveButton.removeEventListener('click', handleSave);
                cancelButton.removeEventListener('click', handleCancel);
                textEditInput.removeEventListener('keydown', handleKeyDown);
                textEditInput.removeEventListener('input', handleInput);
                CitranaColorPicker.setGrahaPickCallback(null);
                if (deleteButton) {
                    deleteButton.removeEventListener('click', handleDelete);
                }
                if (retrogradeButton && handleRetrograde) {
                    retrogradeButton.removeEventListener('click', handleRetrograde);
                }
            };

            const teardownSession = () => {
                removeSessionListeners();
                textEditControls.style.display = 'none';
                if (textEditInput) {
                    textEditInput.style.textDecoration = 'none';
                }
                editingPlanetText.draggable(true);
                this.isEditingPlanet = false;
                this.planetEditSession = null;
            };

            const finishEditing = (save = false) => {
                if (!this.planetEditSession) {
                    return;
                }

                const wasDirty = sessionDirty;
                removeSessionListeners();
                this.planetEditSession = null;
                textEditControls.style.display = 'none';

                if (save && wasDirty) {
                    const newText = textEditInput.value.trim();
                    const newColor = CitranaColorPicker.getValue(textEditColor);
                    if (newText && newText.length <= 8) {
                        if (onUpdate) {
                            onUpdate(newText, newColor, retrogradeState);
                        }
                        window.app?.recordHistory('Edit Graha');
                    } else {
                        restoreInitialAppearance();
                    }
                } else if (!save) {
                    restoreInitialAppearance();
                }

                if (textEditInput) {
                    textEditInput.style.textDecoration = 'none';
                }

                editingPlanetText.draggable(true);
                this.isEditingPlanet = false;
            };

            const handleSave = () => this.dismissPlanetEditing();
            const handleCancel = () => this.cancelPlanetEditing();

            const handleDelete = () => {
                teardownSession();

                if (editingPlanetText._planetHouseNumber !== undefined && editingPlanetText._planetId !== undefined && window.app?.chartTemplates) {
                    const chartType = window.app.chartTemplates.currentChartType;
                    if (chartType === 'south-indian' && window.app.chartTemplates.southIndianTemplate) {
                        window.app.chartTemplates.southIndianTemplate.removePlanetFromHouseById(
                            editingPlanetText._planetHouseNumber,
                            editingPlanetText._planetId
                        );
                    } else if (chartType === 'north-indian' && window.app.chartTemplates.northIndianTemplate) {
                        window.app.chartTemplates.northIndianTemplate.removePlanetFromHouseById(
                            editingPlanetText._planetHouseNumber,
                            editingPlanetText._planetId
                        );
                    }
                }
            };

            const handleKeyDown = (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this.dismissPlanetEditing();
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    this.cancelPlanetEditing();
                }
            };

            const handleInput = () => {
                let newText = textEditInput.value;
                if (newText.length > 8) {
                    newText = newText.substring(0, 8);
                    textEditInput.value = newText;
                }

                editingPlanetText.text(newText);
                editingPlanetText.textDecoration(retrogradeState ? 'underline' : '');
                this.layer.batchDraw();
                markSessionDirty();
            };

            const handleColorChange = (hex) => {
                editingPlanetText.fill(hex);
                this.layer.batchDraw();
                markSessionDirty();
            };

            let handleRetrograde = null;
            const applyRetrogradePreview = (isRetrograde) => {
                editingPlanetText.textDecoration(isRetrograde ? 'underline' : '');
                textEditInput.style.textDecoration = isRetrograde ? 'underline' : 'none';
                if (retrogradeButton) {
                    retrogradeButton.classList.toggle('active', isRetrograde);
                }
                this.layer.batchDraw();
            };

            this.isEditingPlanet = true;
            this.planetEditSession = {
                finish: finishEditing
            };

            if (retrogradeButton) {
                applyRetrogradePreview(retrogradeState);
                handleRetrograde = () => {
                    retrogradeState = !retrogradeState;
                    applyRetrogradePreview(retrogradeState);
                    markSessionDirty();
                };
                retrogradeButton.addEventListener('click', handleRetrograde);
            }

            if (deleteButton) {
                deleteButton.style.display = 'inline-flex';
            }

            textEditInput.value = initialText;
            CitranaColorPicker.initGrahaBar();
            CitranaColorPicker.setValue(textEditColor, initialColor, false);
            CitranaColorPicker.setGrahaPickCallback(handleColorChange);
            if (planetText.text().includes('ᵣ')) {
                editingPlanetText.text(initialText);
            }

            textEditControls.style.display = 'flex';

            setTimeout(() => {
                textEditInput.focus();
                if (textEditInput.value !== initialText) {
                    textEditInput.value = initialText;
                }
                const length = textEditInput.value.length;
                textEditInput.setSelectionRange(length, length);
            }, 100);

            editingPlanetText.draggable(false);

            saveButton.addEventListener('click', handleSave);
            cancelButton.addEventListener('click', handleCancel);
            textEditInput.addEventListener('keydown', handleKeyDown);
            textEditInput.addEventListener('input', handleInput);
            if (deleteButton) {
                deleteButton.addEventListener('click', handleDelete);
            }

            textEditInput.removeAttribute('placeholder');
        },

        /**
         * Persist retrograde underline state for a Graha on the chart
         * @param {KonvaText} planetText - The Graha text object
         * @param {boolean} retrograde - Whether the Graha is retrograde
         */
        setPlanetRetrogradeState(planetText, retrograde) {
            if (!planetText || planetText._planetHouseNumber === undefined || !window.app?.chartTemplates) {
                return;
            }

            const chartType = window.app.chartTemplates.currentChartType;
            const template = chartType === 'south-indian' ?
                window.app.chartTemplates.southIndianTemplate :
                window.app.chartTemplates.northIndianTemplate;
            const houseData = chartType === 'south-indian' ?
                template.houseDataSouth :
                template.houseDataNorth;
            const house = houseData[planetText._planetHouseNumber];
            const planet = house?.planets?.find((p) => p.id === planetText._planetId);

            if (planet) {
                planet.retrograde = retrograde;
            }

            planetText.textDecoration(retrograde ? 'underline' : '');
            planetText.getLayer()?.batchDraw();

            if (window.app?.recordHistory) {
                window.app.recordHistory('Edit Graha');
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
