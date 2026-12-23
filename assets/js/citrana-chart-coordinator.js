/**
 * citrana-chart-coordinator.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana 
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Coordinates between South Indian and North Indian chart templates
 */
class ChartCoordinator {
    constructor(stage, layer) {
        this.stage = stage;
        this.layer = layer;
        this.currentChartType = null;
        this.southIndianTemplate = new SouthIndianChartTemplate(stage, layer);
        this.northIndianTemplate = new NorthIndianChartTemplate(stage, layer);
        this.templates = [this.southIndianTemplate, this.northIndianTemplate];
    }

    /** The template of the chart on the canvas, or null. All work on a chart goes through this. */
    getActiveTemplate() {
        return this.templates.find((template) => template.settings.type === this.currentChartType) ?? null;
    }

    /** Remove the outline of a selected Graha. */
    clearSelectedPlanet() {
        this.templates.forEach((template) => template.clearSelectedPlanet());
    }

    /** Remove the highlight of a selected Bhava, which then no longer receives the next Graha. */
    clearHighlight() {
        this.templates.forEach((template) => template.clearHighlight());
        this.clearDropTarget();
    }

    /** The Bhava that receives the next Graha from the library, wherever it is dropped. */
    getDropTarget() {
        return this.getActiveTemplate()?.dropTarget ?? null;
    }

    clearDropTarget() {
        this.templates.forEach((template) => {
            template.dropTarget = null;
        });
    }

    /** Delete the selected Graha. @returns {boolean} False when none is selected */
    removeSelectedPlanet() {
        const template = this.getActiveTemplate();
        const selected = template?.selectedPlanet;
        if (!selected) {
            return false;
        }
        template.removePlanetFromHouseById(selected.houseNumber, selected.id);
        return true;
    }

    getStage() {
        return this.stage;
    }

    stagePointerToChartCoords(pointer) {
        if (!this.stage || !pointer) return null;
        const scale = this.stage.scaleX();
        const stagePos = this.stage.position();
        return {
            x: (pointer.x - stagePos.x) / scale,
            y: (pointer.y - stagePos.y) / scale
        };
    }

    clientToChartCoords(clientX, clientY) {
        if (!this.stage) return null;
        const stageBox = this.stage.container().getBoundingClientRect();
        return this.stagePointerToChartCoords({
            x: clientX - stageBox.left,
            y: clientY - stageBox.top
        });
    }

    findHouseAtChartPoint(px, py) {
        return this.getActiveTemplate()?.findHouseAtChartPoint(px, py) ?? null;
    }

    findHouseAtPointer(pointer) {
        const coords = this.stagePointerToChartCoords(pointer);
        if (!coords) return null;
        return this.findHouseAtChartPoint(coords.x, coords.y);
    }

    findHouseAtClientPoint(clientX, clientY) {
        const coords = this.clientToChartCoords(clientX, clientY);
        if (!coords) return null;
        return this.findHouseAtChartPoint(coords.x, coords.y);
    }

    /**
     * Resolve target bhava for Graha library drop or in-chart Graha drag end.
     * Pointer and client coords are converted for stage zoom/pan; chart-local fallback
     * uses coordinates already in chart space (e.g. dragged node position).
     */
    resolveDropHouse({ event = null, chartLocalX = null, chartLocalY = null } = {}) {
        if (!this.stage) return null;

        const pointer = this.stage.getPointerPosition();
        if (pointer) {
            const house = this.findHouseAtPointer(pointer);
            if (house) return house;
        }

        if (event?.evt) {
            const { clientX, clientY } = event.evt;
            if (clientX != null && clientY != null) {
                const house = this.findHouseAtClientPoint(clientX, clientY);
                if (house) return house;
            }
        }

        if (chartLocalX != null && chartLocalY != null) {
            return this.findHouseAtChartPoint(chartLocalX, chartLocalY);
        }

        return null;
    }

    /** @param {string} type - 'south-indian' or 'north-indian' */
    createChart(type) {
        this.clearChart();
        this.currentChartType = type;
        this.getActiveTemplate().createChart();
        window.app?.notifyCanvasContentCreated?.();
    }

    createSouthIndianChart() {
        this.createChart('south-indian');
    }

    createNorthIndianChart() {
        this.createChart('north-indian');
    }

    /** Place a Graha from the library, and the one it is linked to. */
    placePlanet(planetAbbr, houseNumber) {
        this.getActiveTemplate()?.placePlanet(planetAbbr, houseNumber);
    }

    addPlanetToHouse(planetAbbr, houseNumber, label = null, id = null) {
        this.getActiveTemplate()?.addPlanetToHouse(planetAbbr, houseNumber, label, id);
    }

    setLagnaHouse(houseNumber, options = {}) {
        this.getActiveTemplate()?.setLagnaHouse(houseNumber, options);
    }

    clearChart() {
        this.templates.forEach((template) => template.clearChart());
        this.currentChartType = null;
    }

    getZoomStep() {
        return CitranaZoom.resolveZoomStep(window.app?.options?.zoomStep);
    }

    applyZoomAtAnchor(oldScale, newScale, anchor) {
        if (!this.stage || newScale === oldScale) {
            return;
        }

        const mousePointTo = {
            x: (anchor.x - this.stage.x()) / oldScale,
            y: (anchor.y - this.stage.y()) / oldScale
        };

        this.stage.scale({
            x: newScale,
            y: newScale
        });

        this.stage.position({
            x: anchor.x - mousePointTo.x * newScale,
            y: anchor.y - mousePointTo.y * newScale
        });
        this.stage.batchDraw();
    }

    zoomIn() {
        if (!this.stage) return;

        const oldScale = this.stage.scaleX();
        const newScale = CitranaZoom.computeNextScale(oldScale, 'in', this.getZoomStep());
        const stageCenter = {
            x: this.stage.width() / 2,
            y: this.stage.height() / 2
        };

        this.applyZoomAtAnchor(oldScale, newScale, stageCenter);
    }

    zoomOut() {
        if (!this.stage) return;

        const oldScale = this.stage.scaleX();
        const newScale = CitranaZoom.computeNextScale(oldScale, 'out', this.getZoomStep());
        const stageCenter = {
            x: this.stage.width() / 2,
            y: this.stage.height() / 2
        };

        this.applyZoomAtAnchor(oldScale, newScale, stageCenter);
    }

    zoomToFit() {
        const template = this.getActiveTemplate();
        if (template?.getChartGroup()) {
            template.zoomToFit();
        } else if (this.stage) {
            this.stage.scale({ x: 1, y: 1 });
            this.stage.position({ x: 0, y: 0 });
            this.stage.batchDraw();
        }
        this.updateZoomLevel();
    }

    updateZoomLevel() {
        window.app?.updateZoomLevel();
    }

    getChartData() {
        return this.getActiveTemplate()?.getChartData() ?? { chartType: null, lagnaHouse: 1, planetsByHouse: {} };
    }

    loadChartData(data) {
        if (!data) {
            return;
        }
        this.clearChart();
        if (data.chartType) {
            this.currentChartType = data.chartType;
            this.getActiveTemplate()?.loadChartData(data);
        }
    }

    clearAllPlanets() {
        this.getActiveTemplate()?.clearAllPlanets();
    }

    hasActiveChart() {
        return Boolean(this.getActiveTemplate()?.getChartGroup());
    }

    /**
     * Stage-pixel crop rectangle for chart-only PNG export (after zoomToFit).
     * @returns {{ x: number, y: number, width: number, height: number } | null}
     */
    getExportCropRect() {
        const parts = this.getActiveTemplate()?.getVisibleParts() ?? [];
        return parts.length > 0 ? this.unionClientRects(parts.map((part) => part.getClientRect())) : null;
    }

    unionClientRects(rects) {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;

        for (const rect of rects) {
            if (!rect || rect.width <= 0 || rect.height <= 0) {
                continue;
            }
            minX = Math.min(minX, rect.x);
            minY = Math.min(minY, rect.y);
            maxX = Math.max(maxX, rect.x + rect.width);
            maxY = Math.max(maxY, rect.y + rect.height);
        }

        if (!isFinite(minX) || !this.stage) {
            return null;
        }

        const stageWidth = this.stage.width();
        const stageHeight = this.stage.height();
        const x = Math.max(0, minX);
        const y = Math.max(0, minY);
        const width = Math.min(stageWidth, maxX) - x;
        const height = Math.min(stageHeight, maxY) - y;

        if (width <= 0 || height <= 0) {
            return null;
        }

        return { x, y, width, height };
    }
}