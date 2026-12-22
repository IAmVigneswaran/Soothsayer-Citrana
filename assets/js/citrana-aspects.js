/**
 * citrana-aspects.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Graha aspects (Drishti) — rules, and the lines shown for the selected Graha
 */
const CitranaAspects = (() => {
    const GROUP_NAME = 'aspect-lines';

    /** Bhavas each Graha aspects, counted from its own Bhava as 1 (Parashari). */
    const RULES = {
        sun: [7],
        moon: [7],
        mercury: [7],
        venus: [7],
        mars: [4, 7, 8],
        jupiter: [5, 7, 9],
        saturn: [3, 7, 10]
    };

    /** Traditions differ on Rahu and Ketu, so the user chooses from these in Options. */
    const RAHU_KETU_CHOICES = [3, 5, 7, 9, 11];
    const RAHU_KETU_DEFAULT = [3, 11];

    /**
     * Library abbreviations in English, Tamil, and Hindi. Anything not listed here (Lagna,
     * Maandi, Custom, Karakas, Upagrahas, outer planets) has no aspect lines.
     */
    const GRAHAS = {
        'Su': 'sun', 'சூ': 'sun', 'सूर्य': 'sun',
        'Mo': 'moon', 'சந்': 'moon', 'चंद्र': 'moon',
        'Me': 'mercury', 'பு': 'mercury', 'बुद्ध': 'mercury',
        'Ve': 'venus', 'சுக்': 'venus', 'शुक्र': 'venus',
        'Ma': 'mars', 'செவ்': 'mars', 'मंगल': 'mars',
        'Ju': 'jupiter', 'குரு': 'jupiter', 'गुरु': 'jupiter',
        'Sa': 'saturn', 'சனி': 'saturn', 'शनि': 'saturn',
        'Ra': 'rahu', 'ரா': 'rahu', 'राहु': 'rahu',
        'Ke': 'ketu', 'கே': 'ketu', 'केतु': 'ketu'
    };

    const CURVE_STEPS = 60;
    const HEAD_LENGTH = 11;
    const HEAD_WIDTH = 10;

    /** Graha being dragged: { abbr, color, houseNumber } — takes priority over the selected one. */
    let dragged = null;

    /** @returns {number[]} e.g. [4, 7, 8] for Mars, or [] when the Graha has no aspect lines */
    function getAspects(abbr) {
        if (!Object.hasOwn(GRAHAS, abbr)) {
            return [];
        }
        return RULES[GRAHAS[abbr]] ?? resolveRahuKetu(window.app?.options?.rahuKetuAspects);
    }

    /**
     * Clean up a stored choice for Rahu and Ketu. An empty list is a valid choice (no lines).
     * @param {unknown} value
     * @returns {number[]}
     */
    function resolveRahuKetu(value) {
        return Array.isArray(value)
            ? RAHU_KETU_CHOICES.filter((aspect) => value.includes(aspect))
            : [...RAHU_KETU_DEFAULT];
    }

    /** Read the saved choice, e.g. '3,11'. Never saved means the default; '' means none. */
    function readRahuKetu(saved) {
        return resolveRahuKetu(saved === null ? null : saved.split(',').map(Number));
    }

    /**
     * Bhavas aspected from a position. Both charts number their Bhavas along the Rashis,
     * so one rule fits both: count forwards, with the Graha's own Bhava as 1.
     */
    function getAspectedHouses(abbr, houseNumber) {
        return getAspects(abbr).map((aspect) => (houseNumber + aspect - 2) % 12 + 1);
    }

    // --- Geometry ---

    /** Corners of a Bhava as a flat [x, y, …] list. */
    function getOutline(house) {
        if (house.points) {
            return house.points;
        }
        const { x, y, width, height } = house;
        return [x, y, x + width, y, x + width, y + height, x, y + height];
    }

    function getCentre(outline) {
        const count = outline.length / 2;
        let x = 0;
        let y = 0;
        for (let i = 0; i < outline.length; i += 2) {
            x += outline[i] / count;
            y += outline[i + 1] / count;
        }
        return { x, y };
    }

    function isInside(outline, point) {
        return NorthIndianChartTemplate.isPointInPolygon(outline, point.x, point.y);
    }

    /**
     * Points of a curved line from one Bhava to another. It starts partway to the edge of the
     * first, to stay clear of the Graha's text, and ends partway into the second.
     */
    function getCurve(from, to, middle) {
        const start = getCentre(from);
        const end = getCentre(to);
        const dx = end.x - start.x;
        const dy = end.y - start.y;

        // Bend towards the middle of the chart, so the line never leaves it
        const half = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
        const side = -dy * (middle.x - half.x) + dx * (middle.y - half.y) < 0 ? -1 : 1;
        const control = { x: half.x - dy * 0.2 * side, y: half.y + dx * 0.2 * side };
        const at = (t) => ({
            x: (1 - t) ** 2 * start.x + 2 * (1 - t) * t * control.x + t ** 2 * end.x,
            y: (1 - t) ** 2 * start.y + 2 * (1 - t) * t * control.y + t ** 2 * end.y
        });

        let leaves = 0;
        while (leaves < 0.5 && isInside(from, at(leaves))) {
            leaves += 0.01;
        }
        let enters = 1;
        while (enters > 0.5 && isInside(to, at(enters))) {
            enters -= 0.01;
        }

        const first = leaves * 0.6;
        const last = 1 - (1 - enters) * 0.6;
        return Array.from({ length: CURVE_STEPS + 1 }, (_, i) => at(first + (last - first) * i / CURVE_STEPS));
    }

    // --- Drawing ---

    function createArrow(curve, color, houseNumber) {
        const tip = curve[curve.length - 1];
        // The dotted line stops where the arrowhead begins
        const body = curve.filter((point) => Math.hypot(tip.x - point.x, tip.y - point.y) >= HEAD_LENGTH);
        const base = body[body.length - 1] ?? curve[0];
        const angle = Math.atan2(tip.y - base.y, tip.x - base.x);

        const line = new Konva.Line({
            name: `aspect-line-${houseNumber}`,
            points: body.flatMap((point) => [point.x, point.y]),
            stroke: color,
            strokeWidth: 2.5,
            dash: [0.1, 6],
            lineCap: 'round',
            lineJoin: 'round',
            listening: false
        });
        const head = new Konva.Line({
            name: `aspect-head-${houseNumber}`,
            x: tip.x,
            y: tip.y,
            rotation: angle * 180 / Math.PI,
            points: [0, 0, -HEAD_LENGTH, -HEAD_WIDTH / 2, -HEAD_LENGTH, HEAD_WIDTH / 2],
            closed: true,
            fill: color,
            listening: false
        });
        return [line, head];
    }

    function createTint(outline, color, houseNumber) {
        return new Konva.Line({
            name: `aspect-tint-${houseNumber}`,
            points: outline,
            closed: true,
            fill: color,
            opacity: 0.12,
            listening: false
        });
    }

    /** The Graha to show: the one being dragged, else the selected one. */
    function getCurrentGraha(template) {
        if (dragged) {
            return dragged;
        }
        const selected = template.selectedPlanet;
        const graha = selected && template.getHouseData()[selected.houseNumber]?.planets
            ?.find((planet) => planet.id === selected.id);
        return graha ? { abbr: graha.abbr, color: graha.color, houseNumber: Number(selected.houseNumber) } : null;
    }

    /**
     * Redraw the lines from the chart as it is now. Nothing is stored, so they cannot go out of
     * date: call this after anything that changes the selection, a Graha, or the chart.
     */
    function sync() {
        const app = window.app;
        const template = app?.contextMenu?.getActiveChartTemplate?.();
        const chartGroup = template?.getChartGroup?.();
        if (!chartGroup) {
            return;
        }

        const previous = chartGroup.findOne(`.${GROUP_NAME}`);
        const graha = app.options.showAspectLines ? getCurrentGraha(template) : null;
        const targets = graha ? getAspectedHouses(graha.abbr, graha.houseNumber) : [];
        if (!previous && targets.length === 0) {
            return;
        }

        previous?.destroy();
        if (targets.length > 0) {
            const houses = template.getHouseData();
            const middle = getCentre(Object.values(houses).flatMap((house) => getOutline(house)));
            const from = getOutline(houses[graha.houseNumber]);
            const group = new Konva.Group({ name: GROUP_NAME, listening: false });

            targets.forEach((houseNumber) => {
                group.add(createTint(getOutline(houses[houseNumber]), graha.color, houseNumber));
            });
            targets.forEach((houseNumber) => {
                group.add(...createArrow(getCurve(from, getOutline(houses[houseNumber]), middle), graha.color, houseNumber));
            });
            placeUnderText(chartGroup, group);
        }
        template.getLayer().batchDraw();
    }

    /** Above the Bhavas, but below every Graha, its outline, and the South Indian centre label. */
    function placeUnderText(chartGroup, group) {
        const above = chartGroup.getChildren((node) => {
            const name = node.name() || '';
            return name.startsWith('planet-') || name === CitranaSelection.PILL_NAME || name === 'center-label-text';
        });
        chartGroup.add(group);
        above.forEach((node) => node.moveToTop());
    }

    // --- Dragging ---

    /** Show the aspects a dragged Graha would have from the Bhava it is over. */
    function previewDrag(planet, houseNumber) {
        if (!window.app?.options?.showAspectLines) {
            return;
        }
        if (dragged?.houseNumber === houseNumber && dragged.id === planet.id) {
            return;
        }
        dragged = { id: planet.id, abbr: planet.abbr, color: planet.color, houseNumber };
        sync();
    }

    /** After a drop: keep the Graha selected, so its lines stay up in the new Bhava. */
    function finishDrag(template, planet, houseNumber) {
        if (!dragged) {
            return;
        }
        dragged = null;
        const planetText = window.app?.contextMenu?.findPlanetTextNode?.(houseNumber, planet.id);
        if (planetText) {
            template.selectPlanet(planetText, houseNumber, planet.abbr, planet.id);
        }
        sync();
    }

    return {
        GRAHAS,
        RULES,
        getAspects,
        getAspectedHouses,
        resolveRahuKetu,
        readRahuKetu,
        previewDrag,
        finishDrag,
        sync
    };
})();
