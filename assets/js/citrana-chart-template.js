/**
 * citrana-chart-template.js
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

    getStage() {
        return this.stage;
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

    /** Draw all Grahas of a Bhava again, below each other around its centre. */
    updatePlanetsInHouse(houseNumber) {
        const house = this.houses[houseNumber];
        if (!house) {
            return;
        }
        this.chartGroup.getChildren((node) => node._planetHouseNumber === houseNumber).forEach((node) => node.destroy());

        const gap = 4;
        const count = house.planets.length;
        const { largest, smallest } = this.settings.font;
        const fontSize = Math.max(smallest, largest - (count - 1) * 4);
        const totalHeight = count * fontSize + (count - 1) * gap;
        const centre = this.getCentre(house);
        house.planets.forEach((planet, i) => {
            const place = { x: centre.x, y: centre.y - totalHeight / 2 + i * (fontSize + gap) };
            this.drawPlanet(planet, houseNumber, place, fontSize);
        });

        this.restorePlanetSelectionInHouse(houseNumber);
        this.restoreLayerOrder();
        this.layer.batchDraw();
    }

    /**
     * Draw one Graha: its name, and a larger invisible area that is easier to click.
     * @param {{ x: number, y: number }} place - where the middle of the name belongs
     */
    drawPlanet(planet, houseNumber, place, fontSize) {
        const hitRect = new Konva.Rect({
            x: place.x - fontSize,
            y: place.y - fontSize / 2,
            width: fontSize * 2,
            height: fontSize,
            fill: 'rgba(0,0,0,0)',
            name: `planet-hit-${planet.id}`,
            listening: true
        });
        hitRect._planetHouseNumber = houseNumber;

        const planetText = new Konva.Text({
            x: place.x,
            y: place.y,
            text: planet.label,
            fontSize,
            fontFamily: 'Arial Black, Arial, sans-serif',
            fontWeight: CitranaDevice.isMobileUA() ? 700 : 'bold',
            fill: planet.color || window.app.planetSystem.getPlanetInfo(planet.abbr)?.color || '#000',
            textDecoration: planet.retrograde ? 'underline' : '',
            name: `planet-${planet.abbr}-${houseNumber}-${planet.id}`,
            draggable: true,
            align: 'left',
            verticalAlign: 'top',
            offsetX: 0,
            offsetY: 0
        });
        planetText._planetHouseNumber = houseNumber;
        planetText._planetId = planet.id;
        planetText._textCentre = { ...place };

        // The size of the text is only certain a moment later
        const centreText = () => {
            planetText.x(place.x - planetText.width() / 2);
            planetText.y(place.y - planetText.height() / 2);
            if (this.selectedPlanet?.planetText === planetText) {
                CitranaSelection?.sync?.(planetText);
            }
            this.layer.batchDraw();
        };
        setTimeout(centreText, 10);

        this.bindPlanetEditing(planetText, planet, houseNumber, centreText);
        this.bindPlanetSelection(planetText, hitRect, planet, houseNumber);
        this.bindPlanetDragging(planetText, hitRect, planet, houseNumber);

        this.chartGroup.add(hitRect);
        this.chartGroup.add(planetText);
    }

    bindPlanetEditing(planetText, planet, houseNumber, centreText) {
        window.app?.drawingTools?.makePlanetTextEditable(planetText, (label, color, retrograde) => {
            const stored = this.houses[houseNumber]?.planets.find(({ id }) => id === planet.id);
            if (!stored) {
                return;
            }
            Object.assign(stored, { label, color, retrograde: !!retrograde });
            planetText.text(label);
            planetText.fill(color);
            planetText.textDecoration(retrograde ? 'underline' : '');
            setTimeout(centreText, 10);
            this.layer.batchDraw();
        });
    }

    bindPlanetSelection(planetText, hitRect, planet, houseNumber) {
        const select = () => this.selectPlanet(planetText, houseNumber, planet.abbr, planet.id);
        [hitRect, planetText].forEach((node) => {
            node.on('click tap', (e) => {
                e.cancelBubble = true;
                if (e.evt?.shiftKey && CitranaAspects.toggleWithSelection(this, planet)) {
                    return;
                }
                select();
            });
            node.on('contextmenu', (e) => {
                e.evt.preventDefault();
                e.evt.stopPropagation();
                select();
                window.app.contextMenu.showPlanetMenu(e.evt.clientX, e.evt.clientY, houseNumber, planet.abbr, planet.id);
            });
        });
    }

    /** Drag a Graha to another Bhava. Dropped anywhere else, it goes back to where it was. */
    bindPlanetDragging(planetText, hitRect, planet, houseNumber) {
        const findTarget = (event) => window.app?.chartTemplates?.resolveDropHouse({
            event,
            chartLocalX: planetText.x(),
            chartLocalY: planetText.y()
        }) ?? null;
        const isSelected = () => this.selectedPlanet?.planetText === planetText;

        let partner = null;
        const preview = (target) => {
            CitranaAspects.previewDrag(planet, target, this.previewPartner(partner, target === houseNumber ? null : target));
        };

        planetText.on('dragstart', () => {
            partner = this.findLinkedPartner(planet);
            preview(houseNumber);
            planetText.opacity(0.5);
            if (isSelected()) {
                CitranaSelection?.sync?.(planetText);
            }
            planetText.moveToTop();
            hitRect.moveToTop();
            this.layer.batchDraw();
        });

        planetText.on('dragmove', (e) => {
            preview(findTarget(e) ?? houseNumber);
            if (isSelected()) {
                CitranaSelection?.sync?.(planetText);
                hitRect.moveToTop();
                planetText.moveToTop();
                this.layer.batchDraw();
            }
        });

        planetText.on('dragend', (e) => {
            planetText.opacity(1);
            const target = findTarget(e);
            this.restoreLayerOrder();
            if (target && target !== houseNumber) {
                this.movePlanet(planet, houseNumber, target);
            } else {
                this.updatePlanetsInHouse(houseNumber);
                if (partner) {
                    this.updatePlanetsInHouse(partner.houseNumber);
                }
            }
            CitranaAspects.finishDrag(this, planet, target ?? houseNumber);
            this.layer.batchDraw();
        });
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

    /** All Grahas with an abbreviation, and the Bhava of each. */
    findPlanets(abbr) {
        return Object.entries(this.houses).flatMap(([houseNumber, house]) => (
            house.planets.filter((planet) => planet.abbr === abbr).map((planet) => ({ planet, houseNumber: Number(houseNumber) }))
        ));
    }

    /** What a Graha is linked to while the option is on: Ketu for Rahu, and the other way round. */
    getPartnerAbbr(abbr) {
        const isLinked = window.app?.options?.linkRahuKetu === true && Object.hasOwn(CitranaGrahaData.PARTNERS, abbr);
        return isLinked ? CitranaGrahaData.PARTNERS[abbr] : null;
    }

    /**
     * The Graha that moves together with another. With more than one of either on the chart, nobody
     * can tell which ones belong together, so then none do.
     * @returns {{ planet: object, houseNumber: number }|null}
     */
    findLinkedPartner({ abbr }) {
        const partnerAbbr = this.getPartnerAbbr(abbr);
        const partners = partnerAbbr ? this.findPlanets(partnerAbbr) : [];
        return partners.length === 1 && this.findPlanets(abbr).length === 1 ? partners[0] : null;
    }

    /**
     * Place a Graha from the library. Linked ones come as a pair, opposite each other: the last one
     * placed decides, and one that is already on the chart moves instead of being added again.
     */
    placePlanet(abbr, houseNumber) {
        const partnerAbbr = this.getPartnerAbbr(abbr);
        if (!this.houses[houseNumber] || !partnerAbbr || this.findPlanets(abbr).length > 1 || this.findPlanets(partnerAbbr).length > 1) {
            this.addPlanetToHouse(abbr, houseNumber);
            return;
        }

        [[abbr, houseNumber], [partnerAbbr, ChartTemplate.getOppositeHouse(houseNumber)]].forEach(([name, target]) => {
            const [present] = this.findPlanets(name);
            if (present) {
                this.relocatePlanet(present.planet, present.houseNumber, target);
            } else {
                this.addPlanetToHouse(name, target, null, null, { skipSnapshot: true });
            }
        });
        window.app?.recordHistory?.('Add Graha');
    }

    /**
     * While a Graha is dragged, show its partner where it would go, below any names there.
     * @param {{ planet: object, houseNumber: number }|null} partner
     * @param {number|null} target - Bhava the dragged one is over; null when it is not a new one
     * @returns {object|null} the partner, with the `houseNumber` and `centre` where it is shown
     */
    previewPartner(partner, target) {
        const text = partner && this.chartGroup.findOne((node) => node._planetId === partner.planet.id);
        if (!text) {
            return null;
        }

        const houseNumber = target ? ChartTemplate.getOppositeHouse(target) : partner.houseNumber;
        const isAway = houseNumber !== partner.houseNumber;
        const house = this.houses[houseNumber];
        // The dragged one no longer takes up room there
        const others = house.planets.filter(({ abbr }) => abbr !== CitranaGrahaData.PARTNERS[partner.planet.abbr]).length;
        const below = others === 0 ? 0 : (others + 1) * (text.height() + 4) / 2;
        const middle = this.getCentre(house);
        const centre = isAway ? { x: middle.x, y: middle.y + below } : text._textCentre;
        text.position({ x: centre.x - text.width() / 2, y: centre.y - text.height() / 2 });
        text.opacity(isAway ? 0.5 : 1);
        text.moveToTop();
        CitranaSelection.sync(text);
        this.layer.batchDraw();
        return { ...partner.planet, houseNumber, centre };
    }

    clearAllPlanets() {
        Object.entries(this.houses).forEach(([houseNumber, house]) => {
            house.planets = [];
            this.updatePlanetsInHouse(parseInt(houseNumber, 10));
        });
        this.layer.batchDraw();
        citranaDebug(`All Grahas cleared from ${this.settings.name} chart`);
    }

    // --- Selection ---

    /** After a Bhava was drawn again, its selected Graha is a new text. */
    restorePlanetSelectionInHouse(houseNumber) {
        const selectedId = this.selectedPlanet?.id;
        if (!selectedId || this.selectedPlanet.houseNumber !== houseNumber) {
            return;
        }

        const planet = this.houses[houseNumber]?.planets?.find(({ id }) => id === selectedId);
        const planetText = this.chartGroup.findOne((node) => node.name()?.startsWith('planet-') && node._planetId === selectedId);
        if (!planet || !planetText) {
            this.clearSelectedPlanet();
            return;
        }

        // Also removes the outline of the text node that was just redrawn
        this.clearSelectedPlanet({ notify: false });
        this.selectPlanet(planetText, houseNumber, planet.abbr, selectedId);
    }

    selectPlanet(planetText, houseNumber, abbr, id) {
        window.app?.chartTemplates?.templates.filter((template) => template !== this).forEach((template) => {
            template.clearSelectedPlanet();
        });
        window.app?.drawingTools?.clearSelection?.();
        window.app?.drawingTools?.editUI?.hide?.();
        this.clearSelectedPlanet({ notify: false });

        const parent = planetText.getParent();
        if (parent) {
            CitranaSelection.attach(planetText, parent);
            parent.findOne((node) => node.name() === `planet-hit-${id}`)?.moveToTop();
            planetText.moveToTop();
        }

        this.selectedPlanet = { planetText, houseNumber, abbr, id };
        this.layer.batchDraw();
        window.app?.notifyCanvasSelectionChanged?.();
    }

    clearSelectedPlanet({ notify = true } = {}) {
        if (this.selectedPlanet?.planetText) {
            CitranaSelection?.detach?.(this.selectedPlanet.planetText);
        }
        this.selectedPlanet = null;
        this.layer.batchDraw();
        if (notify) {
            window.app?.notifyCanvasSelectionChanged?.();
        }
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

    // --- Saving and restoring ---

    getChartData() {
        return {
            chartType: this.settings.type,
            lagnaHouse: this.lagnaHouse,
            planetsByHouse: this.extractSerializablePlanets()
        };
    }

    extractSerializablePlanets(houses = this.houses) {
        const planetsByHouse = {};
        Object.entries(houses).forEach(([houseNumber, house]) => {
            const planets = Array.isArray(house?.planets) ? house.planets : [];
            const saved = planets.filter((planet) => typeof planet?.abbr === 'string').map((planet) => this.serializePlanet(planet));
            if (saved.length > 0) {
                planetsByHouse[houseNumber] = saved;
            }
        });
        return planetsByHouse;
    }

    serializePlanet(planet) {
        return {
            abbr: planet.abbr,
            label: planet.label || planet.abbr,
            id: planet.id,
            color: planet.color,
            retrograde: !!planet.retrograde
        };
    }

    loadChartData(data) {
        if (data?.chartType !== this.settings.type) {
            return;
        }

        try {
            const lagnaHouse = data.lagnaHouse || 1;
            // Sessions of the first version kept everything about each Bhava
            const planetsByHouse = data.planetsByHouse || this.extractSerializablePlanets(data.houseData || {});

            this.createChart({ initialLagna: lagnaHouse, skipZoomToFit: true });
            this.restoreSavedPlanets(planetsByHouse);
            this.setLagnaHouse(lagnaHouse, { skipSnapshot: true });
            this.restoreExtras(data);
        } catch (error) {
            console.error(`Error loading ${this.settings.name} chart data:`, error);
        }
    }

    /** Anything else a chart keeps in its data. */
    restoreExtras() {}

    restoreSavedPlanets(planetsByHouse) {
        Object.entries(planetsByHouse).forEach(([key, planets]) => {
            planets.forEach((planet) => {
                const { houseNumber, rashiNumber } = this.placeSavedPlanet(planet, parseInt(key, 10));
                this.addPlanetToHouse(planet.abbr, houseNumber, planet.label, planet.id, {
                    rashiNumber,
                    retrograde: !!planet.retrograde,
                    color: planet.color,
                    skipSnapshot: true
                });
            });
        });
    }

    /** Which Bhava a saved Graha belongs to. */
    placeSavedPlanet(planet, savedHouse) {
        return { houseNumber: savedHouse, rashiNumber: null };
    }
}
