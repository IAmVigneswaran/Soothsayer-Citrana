/**
 * citrana-app-history.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Undo, redo, and session files — capturing the canvas and restoring it
 */

/** Part of CitranaApp: these functions are added to it in citrana-app.js. `this` is the app. */
const CitranaAppHistory = {
    // --- HISTORY (undo / redo) ---
    recordHistory(label = 'Edit') {
        this.history?.record(label);
        this.updateHistoryButtons();
        // Every change to the chart passes through here
        CitranaAspects.sync();
    },

    captureHistoryState() {
        return {
            chartData: this.chartTemplates.getChartData(),
            drawingData: this.serializeDrawings()
        };
    },

    restoreHistoryState(state) {
        if (!state) return;

        const savedViewport = {
            scaleX: this.stage.scaleX(),
            scaleY: this.stage.scaleY(),
            x: this.stage.x(),
            y: this.stage.y()
        };

        this.drawingTools?.editUI?.hide();
        this.clearPlanetSelection();
        this.drawingTools?.clearSelection?.();
        document.querySelector('.konva-textarea')?.remove();

        this.chartTemplates.loadChartData(state.chartData);
        this.restoreDrawings(state.drawingData);

        this.drawingTools?.updateDrawingObjectsDraggable(this.currentTool === 'select');
        this.drawingTools?.syncBoundingBoxListening?.();

        // loadChartData → clearChart() resets stage to 1× at origin; restore user's zoom/pan
        this.stage.scale({ x: savedViewport.scaleX, y: savedViewport.scaleY });
        this.stage.position({ x: savedViewport.x, y: savedViewport.y });
        this.updateZoomLevel();

        window.selectedBhavaSouth = null;
        window.selectedBhavaNorth = null;
        this.layer.batchDraw();
    },

    serializeDrawings() {
        return this.layer.find((node) => {
            const name = node.name();
            return name && name.startsWith('drawing-');
        }).map((node) => {
            const obj = node.toObject();
            const className = node.getClassName?.();

            if (className === 'Arrow' || className === 'Line') {
                obj.attrs = {
                    ...obj.attrs,
                    points: node.points().slice(),
                    x: node.x(),
                    y: node.y()
                };
                if (node.name()?.includes('drawing-arrow')) {
                    obj.attrs.arrowAnchors = node.getAttr('arrowAnchors');
                    obj.attrs.arrowStrokeWidth = node.getAttr('arrowStrokeWidth');
                    obj.attrs.arrowPointerLength = node.getAttr('arrowPointerLength');
                    obj.attrs.arrowPointerWidth = node.getAttr('arrowPointerWidth');
                }
            } else if (className === 'Text') {
                obj.attrs = {
                    ...obj.attrs,
                    x: node.x(),
                    y: node.y(),
                    text: node.text()
                };
            } else if (className === 'Shape' && node.getAttr('penTaper')) {
                obj.attrs = {
                    ...obj.attrs,
                    penTaper: true,
                    penTaperPoints: node.getAttr('penTaperPoints')?.slice(),
                    penTaperWidths: node.getAttr('penTaperWidths')?.slice(),
                    penStrokeColor: node.getAttr('penStrokeColor'),
                    penBaseWidth: node.getAttr('penBaseWidth'),
                    x: node.x(),
                    y: node.y()
                };
            }

            return obj;
        });
    },

    restoreDrawings(drawingData) {
        this.drawingTools.restorePersistedDrawings(drawingData);
    },

    undo() {
        this.history?.undo();
        this.updateHistoryButtons();
    },

    redo() {
        this.history?.redo();
        this.updateHistoryButtons();
    },

    updateHistoryButtons() {
        const undoBtn = document.getElementById('undo-btn');
        const redoBtn = document.getElementById('redo-btn');
        if (!undoBtn || !redoBtn) return;

        undoBtn.disabled = !this.history?.canUndo();
        redoBtn.disabled = !this.history?.canRedo();
    },

    // --- SESSION (.citrana.json) ---
    hasSessionContent() {
        return !!(this.chartTemplates?.hasActiveChart()
            || (this.serializeDrawings()?.length > 0));
    },

    saveSession() {
        if (this.isExporting || this.isSessionBusy) {
            return;
        }

        if (typeof CitranaSession === 'undefined') {
            this.showAlertDialog('Session save is unavailable.', { title: 'Save Session' });
            return;
        }

        this.showSaveAsDialog({
            title: 'Save Session',
            message: 'Choose a file name for your session.',
            defaultFileName: CitranaSession.buildExportFileName(),
            requiredExtension: CitranaSession.FILE_EXTENSION,
            onSave: (fileName) => this.runSaveSession(fileName)
        });
    },

    runSaveSession(fileName) {
        if (this.isExporting || this.isSessionBusy) {
            return;
        }

        if (typeof CitranaSession === 'undefined') {
            this.showAlertDialog('Session save is unavailable.', { title: 'Save Session' });
            return;
        }

        this.isSessionBusy = true;
        this.showProgressModal('Saving Session', 'Capturing chart data...');

        requestAnimationFrame(() => {
            try {
                this.updateProgressModal(40, 'Serialising chart and Annotations...');
                const session = CitranaSession.capture(this);
                this.updateProgressModal(75, 'Preparing download...');
                CitranaSession.download(session, fileName);
                this.completeProgressModal('Session saved successfully!', () => {
                    this.isSessionBusy = false;
                });
            } catch (error) {
                console.error('Error saving session:', error);
                this.failProgressModal(error.message || 'Could not save session.', () => {
                    this.isSessionBusy = false;
                });
            }
        });
    },

    openSessionFromFile(file) {
        if (typeof CitranaSession === 'undefined') {
            this.showAlertDialog('Session open is unavailable.', { title: 'Open Session' });
            return;
        }

        CitranaSession.readFile(file)
            .then((session) => {
                const apply = () => this.applyImportedSession(session);

                if (this.hasSessionContent()) {
                    this.showConfirmationDialog(
                        'Opening a session will replace your current chart and Annotations. Do you want to continue?',
                        apply
                    );
                } else {
                    apply();
                }
            })
            .catch((error) => {
                console.error('Error reading session:', error);
                this.showAlertDialog(error.message || 'Could not open session.', {
                    title: 'Could not open session'
                });
            });
    },

    applyImportedSession(session) {
        if (this.isExporting || this.isSessionBusy) {
            return;
        }

        this.isSessionBusy = true;
        this.showProgressModal('Opening Session', 'Restoring chart...');

        requestAnimationFrame(() => {
            try {
                this.updateProgressModal(45, 'Restoring chart and Grahas...');
                this.restoreSessionState(session);
                this.completeProgressModal('Session opened successfully!', () => {
                    this.isSessionBusy = false;
                    citranaDebug('Session imported successfully');
                });
            } catch (error) {
                console.error('Error importing session:', error);
                this.failProgressModal(error.message || 'Could not open session.', () => {
                    this.isSessionBusy = false;
                });
            }
        });
    },

    restoreSessionState(session) {
        if (!session) return;

        this.drawingTools?.editUI?.hide();
        this.clearPlanetSelection();
        this.drawingTools?.clearSelection?.();

        this.chartTemplates.loadChartData(session.chartData);
        this.restoreDrawings(session.drawingData || []);
        CitranaSession.applyOptions(this, session.options);
        CitranaAspects.setPins(session.pinnedAspects || []);

        if (this.chartTemplates?.hasActiveChart()) {
            this.chartTemplates.zoomToFit();
        } else {
            this.stage.scale({ x: 1, y: 1 });
            this.stage.position({ x: 0, y: 0 });
            this.updateZoomLevel();
        }

        window.selectedBhavaSouth = null;
        window.selectedBhavaNorth = null;
        this.layer.batchDraw();

        const baseline = this.captureHistoryState();
        this.history?.resetToState(baseline, 'Imported session');
        this.updateHistoryButtons();

        if (this.hasSessionContent()) {
            this.notifyCanvasContentCreated();
        } else {
            CitranaCanvasHints?.update?.();
        }
    }
};
