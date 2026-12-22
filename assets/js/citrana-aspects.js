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

    /** The Moon's aspects while a Sun is in the 7th from it. */
    const FULL_MOON = [6, 7, 8];

    /**
     * Traditions differ on these Grahas, so the user chooses their aspects in Options.
     * Each entry is one row there, named after its key in app.options.
     */
    const CHOICES = {
        rahuKetuAspects: {
            grahas: ['rahu', 'ketu'],
            aspects: [3, 5, 7, 9, 11, 12],
            initial: [3, 11],
            storageKey: 'citrana_rahu_ketu_aspects'
        },
        maandiAspects: {
            grahas: ['maandi'],
            aspects: [2, 7, 12],
            initial: [],
            storageKey: 'citrana_maandi_aspects'
        }
    };

    /**
     * Library abbreviations in English, Tamil, and Hindi. Anything not listed here (Lagna,
     * Custom, Karakas, Upagrahas, outer planets) has no aspect lines.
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
        'Ke': 'ketu', 'கே': 'ketu', 'केतु': 'ketu',
        'Md': 'maandi', 'மா': 'maandi', 'मांदी': 'maandi'
    };

    const CURVE_STEPS = 60;
    const HEAD_LENGTH = 11;
    const HEAD_WIDTH = 10;

    /** Arrows into the same spot are spread this far apart. */
    const LANE_WIDTH = 18;
    /** Space between a Graha's text and its lines. */
    const TEXT_GAP = 7;
    const TINT_OPACITY = 0.16;
    /** White hairline between bands, so that two Grahas of the same colour still count as two. */
    const BAND_GAP = 2;
    /** Lines passing this close to the middle of the chart go around it. */
    const MIDDLE_ZONE = 45;

    /** Graha being dragged: { id, abbr, color, houseNumber } — takes priority over the selected one. */
    let dragged = null;

    /** IDs of Grahas whose lines stay up. IDs survive moves, undo, and Lagna changes. */
    const pinned = new Set();

    /** @returns {number[]} e.g. [4, 7, 8] for Mars, or [] when the Graha has no aspect lines */
    function getAspects(abbr) {
        if (!Object.hasOwn(GRAHAS, abbr)) {
            return [];
        }
        const graha = GRAHAS[abbr];
        const option = Object.keys(CHOICES).find((key) => CHOICES[key].grahas.includes(graha));
        return RULES[graha] ?? resolveChoice(option, window.app?.options?.[option]);
    }

    /**
     * Clean up a list of chosen aspects. An empty list is a valid choice (no lines);
     * anything that is not a list means the default.
     * @param {string} option - key in CHOICES
     * @param {unknown} value
     * @returns {number[]}
     */
    function resolveChoice(option, value) {
        const { aspects, initial } = CHOICES[option];
        return Array.isArray(value) ? aspects.filter((aspect) => value.includes(aspect)) : [...initial];
    }

    /** Read a choice from localStorage, saved like '3,11'. Never saved means the default. */
    function readChoice(option) {
        const saved = localStorage.getItem(CHOICES[option].storageKey);
        return resolveChoice(option, saved === null ? null : saved.split(',').map(Number));
    }

    /** All choices as a set of app options. */
    function readChoices() {
        return Object.fromEntries(Object.keys(CHOICES).map((option) => [option, readChoice(option)]));
    }

    /** Bhava reached by counting forwards from another, which is 1. The same in both charts,
     *  because both number their Bhavas along the Rashis. */
    function countFrom(houseNumber, aspect) {
        return (houseNumber + aspect - 2) % 12 + 1;
    }

    /**
     * Aspects of a Graha where it stands, given everything else on the chart.
     * Full Moon rule: with a Sun in the 7th from it, the Moon aspects the 6th, 7th, and 8th.
     * @param {{ abbr: string, houseNumber: number }} graha
     * @param {{ abbr: string, houseNumber: number }[]} placed
     */
    function getAspectsInChart(graha, placed) {
        const is = (other, name) => Object.hasOwn(GRAHAS, other.abbr) && GRAHAS[other.abbr] === name;
        const isFullMoon = is(graha, 'moon')
            && placed.some((other) => is(other, 'sun') && other.houseNumber === countFrom(graha.houseNumber, 7));
        return isFullMoon ? FULL_MOON : getAspects(graha.abbr);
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

    function getArea(outline) {
        let sum = 0;
        for (let i = 0; i < outline.length; i += 2) {
            const next = (i + 2) % outline.length;
            sum += outline[i] * outline[next + 1] - outline[next] * outline[i + 1];
        }
        return Math.abs(sum) / 2;
    }

    /** The part of an outline between two vertical lines. */
    function cutBetween(outline, left, right) {
        const cut = (points, limit, keepRight) => {
            const isKept = (x) => (keepRight ? x >= limit : x <= limit);
            const kept = [];
            for (let i = 0; i < points.length; i += 2) {
                const next = (i + 2) % points.length;
                const [x1, y1, x2, y2] = [points[i], points[i + 1], points[next], points[next + 1]];
                if (isKept(x1)) {
                    kept.push(x1, y1);
                }
                if (isKept(x1) !== isKept(x2)) {
                    kept.push(limit, y1 + (y2 - y1) * (limit - x1) / (x2 - x1));
                }
            }
            return kept;
        };
        return cut(cut(outline, left, true), right, false);
    }

    /**
     * Divide a Bhava into vertical bands of equal area, from left to right. Works for the squares
     * of the South Indian chart and the diamonds and triangles of the North Indian one.
     * @returns {number[][]} outlines, with a hairline gap between them
     */
    function sliceEqually(outline, count) {
        const xs = outline.filter((_, i) => i % 2 === 0);
        const left = Math.min(...xs);
        const right = Math.max(...xs);
        const total = getArea(outline);
        const cuts = [left];
        for (let i = 1; i < count; i += 1) {
            // Halve the search range until the area to the left is i parts out of count
            let low = left;
            let high = right;
            for (let step = 0; step < 30; step += 1) {
                const x = (low + high) / 2;
                if (getArea(cutBetween(outline, left, x)) < total * i / count) {
                    low = x;
                } else {
                    high = x;
                }
            }
            cuts.push(low);
        }
        cuts.push(right);
        return cuts.slice(0, -1).map((x, i) => (
            cutBetween(outline, i === 0 ? x : x + BAND_GAP / 2, i === count - 1 ? cuts[i + 1] : cuts[i + 1] - BAND_GAP / 2)
        ));
    }

    function isInside(outline, point) {
        return NorthIndianChartTemplate.isPointInPolygon(outline, point.x, point.y);
    }

    /** Where a Graha's text sits: its centre and width. A dragged one counts as in the middle. */
    function getAnchor(graha, chartGroup, outline) {
        const text = chartGroup.findOne((node) => node._planetId === graha.id && node._textCentre);
        const width = text ? text.width() : 30;
        return { ...(graha === dragged || !text ? getCentre(outline) : text._textCentre), width };
    }

    /**
     * Where a line leaves its Graha: right beside the text and level with it, on the side facing
     * the target. The distance is the same for every Graha, however many share the Bhava.
     * `clear` is how far it then runs sideways, to pass any Grahas above or below it.
     * @param {{ x: number, y: number, width: number }} anchor
     * @param {object[]} neighbours - anchors of the Grahas with aspects in the same Bhava
     */
    function getStart(anchor, neighbours, target, middle) {
        const across = Math.abs(target.x - anchor.x) > 30 ? target.x - anchor.x : middle.x - anchor.x;
        const side = across < 0 ? -1 : 1;
        const isBelow = target.y > anchor.y;
        const passed = neighbours.filter((other) => (isBelow ? other.y > anchor.y : other.y < anchor.y));
        const widest = Math.max(0, ...passed.map((other) => other.width - anchor.width));
        return {
            x: anchor.x + side * (anchor.width / 2 + TEXT_GAP),
            y: anchor.y,
            clear: side * (passed.length * TEXT_GAP * 1.6 + widest / 2)
        };
    }

    /**
     * Points of a curved line from beside a Graha's text to partway into a Bhava.
     * @param {{ x: number, y: number, clear: number }} start
     * @param {number[]} to - outline of the aspected Bhava
     * @param {{ x: number, y: number }} middle - of the chart
     * @param {number} shift - pixels to move the end sideways, to stay beside other lines
     * @param {number} bow - how far the line bends, as a share of its length
     */
    function getCurve(start, to, middle, shift, bow) {
        const end = getCentre(to);
        const length = Math.hypot(end.x - start.x, end.y - start.y);
        const sideways = { x: -(end.y - start.y) / length, y: (end.x - start.x) / length };
        end.x += sideways.x * shift;
        end.y += sideways.y * shift;

        // Lines along the edge bend inwards, so they never leave the chart. Lines through the
        // middle bend outwards, around it, on the side where they start.
        const half = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
        const toMiddle = sideways.x * (middle.x - half.x) + sideways.y * (middle.y - half.y);
        const inwards = toMiddle < 0 ? -1 : 1;
        const bend = length * bow * (Math.abs(toMiddle) < MIDDLE_ZONE ? -inwards : inwards) + shift;
        const control = { x: half.x + sideways.x * bend, y: half.y + sideways.y * bend };
        const first = { x: start.x + (control.x - start.x) / 3 + start.clear, y: start.y + (control.y - start.y) / 3 };
        if (start.clear !== 0) {
            // Head straight out, level with the text, before turning
            first.y = start.y;
        }
        const at = (t) => {
            const point = (axis) => (1 - t) ** 3 * start[axis] + 3 * (1 - t) ** 2 * t * first[axis]
                + 3 * (1 - t) * t ** 2 * control[axis] + t ** 3 * end[axis];
            return { x: point('x'), y: point('y') };
        };

        let enters = 1;
        while (enters > 0.4 && isInside(to, at(enters))) {
            enters -= 0.01;
        }
        const last = 1 - (1 - enters) * 0.6;
        return Array.from({ length: CURVE_STEPS + 1 }, (_, i) => at(last * i / CURVE_STEPS));
    }

    /** Bhava and Rashi number boxes, which lines should not run through. */
    function getNumberBoxes(layer) {
        return layer.find((node) => /NumberBoxNorth|NumberSouthBox/.test(node.name() || '')).map((box) => ({
            left: box.x() - 4,
            top: box.y() - 4,
            right: box.x() + box.width() + 4,
            bottom: box.y() + box.height() + 4
        }));
    }

    const isOnBox = (box, point) => (
        point.x > box.left && point.x < box.right && point.y > box.top && point.y < box.bottom
    );

    /**
     * Ways to lay out a bundle: [spacing, lane, bow]. With spacing 0 every line aims at the
     * centre of its Bhava, so there is always at least one layout that ends inside it.
     */
    const LAYOUTS = [0.2, 0.34, 0.48].flatMap((bow) => [
        [0, 0, bow],
        ...[0.8, 1, 1.4, 1.8].flatMap((spacing) => (
            [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, 3, -3].map((lane) => [spacing, lane, bow])
        ))
    ]);

    /**
     * How bad a layout is. Ending in the wrong Bhava is ruled out; after that, arrowheads that
     * meet are worst, then running through number boxes.
     */
    function getCost(curves, [spacing, lane, bow], outline, tips, boxes) {
        const placed = [...tips];
        let cost = Math.abs(lane) + Math.abs(spacing - 1) + bow * 5;
        curves.forEach((curve) => {
            const tip = curve[curve.length - 1];
            const isTooClose = (other) => Math.hypot(other.x - tip.x, other.y - tip.y) < LANE_WIDTH * 0.8;
            cost += placed.filter(isTooClose).length * 200;
            cost += isInside(outline, tip) ? 0 : 1e6;
            cost += boxes.some((box) => isOnBox(box, tip)) ? 60 : 0;
            cost += boxes.filter((box) => curve.some((point, i) => i % 3 === 0 && isOnBox(box, point))).length * 12;
            placed.push(tip);
        });
        return cost;
    }

    /**
     * Curves for the arrows of every Graha on the chart, spread so that none covers another.
     * All of them are laid out, shown or not, so an arrow is always in the same place: selecting
     * or pinning another Graha never moves it.
     * @param {{ from: number, to: number, anchor: object }[]} arrows - each gets a `curve`
     */
    function layOutArrows(arrows, houses, middle, boxes) {
        const bundles = new Map();
        arrows.forEach((arrow) => {
            const key = `${arrow.from}-${arrow.to}`;
            bundles.set(key, [...(bundles.get(key) || []), arrow]);
        });

        const tips = [];
        const sorted = [...bundles.values()].sort((a, b) => a[0].from - b[0].from || a[0].to - b[0].to);
        sorted.forEach((bundle) => {
            const { from, to } = bundle[0];
            const outline = getOutline(houses[to]);
            const source = getOutline(houses[from]);
            const target = getCentre(outline);
            const neighbours = [...new Set(arrows.filter((arrow) => arrow.from === from).map((arrow) => arrow.anchor))];
            bundle.forEach((arrow) => {
                arrow.start = getStart(arrow.anchor, neighbours, target, middle);
            });
            // Side by side in the order they start, so they do not cross
            const centre = getCentre(source);
            const sideOf = ({ start }) => -(target.y - centre.y) * start.x + (target.x - centre.x) * start.y;
            bundle.sort((a, b) => sideOf(a) - sideOf(b));

            // Arrows coming back the other way take the other side
            const ownSide = bundles.has(`${to}-${from}`) ? bundle.length / 2 : 0;
            const best = LAYOUTS.map((layout) => {
                const [spacing, lane, bow] = layout;
                const curves = bundle.map((arrow, i) => {
                    const place = (i - (bundle.length - 1) / 2) * spacing + ownSide + lane;
                    const shift = spacing === 0 ? 0 : place * LANE_WIDTH;
                    return getCurve(arrow.start, outline, middle, shift, bow);
                });
                return { curves, cost: getCost(curves, layout, outline, tips, boxes) };
            }).reduce((a, b) => (b.cost < a.cost ? b : a));

            bundle.forEach((arrow, i) => {
                arrow.curve = best.curves[i];
                tips.push(arrow.curve[arrow.curve.length - 1]);
            });
        });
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

    /**
     * Colour one aspected Bhava. Several Grahas share it in equal bands, each under its own
     * arrowhead, so their colours never mix.
     * @param {object[]} arrows - the visible arrows into this Bhava
     */
    function createTints(outline, arrows, houseNumber) {
        const tipOf = ({ curve }) => curve[curve.length - 1].x;
        const inOrder = [...arrows].sort((a, b) => tipOf(a) - tipOf(b));
        return sliceEqually(outline, inOrder.length).map((points, i) => new Konva.Line({
            name: `aspect-tint-${houseNumber}`,
            points,
            closed: true,
            fill: inOrder[i].color,
            opacity: TINT_OPACITY * inOrder[i].opacity,
            listening: false
        }));
    }

    function getPlacedGrahas(template) {
        return Object.entries(template.getHouseData()).flatMap(([houseNumber, house]) => (
            (house.planets || []).map(({ id, abbr, color }) => ({ id, abbr, color, houseNumber: Number(houseNumber) }))
        ));
    }

    /**
     * Every Graha that has aspects, with `isActive` for the dragged or selected one and
     * `isShown` for those whose lines are up.
     */
    function getGrahasWithAspects(template) {
        // A dragged Graha counts where it is now, for its own lines and for those that depend on it
        const placed = getPlacedGrahas(template).map((graha) => (graha.id === dragged?.id ? dragged : graha));
        const activeId = dragged?.id ?? template.selectedPlanet?.id;
        return placed.map((graha) => Object.assign(graha, {
            aspects: getAspectsInChart(graha, placed),
            isActive: graha.id === activeId,
            isShown: graha.id === activeId || pinned.has(graha.id)
        })).filter((graha) => graha.aspects.length > 0);
    }

    /**
     * Redraw the lines from the chart as it is now. Nothing about them is stored except which
     * Grahas are pinned, so they cannot go out of date: call this after anything that changes
     * the selection, a Graha, or the chart.
     */
    function sync() {
        const app = window.app;
        const template = app?.contextMenu?.getActiveChartTemplate?.();
        const chartGroup = template?.getChartGroup?.();
        if (!chartGroup) {
            return;
        }

        const previous = chartGroup.findOne(`.${GROUP_NAME}`);
        const grahas = app.options.showAspectLines ? getGrahasWithAspects(template) : [];
        const shown = grahas.filter((graha) => graha.isShown);
        if (!previous && shown.length === 0) {
            return;
        }

        previous?.destroy();
        if (shown.length > 0) {
            const houses = template.getHouseData();
            const middle = getCentre(Object.values(houses).flatMap((house) => getOutline(house)));
            const group = new Konva.Group({ name: GROUP_NAME, listening: false });
            const hasActive = shown.some((graha) => graha.isActive);

            const arrows = grahas.flatMap((graha) => {
                const anchor = getAnchor(graha, chartGroup, getOutline(houses[graha.houseNumber]));
                return graha.aspects.map((aspect) => ({
                    id: graha.id,
                    color: graha.color,
                    isShown: graha.isShown,
                    // Pinned lines step back while another Graha is active
                    opacity: hasActive && !graha.isActive ? 0.7 : 1,
                    from: graha.houseNumber,
                    to: countFrom(graha.houseNumber, aspect),
                    anchor
                }));
            });
            layOutArrows(arrows, houses, middle, getNumberBoxes(template.getLayer()));

            // Every tint goes below every arrow
            const visible = arrows.filter((arrow) => arrow.isShown);
            new Set(visible.map((arrow) => arrow.to)).forEach((to) => {
                group.add(...createTints(getOutline(houses[to]), visible.filter((arrow) => arrow.to === to), to));
            });

            // The active Graha is drawn last, on top
            shown.sort((a, b) => a.isActive - b.isActive).forEach((graha) => {
                const own = visible.filter((arrow) => arrow.id === graha.id);
                const layer = new Konva.Group({
                    name: `aspects-of-${graha.id}`,
                    opacity: own[0].opacity,
                    listening: false
                });
                own.forEach(({ curve, to }) => layer.add(...createArrow(curve, graha.color, to)));
                group.add(layer);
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

    // --- Pinning ---

    /** Only Grahas with lines to show. Rahu, Ketu, and Maandi may have none chosen. */
    function canPin(abbr) {
        return getAspects(abbr).length > 0;
    }

    function isPinned(id) {
        return pinned.has(id);
    }

    /** Pinning is a clear wish to see the lines, so it also turns them on. */
    function showLines() {
        if (window.app?.options?.showAspectLines === false) {
            window.app.setShowAspectLines(true);
        }
    }

    /**
     * Pin or unpin one Graha.
     * @param {{ id: string, abbr: string }} planet
     * @returns {boolean} False when this Graha has no aspects to pin
     */
    function togglePin(planet) {
        if (!canPin(planet.abbr)) {
            return false;
        }
        if (pinned.has(planet.id)) {
            pinned.delete(planet.id);
        } else {
            pinned.add(planet.id);
            showLines();
        }
        window.app?.notifyCanvasSelectionChanged?.();
        return true;
    }

    /**
     * Shift-click: pin or unpin. Like any multiple selection, it also keeps the Graha that was
     * selected before it, and then all of them count equally.
     * @returns {boolean} False when this Graha has no aspects to pin
     */
    function toggleWithSelection(template, planet) {
        if (!canPin(planet.abbr)) {
            return false;
        }
        const selected = template.selectedPlanet;
        if (selected && selected.id !== planet.id && canPin(selected.abbr)) {
            pinned.add(selected.id);
        }
        template.clearSelectedPlanet({ notify: false });
        return togglePin(planet);
    }

    function pinAll() {
        const template = window.app?.contextMenu?.getActiveChartTemplate?.();
        const grahas = template ? getPlacedGrahas(template).filter((graha) => canPin(graha.abbr)) : [];
        grahas.forEach((graha) => pinned.add(graha.id));
        if (grahas.length > 0) {
            showLines();
        }
        window.app?.notifyCanvasSelectionChanged?.();
    }

    /** Replace all pins, e.g. with those of an opened session. */
    function setPins(ids = []) {
        pinned.clear();
        ids.forEach((id) => pinned.add(id));
        window.app?.notifyCanvasSelectionChanged?.();
    }

    /** IDs of the pinned Grahas on the chart now. */
    function getPins() {
        const template = window.app?.contextMenu?.getActiveChartTemplate?.();
        return template ? getPlacedGrahas(template).map((graha) => graha.id).filter((id) => pinned.has(id)) : [];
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
        CHOICES,
        resolveChoice,
        readChoices,
        previewDrag,
        finishDrag,
        canPin,
        isPinned,
        togglePin,
        toggleWithSelection,
        pinAll,
        setPins,
        getPins,
        sync
    };
})();
