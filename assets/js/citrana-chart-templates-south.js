/**
 * citrana-chart-templates-south.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * The South Indian chart — Rashis stay in place, and the Lagna moves
 */
class SouthIndianChartTemplate extends ChartTemplate {
    static CHART_SIZE = 600;
    static HOUSE_SIZE = 150;
    static NUMBER_BOX_SIZE = 20;

    /** Column and row of each Bhava. The four squares in the middle hold the label. */
    static GRID = {
        12: [0, 0], 1: [1, 0], 2: [2, 0], 3: [3, 0],
        11: [0, 1], 4: [3, 1],
        10: [0, 2], 5: [3, 2],
        9: [0, 3], 8: [1, 3], 7: [2, 3], 6: [3, 3]
    };

    /** The order in which they are drawn, from the top left. */
    static DRAWING_ORDER = [12, 1, 2, 3, 11, 4, 10, 5, 9, 8, 7, 6];

    constructor(stage, layer) {
        super(stage, layer, {
            type: 'south-indian',
            name: 'South Indian',
            hideOption: 'southHideIndicators',
            font: { largest: 24, smallest: 14 },
            fit: { mobileScale: 0.65, mobileMargin: 20, desktopMargin: 20 }
        });
    }

    containsPoint({ x, y, width, height }, px, py) {
        return px >= x && px <= x + width && py >= y && py <= y + height;
    }

    getCentre({ x, y, width, height }) {
        return { x: x + width / 2, y: y + height / 2 };
    }

    restoreLayerOrder() {
        window.app?.drawingTools?.raiseDrawingsAboveChart?.();
    }

    // --- Drawing ---

    /**
     * @param {object} [options]
     * @param {{ x: number, y: number }} [options.origin] - top left corner of a saved chart. Annotations
     *   are saved by their place on the canvas, so the chart must return to where it was drawn. A new
     *   one goes in the middle of the window.
     */
    createChart({ initialLagna = 1, skipZoomToFit = false, origin = null } = {}) {
        this.clearChart();
        this.lagnaHouse = initialLagna;
        this.chartGroup = new Konva.Group({ name: 'south-indian-chart' });

        const { CHART_SIZE, HOUSE_SIZE, GRID, DRAWING_ORDER } = SouthIndianChartTemplate;
        this.origin = origin ?? {
            x: (this.stage.width() - CHART_SIZE) / 2,
            y: (this.stage.height() - CHART_SIZE) / 2
        };
        const { x: startX, y: startY } = this.origin;
        DRAWING_ORDER.forEach((houseNumber) => {
            const [column, row] = GRID[houseNumber];
            this.createHouse(startX + column * HOUSE_SIZE, startY + row * HOUSE_SIZE, houseNumber);
        });
        this.createCentre(startX + HOUSE_SIZE, startY + HOUSE_SIZE);

        this.layer.add(this.chartGroup);
        this.renumberHouses();
        this.applyIndicatorsPreference();
        this.layer.batchDraw();
        if (!skipZoomToFit) {
            this.zoomToFit();
        }
        citranaDebug('South Indian chart created');
    }

    createHouse(x, y, houseNumber) {
        const size = SouthIndianChartTemplate.HOUSE_SIZE;
        const boxSize = SouthIndianChartTemplate.NUMBER_BOX_SIZE;
        const shape = new Konva.Rect({
            x,
            y,
            width: size,
            height: size,
            stroke: '#374151',
            strokeWidth: 2,
            fill: '#ffffff',
            name: `house-${houseNumber}`
        });
        // Rashi number in the top right corner, Bhava number in the bottom left
        const rashiNumber = this.createNumberBox(x + size - boxSize - 5, y + 5, {
            fill: '#000000',
            textFill: '#ffffff',
            text: CitranaRashis.getNumberForHouseIndex(houseNumber - 1),
            name: 'rashiNumberSouth',
            houseNumber
        });
        const bhavaNumber = this.createNumberBox(x + 5, y + size - boxSize - 5, {
            fill: '#ffc600',
            textFill: '#000000',
            text: houseNumber.toString(), // the real one comes from renumberHouses()
            name: 'bhavaNumberSouth',
            houseNumber
        });

        this.houses[houseNumber] = { x, y, width: size, height: size, planets: [], shape, rashiNumber, bhavaNumber, lagnaLine: null };
        this.chartGroup.add(shape, rashiNumber.box, rashiNumber.text, bhavaNumber.box, bhavaNumber.text);
        if (houseNumber === this.lagnaHouse) {
            this.drawLagnaLine(houseNumber);
        }
        this.bindHouseEvents(shape, houseNumber, 'click tap');
    }

    createNumberBox(x, y, { fill, textFill, text, name, houseNumber }) {
        const size = SouthIndianChartTemplate.NUMBER_BOX_SIZE;
        const place = { x, y, width: size, height: size };
        return {
            box: new Konva.Rect({ ...place, fill, cornerRadius: 4, name: `${name}Box-${houseNumber}` }),
            text: new Konva.Text({
                ...place,
                text,
                fontSize: 10,
                fontFamily: 'Arial',
                fontWeight: 'bold',
                fill: textFill,
                align: 'center',
                verticalAlign: 'middle',
                name: `${name}Text-${houseNumber}`
            })
        };
    }

    /** The diagonal line across the top left corner of the Lagna. */
    drawLagnaLine(houseNumber) {
        const house = this.houses[houseNumber];
        const { x, y, width, height } = house;
        house.lagnaLine = new Konva.Line({
            points: [x, y, x, y + height * 0.18, x + width * 0.18, y],
            stroke: '#374151', // same as the grid
            strokeWidth: 2,
            name: `lagna-line-${houseNumber}`
        });
        this.chartGroup.add(house.lagnaLine);
    }

    // --- Centre label ---

    createCentre(x, y) {
        const size = SouthIndianChartTemplate.HOUSE_SIZE;
        this.chartGroup.add(new Konva.Rect({
            x,
            y,
            width: size * 2,
            height: size * 2,
            fill: '#ffffff',
            stroke: '#374151',
            strokeWidth: 2,
            listening: false
        }));

        const label = new Konva.Text({
            x,
            y: y + size / 2,
            width: size * 2,
            height: size,
            text: 'Rashi Chart 1\nD1',
            fontSize: 18,
            fontFamily: 'Arial Black, Arial, sans-serif',
            fontWeight: 'bold',
            fill: '#000000',
            align: 'center',
            verticalAlign: 'middle',
            draggable: false,
            name: 'center-label-text',
            listening: true
        });
        label.on('dblclick dbltap', () => this.editLabel(label));
        this.chartGroup.add(label);
    }

    getLabel() {
        return this.chartGroup?.findOne((node) => node.name() === 'center-label-text') ?? null;
    }

    /** Edit the centre label in place: up to four lines, saved with Enter or by clicking away. */
    editLabel(label) {
        const MAX_LINES = 4;
        const initialText = label.text();
        const { textarea, fit } = CitranaInlineEditor.open(label, initialText);
        textarea.maxLength = 200;
        label.visible(false);
        this.layer.batchDraw();
        textarea.focus();
        textarea.select();

        let isFinished = false;
        const finish = () => {
            // Removing the textarea fires blur, which would run this again
            if (isFinished) {
                return;
            }
            isFinished = true;
            const text = textarea.value;
            label.text(text);
            label.visible(true);
            textarea.remove();
            this.layer.batchDraw();
            if (text !== initialText) {
                window.app?.recordHistory?.('Edit centre label');
            }
        };

        textarea.addEventListener('input', () => {
            const lines = textarea.value.split('\n');
            if (lines.length > MAX_LINES) {
                textarea.value = lines.slice(0, MAX_LINES).join('\n');
            }
            label.text(textarea.value);
            fit();
        });
        textarea.addEventListener('blur', finish);
        textarea.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                finish();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                textarea.value = initialText;
                finish();
            }
        });
    }

    // --- Lagna and numbers ---

    setLagnaHouse(houseNumber, { skipSnapshot = false } = {}) {
        const previous = this.houses[this.lagnaHouse];
        previous?.lagnaLine?.destroy();
        if (previous) {
            previous.lagnaLine = null;
        }

        this.lagnaHouse = houseNumber;
        this.renumberHouses();
        this.clearHighlight();
        if (this.houses[houseNumber]) {
            this.drawLagnaLine(houseNumber);
            this.layer.batchDraw();
        }
        this.applyIndicatorsPreference();
        if (!skipSnapshot) {
            window.app?.recordHistory?.('Set Lagna');
        }
        citranaDebug(`Lagna set to Bhava ${houseNumber}`);
    }

    /** Bhava number counted from the Lagna, which is 1. */
    getBhavaNumberForHouse(houseNumber) {
        return (houseNumber - this.lagnaHouse + 12) % 12 + 1;
    }

    renumberHouses() {
        Object.entries(this.houses).forEach(([houseNumber, house]) => {
            house.bhavaNumber.text.text(this.getBhavaNumberForHouse(Number(houseNumber)).toString());
        });
        this.layer.batchDraw();
    }

    setIndicatorsVisible(isVisible) {
        Object.values(this.houses).forEach(({ rashiNumber, bhavaNumber, lagnaLine }) => {
            [rashiNumber.box, rashiNumber.text, bhavaNumber.box, bhavaNumber.text, lagnaLine].forEach((node) => {
                node?.visible(isVisible);
            });
        });
        this.layer.batchDraw();
    }

    // --- Saving and restoring ---

    getChartData() {
        return { ...super.getChartData(), centerLabel: this.getLabel()?.text() ?? null, origin: { ...this.origin } };
    }

    restoreExtras(data) {
        if (typeof data.centerLabel === 'string') {
            this.getLabel()?.text(data.centerLabel);
            this.layer.batchDraw();
        }
    }
}
