/**
 * citrana-app.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana 
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Main application coordinator that manages all components and application lifecycle
 */
class CitranaApp {
    constructor() {
        this.stage = null;
        this.layer = null;
        this.chartTemplates = null;
        this.planetSystem = null;
        this.drawingTools = null;
        this.contextMenu = null;
        this.itemsMenu = null;
        this.currentTool = 'select';
        this.isDrawing = false;
        this.lastPoint = null;
        this._selectPointerDownOnDrawing = false; // Select tool: mousedown on a drawing (prevents tap-clear when mouseup is elsewhere)
        this.exportWithWhiteBg = true; // Default: white background
        this.isExporting = false; // Prevent multiple concurrent exports
        this.isSessionBusy = false; // Prevent concurrent save/open session operations
        this.zoomLocked = true; // Block wheel and +/- zoom until user unlocks
        this.presentationView = false;
        this._modalFocusStack = [];
        this.options = {
            northHideIndicators: localStorage.getItem('citrana_north_hide_indicators') === '1',
            southHideIndicators: localStorage.getItem('citrana_south_hide_indicators') === '1',
            saveChartOnly: localStorage.getItem('citrana_save_chart_only') === '1',
            showAspectLines: localStorage.getItem('citrana_show_aspect_lines') === '1',
            animateAspectLines: localStorage.getItem('citrana_animate_aspect_lines') !== '0',
            ...CitranaAspects.readChoices(),
            zoomStep: CitranaZoom.resolveZoomStep(localStorage.getItem('citrana_zoom_step'))
        };
        this.init();
    }

    init() {
        citranaDebug('Initializing Citrana App...');

        this.setupCanvas();
        this.setupComponents();
        this.setupEventListeners();
        this.setupKeyboardShortcuts();
        this.drawingTools.syncBoundingBoxListening();
        // Each visit starts fresh; clear any legacy chart data from older builds.
        localStorage.removeItem('citranaChartData');

        // Show welcome modal on first visit
        this.showWelcomeModal();

        requestAnimationFrame(() => {
            CitranaCanvasHints?.update?.();
        });

        citranaDebug('App initialization complete');
    }

    setupCanvas() {
        const container = document.getElementById('canvas-container');
        this.stage = new Konva.Stage({
            container: 'canvas-container',
            width: container.offsetWidth,
            height: container.offsetHeight
        });

        // Safari-specific configuration for better drag and drop
        this.stage.draggable(false); // Disable stage dragging by default
        this.stage.on('dragstart', (e) => {
            // Prevent stage dragging when dragging Grahas
            if (e.target && e.target.name() && e.target.name().startsWith('planet-')) {
                e.evt.preventDefault();
            }
        });

        this.layer = new Konva.Layer();
        this.stage.add(this.layer);

        this.stage.on('scaleXChange scaleYChange', () => this.updateZoomLevel());

        citranaDebug('Canvas setup complete');
    }

    /**
     * Apply a cursor to the canvas container and Konva stage canvases (inherit alone is unreliable in some browsers).
     * @param {string} cursor
     */
    setCanvasCursor(cursor) {
        const container = document.getElementById('canvas-container');
        if (!container) {
            return;
        }

        container.style.cursor = cursor;

        const content = this.stage?.content;
        if (content) {
            content.style.cursor = cursor;
        }

        container.querySelectorAll('canvas').forEach((canvas) => {
            canvas.style.cursor = cursor;
        });
    }

    setupComponents() {
        this.chartTemplates = new ChartCoordinator(this.stage, this.layer);
        this.planetSystem = new PlanetSystem(this.stage, this.layer, this.chartTemplates);
        this.drawingTools = new DrawingTools(this.stage, this.layer);
        this.contextMenu = new ContextMenu();
        this.itemsMenu = new CitranaItemsMenu();

        // Initialize components
        this.planetSystem.init();
        this.contextMenu.init();
        this.itemsMenu.init();
        CitranaAnnotationFonts?.ensureLoaded?.();

        if (typeof CitranaColorPicker !== 'undefined') {
            CitranaColorPicker.initGrahaBar();
        }

        this.updateZoomLevel();

        this.history = new CitranaHistory({
            maxSteps: 50,
            captureState: () => this.captureHistoryState(),
            restoreState: (state) => this.restoreHistoryState(state)
        });
        this.history.record('Start');
        this.updateHistoryButtons();

        CitranaCanvasHints?.init?.(this);

        citranaDebug('Components setup complete');
    }

    /**
     * True when the Konva target is not a Graha, drawing, or control handle.
     * @param {Konva.Node|null} target
     * @returns {boolean}
     */
    isEmptyCanvasTarget(target) {
        if (!target || typeof target.name !== 'function') {
            return true;
        }

        const name = target.name() || '';
        if (name.startsWith('planet-') || name.startsWith('planet-hit-')) {
            return false;
        }
        if (name.startsWith('house-')) {
            return false;
        }
        if (name.startsWith('drawing-') || name.startsWith('bounding-box-')) {
            return false;
        }
        if (name === 'control-point-start' || name === 'control-point-end') {
            return false;
        }

        return true;
    }

    /**
     * True when the pointer hit an existing annotation (not chart content).
     * Used by the pen tool to avoid starting a stroke on top of another drawing.
     * @param {Konva.Node|null} target
     * @returns {boolean}
     */
    isAnnotationTarget(target) {
        if (!target || typeof target.name !== 'function') {
            return false;
        }

        const name = target.name() || '';
        return name.startsWith('drawing-') ||
            name.startsWith('bounding-box-') ||
            name === CitranaSelection?.PILL_NAME ||
            name === 'control-point-start' ||
            name === 'control-point-end';
    }

    clearPlanetSelection() {
        this.chartTemplates?.southIndianTemplate?.clearSelectedPlanet?.();
        this.chartTemplates?.northIndianTemplate?.clearSelectedPlanet?.();
    }

    clearBhavaHighlight() {
        this.chartTemplates?.southIndianTemplate?.clearHighlight?.();
        this.chartTemplates?.northIndianTemplate?.clearHighlight?.();
        window.selectedBhavaSouth = null;
        window.selectedBhavaNorth = null;
    }

    /**
     * Clear Graha, Bhava, and annotation selections plus any open edit bars.
     */
    clearCanvasSelection() {
        this.clearPlanetSelection();
        this.clearBhavaHighlight();
        this.drawingTools?.clearSelection?.();
        this.drawingTools?.editUI?.hide?.();
        this.drawingTools?.dismissPlanetEditing?.();
        this.notifyCanvasSelectionChanged();
    }

    getDrawingShapes() {
        return this.drawingTools?.layer?.find((node) => {
            const name = node.name();
            return name && name.startsWith('drawing-');
        }) || [];
    }

    /**
     * Current canvas selection for Canvas Items panel row highlight.
     * @returns {{ type: 'graha'|'bhava'|'annotation', houseNumber?: number, planetId?: string, shapeIndex?: number }|null}
     */
    getCanvasSelection() {
        const chartType = this.chartTemplates?.currentChartType;

        if (chartType === 'south-indian') {
            const template = this.chartTemplates.southIndianTemplate;
            const selectedPlanet = template?.selectedPlanet;
            if (selectedPlanet) {
                return {
                    type: 'graha',
                    houseNumber: selectedPlanet.houseNumber,
                    planetId: selectedPlanet.id
                };
            }

            const houseNumber = template?.selectedHouse || window.selectedBhavaSouth;
            if (houseNumber) {
                return { type: 'bhava', houseNumber: parseInt(houseNumber, 10) };
            }
        } else if (chartType === 'north-indian') {
            const template = this.chartTemplates.northIndianTemplate;
            const selectedPlanet = template?.selectedPlanet;
            if (selectedPlanet) {
                return {
                    type: 'graha',
                    houseNumber: selectedPlanet.houseNumber,
                    planetId: selectedPlanet.id
                };
            }

            const houseNumber = template?.selectedHouse || window.selectedBhavaNorth;
            if (houseNumber) {
                return { type: 'bhava', houseNumber: parseInt(houseNumber, 10) };
            }
        }

        const selectedShape = this.drawingTools?.selectedShape;
        if (selectedShape?.name?.()?.startsWith('drawing-')) {
            const shapes = this.getDrawingShapes();
            const shapeIndex = shapes.indexOf(selectedShape);
            if (shapeIndex >= 0) {
                return { type: 'annotation', shapeIndex };
            }
        }

        return null;
    }

    notifyCanvasSelectionChanged() {
        this.itemsMenu?.refreshSelectionHighlight?.();
        CitranaAspects.sync();
    }

    setupEventListeners() {
        // Tool selection
        document.getElementById('select-tool').addEventListener('click', () => this.setTool('select'));
        document.getElementById('arrow-tool').addEventListener('click', () => this.setTool('arrow'));
        document.getElementById('line-tool').addEventListener('click', () => this.setTool('line'));
        document.getElementById('pen-tool').addEventListener('click', () => this.setTool('pen'));
        document.getElementById('laser-tool').addEventListener('click', () => this.setTool('laser'));
        document.getElementById('text-tool').addEventListener('click', () => this.setTool('text'));
        document.getElementById('hand-tool').addEventListener('click', () => this.setTool('hand'));
        document.getElementById('heading-tool').addEventListener('click', () => this.setTool('heading'));

        // Action buttons
        document.getElementById('undo-btn').addEventListener('click', () => this.undo());
        document.getElementById('redo-btn').addEventListener('click', () => this.redo());
        document.getElementById('export-btn').addEventListener('click', () => this.exportChart());

        const saveSessionBtn = document.getElementById('save-session-btn');
        const openSessionBtn = document.getElementById('open-session-btn');
        const openSessionInput = document.getElementById('open-session-input');

        if (saveSessionBtn) {
            saveSessionBtn.addEventListener('click', () => this.saveSession());
        }

        if (openSessionBtn && openSessionInput) {
            openSessionBtn.addEventListener('click', () => {
                this.showOpenSessionDialog();
            });

            openSessionInput.addEventListener('change', (e) => {
                const file = e.target.files?.[0];
                if (file) {
                    this.openSessionFromFile(file);
                }
                e.target.value = '';
            });
        }

        // Toggle Transparency Button
        const toggleBtn = document.getElementById('toggle-transparency-btn');
        if (toggleBtn) {
            toggleBtn.addEventListener('click', () => {
                if (this.options.saveChartOnly) {
                    return;
                }
                this.exportWithWhiteBg = !this.exportWithWhiteBg;
                this.updateTransparencyToggleUI();
            });
        }
        this.applySaveChartOnlyTransparency();

        // Help, About, and Welcome
        this.setupWindowListeners();

        this.setupOptionsListeners();

        // Zoom controls
        document.getElementById('zoom-in').addEventListener('click', () => this.zoomIn());
        document.getElementById('zoom-out').addEventListener('click', () => this.zoomOut());
        document.getElementById('reset-zoom').addEventListener('click', () => this.zoomToFit());
        document.getElementById('zoom-lock').addEventListener('click', () => this.toggleZoomLock());

        this.updateZoomLockUI();

        this.setupPointerListeners();

        this.setupPresentationExitButton();

        // Safari-specific fix for toolbar visibility
        this.setupSafariToolbarFix();

        // Prevent zooming on input focus in mobile browsers
        this.setupMobileInputZoomPrevention();

        // Window resize
        window.addEventListener('resize', () => this.handleResize());
        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', () => this.handleResize());
        }

        // Confirmation Dialog
        this.setupConfirmationDialog();

        this.setupToolbarScroll();
    }

    setTool(tool) {
        if (tool === 'laser' && !this.drawingTools?.isLaserToolAvailable()) {
            tool = 'select';
        }

        this.currentTool = tool;
        this.drawingTools.setTool(tool);

        // Update UI
        document.querySelectorAll('.toolbar-btn').forEach(btn => btn.classList.remove('active'));
        const mainBtn = document.getElementById(`${tool}-tool`);
        if (mainBtn) mainBtn.classList.add('active');

        // Update cursor and touch behavior
        if (tool === 'hand') {
            this.setCanvasCursor('grab');
            // Don't enable draggable here - only enable it during touch/mouse down
        } else if (tool === 'select') {
            this.setCanvasCursor('default');
            // Ensure stage is not draggable when switching to select tool
            this.stage.draggable(false);
        } else {
            this.setCanvasCursor('crosshair');
            // Ensure stage is not draggable for drawing tools
            this.stage.draggable(false);
        }

        citranaDebug(`Tool set to: ${tool}`);
    }

    isTouchDevice() {
        return CitranaDevice.isTouchDevice();
    }

    notifyCanvasContentCreated() {
        CitranaCanvasHints?.dismiss?.();
    }

    refreshCanvasHints() {
        CitranaCanvasHints?.scheduleUpdate?.();
    }

    handleResize() {
        const container = document.getElementById('canvas-container');
        if (!container || !this.stage) return;

        const width = window.visualViewport?.width ?? container.offsetWidth;
        const height = window.visualViewport?.height ?? container.offsetHeight;
        this.stage.width(width);
        this.stage.height(height);
        this.stage.batchDraw();
        CitranaLaser?.resize?.();
        this.updateToolbarScrollButtons?.();
        this.refreshCanvasHints?.();
    }

    updateZoomLevel() {
        if (!this.stage) return;

        const zoomLevel = document.getElementById('zoom-level');
        if (!zoomLevel) return;

        const zoomPercent = Math.round(this.stage.scaleX() * 100);
        zoomLevel.textContent = `${zoomPercent}%`;
        this.zoomLevel = this.stage.scaleX();
    }

    zoomIn() {
        if (this.zoomLocked) return;
        this.chartTemplates?.zoomIn();
    }

    zoomOut() {
        if (this.zoomLocked) return;
        this.chartTemplates?.zoomOut();
    }

    zoomToFit() {
        this.chartTemplates?.zoomToFit();
    }

    toggleZoomLock() {
        this.zoomLocked = !this.zoomLocked;
        this.updateZoomLockUI();
    }

    updateZoomLockUI() {
        const lockBtn = document.getElementById('zoom-lock');
        const zoomInBtn = document.getElementById('zoom-in');
        const zoomOutBtn = document.getElementById('zoom-out');
        if (!lockBtn) return;

        const locked = this.zoomLocked;
        const iconName = locked ? 'lock' : 'lock-open';

        lockBtn.innerHTML = `<i data-lucide="${iconName}"></i>`;
        lockBtn.title = locked ? 'Unlock zoom' : 'Lock zoom';
        lockBtn.setAttribute('aria-label', lockBtn.title);
        lockBtn.setAttribute('aria-pressed', locked ? 'true' : 'false');

        if (zoomInBtn) zoomInBtn.disabled = locked;
        if (zoomOutBtn) zoomOutBtn.disabled = locked;

        if (typeof lucide !== 'undefined') {
            lucide.createIcons();
        }
    }

    clearChart() {
        // Tear down selection and edit UI while Konva nodes still exist (same pattern as undo restore).
        this.clearCanvasSelection();
        this.drawingTools?.clearLaser?.();
        if (this.drawingTools) {
            this.drawingTools.isDrawing = false;
        }
        this.isDrawing = false;
        document.querySelector('.konva-textarea')?.remove();

        this.layer.destroyChildren();
        this.stage.batchDraw();
        this.chartTemplates.clearChart();
        localStorage.removeItem('citranaChartData');
        window.selectedBhavaSouth = null;
        window.selectedBhavaNorth = null;
        this.recordHistory('Clear canvas');
        citranaDebug('Chart cleared');
    }

    resetChart() {
        // Clear all Grahas from the chart
        this.chartTemplates.clearAllPlanets();
        // Clear all annotations/drawings
        this.drawingTools.clearAll();
        // Clear bhava selection used as drop fallback
        window.selectedBhavaSouth = null;
        window.selectedBhavaNorth = null;
        this.recordHistory('Reset chart');
        this.layer.batchDraw();
        citranaDebug('Chart reset: all Grahas and annotations cleared');
    }

    resetDrawings() {
        // Clear only the drawings (arrows, lines, pen strokes, text, headings)
        this.drawingTools.clearAll();

        // Hide edit UI if it's showing
        this.drawingTools.editUI?.hide();

        this.recordHistory('Reset annotations');
        this.layer.batchDraw();
        citranaDebug('Drawings reset: all drawing elements cleared while keeping chart structure and Grahas');
    }
}

// Each part of the app has its own file, loaded before this one
Object.assign(
    CitranaApp.prototype,
    CitranaAppDialogs,
    CitranaAppExport,
    CitranaAppOptions,
    CitranaAppShortcuts,
    CitranaAppPointer,
    CitranaAppHistory,
    CitranaAppScreen
);

// App initialization is handled in index.html
// This prevents duplicate initialization 