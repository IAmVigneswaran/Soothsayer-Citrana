/**
 * citrana-chart-templates-north.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * The North Indian chart — Bhavas stay in place, and the Rashis move
 */
class NorthIndianChartTemplate extends ChartTemplate {
    static NUMBER_BOX_SIZE = 17;

    /** Corners of each Bhava, and the centre of its number box. */
    static HOUSES = {
        1: { points: [239.28571, 1.19048, 120.23809, 120.23809, 239.28571, 239.28571, 358.33333, 120.23809], number: [238.8155, 217.75027] },
        2: { points: [1.19048, 1.19048, 239.28571, 1.19048, 120.23809, 120.23809], number: [119.8155, 95.72997] },
        3: { points: [1.19048, 1.19048, 1.19048, 239.28571, 120.23809, 120.23809], number: [98.53612, 119.8155] },
        4: { points: [120.23809, 120.23809, 1.19048, 239.28571, 120.23809, 358.33333, 239.28571, 239.28571], number: [216.55092, 238.8155] },
        5: { points: [1.19048, 239.28571, 120.23809, 358.33333, 1.19048, 477.38095], number: [98.53612, 357.8655] },
        6: { points: [239.28571, 477.38095, 120.23809, 358.33333, 1.19048, 477.38095], number: [119.7655, 381.90103] },
        7: { points: [239.28571, 477.38095, 120.23809, 358.33333, 239.28571, 239.28571, 358.33333, 358.33333], number: [238.8155, 262.56586] },
        8: { points: [239.28571, 477.38095, 358.33333, 358.33333, 477.38095, 477.38095], number: [357.8655, 379.49796] },
        9: { points: [358.33333, 358.33333, 477.38095, 477.38095, 477.38095, 239.28571], number: [379.09488, 357.8155] },
        10: { points: [358.33333, 358.33333, 477.38095, 239.28571, 358.33333, 120.23809, 239.28571, 239.28571], number: [260.67113, 238.8155] },
        11: { points: [477.38095, 239.28571, 358.33333, 120.23809, 477.38095, 1.19048], number: [379.09488, 119.7655] },
        12: { points: [358.33333, 120.23809, 477.38095, 1.19048, 239.28571, 1.19048], number: [357.8155, 98.13304] }
    };

    constructor(stage, layer) {
        super(stage, layer, {
            type: 'north-indian',
            name: 'North Indian',
            hideOption: 'northHideIndicators',
            font: { largest: 20, smallest: 10 },
            fit: { mobileScale: 0.82, mobileMargin: 20, desktopMargin: -50 }
        });
        this.numberGroup = null;
    }

    static isPointInPolygon(points, px, py) {
        let inside = false;
        for (let i = 0, j = points.length / 2 - 1; i < points.length / 2; j = i++) {
            const xi = points[2 * i],
                yi = points[2 * i + 1];
            const xj = points[2 * j],
                yj = points[2 * j + 1];
            const intersect = ((yi > py) !== (yj > py)) &&
                (px < (xj - xi) * (py - yi) / (yj - yi + 0.00001) + xi);
            if (intersect) inside = !inside;
        }
        return inside;
    }

    containsPoint({ points }, px, py) {
        return NorthIndianChartTemplate.isPointInPolygon(points, px, py);
    }

    getCentre({ x, y }) {
        return { x, y };
    }

    /** Grahas above their Bhavas, number boxes above the chart, and drawings above everything. */
    restoreLayerOrder() {
        if (!this.chartGroup || !this.numberGroup) {
            return;
        }
        this.chartGroup.getChildren((node) => node.name()?.startsWith('planet-')).forEach((node) => node.moveToTop());
        this.chartGroup.moveToTop();
        this.numberGroup.moveToTop();
        window.app?.drawingTools?.raiseDrawingsAboveChart?.();
    }

    getVisibleParts() {
        return [...super.getVisibleParts(), this.numberGroup].filter((part) => part?.visible());
    }

    // --- Drawing ---

    createChart({ initialLagna = 1, skipZoomToFit = false } = {}) {
        this.clearChart();
        this.lagnaHouse = initialLagna;
        this.chartGroup = new Konva.Group({ name: 'north-indian-chart' });
        // A group of their own keeps the number boxes on top. Clicks go through to what is below.
        this.numberGroup = new Konva.Group({ name: 'rashi-number-boxes-group-north', listening: false });

        Object.entries(NorthIndianChartTemplate.HOUSES).forEach(([key, { points, number }]) => {
            const houseNumber = Number(key);
            this.createHouse(points, houseNumber);
            this.createNumberBox(number, houseNumber);
        });

        this.layer.add(this.chartGroup);
        this.layer.add(this.numberGroup);
        this.renumberHouses();
        this.applyIndicatorsPreference();
        this.restoreLayerOrder();
        this.layer.batchDraw();
        if (!skipZoomToFit) {
            this.zoomToFit();
        }
        citranaDebug('North Indian chart created');
    }

    createHouse(points, houseNumber) {
        const shape = new Konva.Line({
            points,
            stroke: '#374151',
            strokeWidth: 2,
            fill: '#ffffff', // also makes the inside clickable
            closed: true,
            lineJoin: 'round',
            lineCap: 'round',
            name: `house-${houseNumber}`,
            listening: true
        });
        const average = (offset) => {
            const values = points.filter((_, i) => i % 2 === offset);
            return values.reduce((sum, value) => sum + value, 0) / values.length;
        };
        this.houses[houseNumber] = {
            x: average(0),
            y: average(1),
            width: 100, // roughly, for a drop just outside
            height: 100,
            planets: [],
            points,
            shape
        };
        this.chartGroup.add(shape);
        this.bindHouseEvents(shape, houseNumber, 'mousedown click tap');
    }

    createNumberBox([x, y], houseNumber) {
        const size = NorthIndianChartTemplate.NUMBER_BOX_SIZE;
        const shared = { x: x - size / 2, y: y - size / 2, width: size, height: size, id: `${houseNumber}NRB`, listening: false };
        const box = new Konva.Rect({ ...shared, fill: '#000000', cornerRadius: 4, name: `RashiNumberBoxNorth${houseNumber}` });
        const text = new Konva.Text({
            ...shared,
            text: '',
            fontSize: 10,
            fontFamily: 'Arial',
            fontWeight: 'bold',
            fill: '#ffffff',
            align: 'center',
            verticalAlign: 'middle',
            name: `RashiNumberTextNorth${houseNumber}`
        });
        this.houses[houseNumber].numberText = text;
        this.numberGroup.add(box, text);
    }

    clearChart() {
        this.numberGroup?.destroy();
        this.numberGroup = null;
        super.clearChart();
    }

    // --- Lagna and Rashis ---

    getRashiNumberForHouse(houseNumber) {
        return ((houseNumber + this.lagnaHouse - 2) % 12) + 1;
    }

    getHouseNumberForRashi(rashiNumber) {
        return (rashiNumber - this.lagnaHouse + 12) % 12 + 1;
    }

    getRashiOf(houseNumber, savedRashi) {
        return { rashiNumber: savedRashi || this.getRashiNumberForHouse(houseNumber) };
    }

    setLagnaHouse(houseNumber, { skipSnapshot = false } = {}) {
        this.lagnaHouse = houseNumber;
        this.renumberHouses();
        this.clearHighlight();
        this.repositionPlanetsForNewLagna();
        this.applyIndicatorsPreference();
        if (!skipSnapshot) {
            window.app?.recordHistory?.('Set Lagna');
        }
        citranaDebug(`Lagna set to ${CitranaRashis.getName(houseNumber)}`);
    }

    renumberHouses() {
        Object.entries(this.houses).forEach(([houseNumber, house]) => {
            house.numberText.text(this.getRashiNumberForHouse(Number(houseNumber)).toString());
        });
        this.layer.batchDraw();
    }

    /** Every Graha stays in its Rashi, which is now in another Bhava. */
    repositionPlanetsForNewLagna() {
        const planets = Object.values(this.houses).flatMap((house) => house.planets).filter((planet) => planet.rashiNumber);
        Object.values(this.houses).forEach((house) => {
            house.planets = [];
        });
        planets.forEach((planet) => {
            const houseNumber = this.getHouseNumberForRashi(planet.rashiNumber);
            this.houses[houseNumber]?.planets.push(planet);
            // A selected Graha stays selected in its new Bhava
            if (this.selectedPlanet?.id === planet.id) {
                this.selectedPlanet.houseNumber = houseNumber;
            }
        });
        Object.keys(this.houses).forEach((houseNumber) => this.updatePlanetsInHouse(Number(houseNumber)));
        this.layer.batchDraw();
    }

    setIndicatorsVisible(isVisible) {
        this.numberGroup?.visible(isVisible);
        this.layer.batchDraw();
    }

    // --- Saving and restoring ---

    serializePlanet(planet) {
        return { ...super.serializePlanet(planet), rashiNumber: planet.rashiNumber };
    }

    /** The Rashi decides. The saved Bhava only counts when there is none. */
    placeSavedPlanet(planet, savedHouse) {
        const rashiNumber = planet.rashiNumber || this.getRashiNumberForHouse(savedHouse);
        return { houseNumber: this.getHouseNumberForRashi(rashiNumber), rashiNumber };
    }
}
