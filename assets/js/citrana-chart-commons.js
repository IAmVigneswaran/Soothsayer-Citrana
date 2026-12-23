/**
 * citrana-chart-commons.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Everything the South and North Indian charts have in common
 */

/**
 * Base class of both charts. A chart says what it looks like and how its Bhavas are numbered;
 * Grahas, selection, dragging, saving, and zoom are the same for both and live here.
 *
 * Each chart provides:
 * - `settings` — names, font sizes, and zoom
 * - `createChart(options)` — draws the Bhavas and fills `this.houses`
 * - `renumberHouses()`, `setLagnaHouse()`, `setIndicatorsVisible()`
 * - `containsPoint(house, x, y)` and `getCentre(house)`
 * - `restoreLayerOrder()` — after a Graha was drawn or dragged
 */
class ChartTemplate {
    /**
     * @param {Konva.Stage} stage
     * @param {Konva.Layer} layer
     * @param {object} settings
     * @param {string} settings.type - saved in session files
     * @param {string} settings.name - for messages
     * @param {string} settings.hideOption - the option that hides its indicators
     * @param {{ largest: number, smallest: number }} settings.font - sizes of Graha names
     * @param {{ mobileScale: number, mobileMargin: number, desktopMargin: number }} settings.fit
     */
    constructor(stage, layer, settings) {
        this.stage = stage;
        this.layer = layer;
        this.settings = settings;
        this.chartGroup = null;
        this.houses = {};
        this.lagnaHouse = 1;
        this.selectedHouse = null; // Bhava with the highlight
        this.selectedPlanet = null;
        this.dropTarget = null; // Bhava that receives the next Graha from the library
    }

    getLayer() {
        return this.layer;
    }

    getChartGroup() {
        return this.chartGroup;
    }

    getHouseData() {
        return this.houses;
    }

    /** Everything that belongs in a picture of the chart. */
    getVisibleParts() {
        return this.chartGroup ? [this.chartGroup] : [];
    }

    // --- Bhavas ---

    /** The Bhava at a point, or the nearest one when the point is only just outside. */
    findHouseAtChartPoint(px, py) {
        const houses = Object.entries(this.houses);
        const hit = houses.find(([, house]) => this.containsPoint(house, px, py));
        if (hit) {
            return parseInt(hit[0], 10);
        }

        let closest = null;
        let closestDistance = Infinity;
        houses.forEach(([houseNumber, house]) => {
            const centre = this.getCentre(house);
            const distance = Math.hypot(px - centre.x, py - centre.y);
            const threshold = Math.max(house.width, house.height) / 2;
            if (distance < threshold && distance < closestDistance) {
                closestDistance = distance;
                closest = parseInt(houseNumber, 10);
            }
        });
        return closest;
    }

    highlightHouse(houseNumber) {
        this.houses[this.selectedHouse]?.shape.fill('#ffffff');
        if (this.houses[houseNumber]) {
            this.houses[houseNumber].shape.fill('#f3f4f6'); // Light grey highlight
            this.selectedHouse = houseNumber;
            this.layer.batchDraw();
        }
    }

    clearHighlight() {
        if (this.houses[this.selectedHouse]) {
            this.houses[this.selectedHouse].shape.fill('#ffffff');
            this.selectedHouse = null;
            this.layer.batchDraw();
        }
    }

    /**
     * Select a Bhava when it is clicked or tapped, and open its menu on right-click.
     * @param {string} selectEvents - e.g. 'click tap'
     */
    bindHouseEvents(shape, houseNumber, selectEvents) {
        shape.on(selectEvents, () => {
            this.clearSelectedPlanet();
            this.highlightHouse(houseNumber);
            this.dropTarget = houseNumber;
            citranaDebug(`[SELECT] ${this.settings.name} Bhava selected:`, houseNumber);
        });
        shape.on('contextmenu', (e) => {
            e.evt.preventDefault();
            e.evt.stopPropagation();
            this.highlightHouse(houseNumber);
            window.app.contextMenu.showHouseMenu(e.evt.clientX, e.evt.clientY, houseNumber);
        });
    }

    /** The number people know a Bhava by, counted from the Lagna. */
    getBhavaNumberForHouse(houseNumber) {
        return houseNumber;
    }

    // --- Grahas ---

    /**
     * Put a Graha into a Bhava.
     * @param {string} planetAbbr
     * @param {number} houseNumber
     * @param {string|null} label - text to show; the abbreviation when missing
     * @param {string|null} id - a new one when missing
     * @param {object} saved - what is known of a Graha that is moved or restored
     * @param {number|null} saved.rashiNumber
     * @param {boolean} saved.retrograde
     * @param {string|null} saved.color
     * @param {boolean} saved.skipSnapshot - do not record an undo step
     */
    addPlanetToHouse(planetAbbr, houseNumber, label = null, id = null, saved = {}) {
        const house = this.houses[houseNumber];
        if (!house) {
            return;
        }

        const { rashiNumber = null, retrograde = false, color = null, skipSnapshot = false } = saved;
        const fullLabel = label || planetAbbr;
        house.planets.push({
            abbr: planetAbbr,
            // Older versions marked retrograde Grahas with a small letter in the label
            label: fullLabel.replace(/ᵣ/g, ''),
            id: id || ChartTemplate.createId(),
            ...this.getRashiOf(houseNumber, rashiNumber),
            color: color || window.app.planetSystem.getPlanetInfo(planetAbbr)?.color || '#000000',
            retrograde: retrograde || fullLabel.includes('ᵣ')
        });
        this.updatePlanetsInHouse(houseNumber);
        if (!skipSnapshot) {
            window.app?.recordHistory?.('Add Graha');
        }
        citranaDebug(`[ADD] Graha ${planetAbbr} added to Bhava ${houseNumber}`);
    }

    /**
     * A new ID (UUID version 4) for a Graha. Browsers only offer `randomUUID()` on secure pages, so
     * it is put together here when Citrana is opened over plain http, e.g. on a phone from a Mac.
     */
    static createId() {
        if (crypto.randomUUID) {
            return crypto.randomUUID();
        }
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
        bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant
        const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
        return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
    }

    /** Only the North Indian chart keeps a Rashi with each Graha, because its Bhavas change Rashi. */
    getRashiOf() {
        return {};
    }

    removePlanetFromHouseById(houseNumber, planetId, skipSnapshot = false) {
        const house = this.houses[houseNumber];
        if (!house) {
            return;
        }
        house.planets = house.planets.filter((planet) => planet.id !== planetId);
        this.updatePlanetsInHouse(houseNumber);
        this.layer.batchDraw();
        this.clearSelectedPlanet();
        if (!skipSnapshot) {
            window.app?.recordHistory?.('Remove Graha');
        }
    }

    /** Move a Graha to another Bhava, and with it the one it is linked to. */
    movePlanet(planet, from, to) {
        const partner = this.findLinkedPartner(planet);
        this.relocatePlanet(planet, from, to);
        if (partner) {
            this.relocatePlanet(partner.planet, partner.houseNumber, ChartTemplate.getOppositeHouse(to));
        }
        window.app?.recordHistory?.('Move Graha');
        citranaDebug(`[DROP] Graha ${planet.abbr} moved from Bhava ${from} to ${to}`);
    }

    /** Put a Graha into another Bhava with everything it has. It takes the Rashi of the new one. */
    relocatePlanet({ abbr, label, id, retrograde, color }, from, to) {
        if (from !== to) {
            this.removePlanetFromHouseById(from, id, true);
            this.addPlanetToHouse(abbr, to, label, id, { retrograde, color, skipSnapshot: true });
        }
    }

    // --- Rahu and Ketu ---

    /** The 7th from a Bhava. The same in both charts, as both number them along the Rashis. */
    static getOppositeHouse(houseNumber) {
        return (houseNumber + 5) % 12 + 1;
    }

    clearAllPlanets() {
        Object.entries(this.houses).forEach(([houseNumber, house]) => {
            house.planets = [];
            this.updatePlanetsInHouse(parseInt(houseNumber, 10));
        });
        this.layer.batchDraw();
        citranaDebug(`All Grahas cleared from ${this.settings.name} chart`);
    }

    // --- Indicators ---
    applyIndicatorsPreference() {
        this.setIndicatorsVisible(window.app?.options?.[this.settings.hideOption] !== true);
    }

    // --- The whole chart ---
    clearChart() {
        this.chartGroup?.destroy();
        this.chartGroup = null;
        this.houses = {};
        this.selectedHouse = null;

        if (this.stage) {
            this.stage.scale({ x: 1, y: 1 });
            this.stage.position({ x: 0, y: 0 });
            this.stage.batchDraw();
        }
    }

    /** Fit the chart to the screen, and centre it. */
    zoomToFit() {
        if (!this.stage || !this.chartGroup) {
            return;
        }

        // The size of the chart itself, whatever the zoom is now
        const onScreen = this.chartGroup.getClientRect();
        const scale = this.stage.scaleX();
        const bounds = {
            x: (onScreen.x - this.stage.x()) / scale,
            y: (onScreen.y - this.stage.y()) / scale,
            width: onScreen.width / scale,
            height: onScreen.height / scale
        };

        const { mobileScale, mobileMargin, desktopMargin } = this.settings.fit;
        const isMobile = CitranaDevice.isCompactViewport();
        const margin = isMobile ? mobileMargin : desktopMargin;
        const share = 0.7; // of the screen
        const newScale = isMobile ? mobileScale : Math.min(
            this.stage.width() * share / bounds.width,
            this.stage.height() * share / bounds.height,
            2
        );

        this.stage.scale({ x: newScale, y: newScale });
        this.stage.position({
            x: this.stage.width() / 2 - (bounds.x + bounds.width / 2) * newScale,
            y: this.stage.height() / 2 - margin / 2 - (bounds.y + bounds.height / 2) * newScale
        });
        this.stage.batchDraw();
    }
}

// The rest of what both charts share; load these before this file.
Object.assign(ChartTemplate.prototype, CitranaChartGrahas, CitranaChartLinks, CitranaChartSaving);
