/**
 * citrana-aspects.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Graha aspects (Drishti) — rules, and the lines shown for the selected Graha
 */
const CitranaAspects = (() => {
    const { HEAD_LENGTH, HEAD_WIDTH, getOutline, getCentre, getHead } = CitranaAspectPaths;

    const GROUP_NAME = 'aspect-lines';

    const DOTS = [0.1, 6]; // dot and gap
    const DOTS_REPEAT = DOTS[0] + DOTS[1];
    const FLOW_SPEED = 14; // pixels a second
    const FLOW_INTERVAL = 1000 / 30; // smooth enough for this speed, at half the work of 60
    const GLIDE_TIME = 320; // milliseconds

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

    /** The dot where all lines of a Graha start. */
    const ORIGIN_RADIUS = 3.5;
    const TINT_OPACITY = 0.16;
    /** White hairline between bands, so that two Grahas of the same colour still count as two. */
    const BAND_GAP = 2;
    /** Graha being dragged: { id, abbr, color, houseNumber, partner } — takes priority over the selected
     *  one. `partner` is the one that moves with it, in the same form, or null. */
    let dragged = null;

    /** The latest arrows, and what they were worked out from. */
    let lastLayout = { key: null, curves: null };
    /** Planning in the background: { steps, arrows, timer }, or null. */
    let planning = null;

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

    /** A Graha as it is dragged now, by itself or together with the other one; else null. */
    function findDragged(id) {
        return [dragged, dragged?.partner].find((graha) => graha?.id === id) ?? null;
    }

    /** Where a Graha's text sits: its centre and size. A dragged one counts as in the middle. */
    function getAnchor(graha, chartGroup, outline) {
        const text = chartGroup.findOne((node) => node._planetId === graha.id && node._textCentre);
        const { width, height } = text ? text.size() : { width: 30, height: 20 };
        const isDraggedOne = graha === dragged || !text;
        return { ...(graha.centre ?? (isDraggedOne ? getCentre(outline) : text._textCentre)), width, height };
    }

    /**
     * Boxes around every name, for lines to go around. The dragged one is off the chart for now.
     * Always in the same order: selecting a Graha brings its name to the front.
     */
    function getNameBoxes(chartGroup) {
        const texts = chartGroup.find((node) => node._textCentre && node._planetId && !findDragged(node._planetId));
        return texts.map((text) => {
            const { x, y } = text._textCentre;
            const [halfWidth, halfHeight] = [text.width() / 2, text.height() / 2];
            return {
                id: text._planetId,
                house: text._planetHouseNumber,
                left: x - halfWidth,
                right: x + halfWidth,
                top: y - halfHeight,
                bottom: y + halfHeight
            };
        }).sort((a, b) => (a.id < b.id ? -1 : 1));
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

    /** The South Indian centre label, if it has any text. */
    function getLabelBox(chartGroup) {
        const label = chartGroup.findOne('.center-label-text');
        if (!label?.text().trim()) {
            return null;
        }
        const { x, y, width, height } = label.getClientRect({ relativeTo: chartGroup });
        return { left: x, right: x + width, top: y, bottom: y + height };
    }

    // --- Movement ---

    let frame = null;
    let lastFlow = 0;
    /** Curves on the screen now, by Graha and aspect, and the template they belong to. */
    let displayed = { template: null, curves: new Map() };
    /** Lines on their way to a new place: { startedAt, moves: [{ arrow, from }] } */
    let glide = null;

    /** Only the choice in Options counts, whatever the device's own animation setting is. */
    function isAnimated() {
        return window.app?.options?.animateAspectLines === true;
    }

    /** From the clock, not a counter, so redrawn lines carry on where the old ones were. */
    function getFlowOffset(time) {
        return -((time / 1000 * FLOW_SPEED) % DOTS_REPEAT);
    }

    function getDottedLines() {
        const group = window.app?.layer?.findOne(`.${GROUP_NAME}`);
        return group ? group.find((node) => (node.name() || '').startsWith('aspect-line-')) : [];
    }

    /** Change lines without Konva also redrawing the hit areas, which these have none of. */
    function changeQuietly(change) {
        const { autoDrawEnabled } = Konva;
        Konva.autoDrawEnabled = false;
        change();
        Konva.autoDrawEnabled = autoDrawEnabled;
    }

    /** Move lines along their way. `share` goes from 0 to 1. */
    function drawGlide(share) {
        const eased = 1 - (1 - share) ** 3;
        glide.moves.forEach(({ arrow, from }) => {
            const curve = share < 1 ? CitranaAspectPaths.blend(from, arrow.curve, eased) : arrow.curve;
            displayed.curves.set(arrow.key, curve);
            const { points, head } = getShape(curve);
            arrow.line.points(points);
            arrow.head.setAttrs(head);
            arrow.origin.position(curve[0]);
        });
        if (share >= 1) {
            glide = null;
        }
    }

    /** Runs only while there is something to move, and stops by itself. */
    function animate() {
        frame = null;
        const lines = isAnimated() ? getDottedLines() : [];
        if (lines.length === 0) {
            glide = null;
            return;
        }
        frame = requestAnimationFrame(animate);
        const now = performance.now();
        // Gliding uses every frame. Otherwise a little early is fine: frames are never exactly on time
        if (!glide && now - lastFlow < FLOW_INTERVAL - 4) {
            return;
        }
        lastFlow = now;
        changeQuietly(() => {
            if (glide) {
                drawGlide(Math.min(1, (now - glide.startedAt) / GLIDE_TIME));
            }
            lines.forEach((line) => line.dashOffset(getFlowOffset(now)));
        });
        window.app.layer.drawScene();
    }

    /**
     * Start moving: lines that were on the screen somewhere else glide from there to their new
     * place, and the dots flow.
     * @param {object[]} arrows - those just drawn, in their new places
     */
    function startMoving(template, arrows) {
        const old = displayed.template === template ? displayed.curves : new Map();
        displayed = { template, curves: new Map(arrows.map((arrow) => [arrow.key, arrow.curve])) };
        glide = null;
        if (!isAnimated()) {
            return;
        }
        const hasMoved = ({ key, curve }) => old.has(key)
            && [0, 30, 60].some((i) => Math.hypot(old.get(key)[i].x - curve[i].x, old.get(key)[i].y - curve[i].y) > 0.5);
        const moves = arrows.filter(hasMoved).map((arrow) => ({ arrow, from: old.get(arrow.key) }));
        if (moves.length > 0) {
            glide = { startedAt: performance.now(), moves };
            changeQuietly(() => drawGlide(0));
        }
        frame ??= requestAnimationFrame(animate);
    }

    /** Every exported picture shows the lines in their place, with the dots right from the start. */
    function restForExport() {
        if (planning) {
            finishPlanning();
            sync();
        }
        changeQuietly(() => {
            if (glide) {
                drawGlide(1);
            }
            getDottedLines().forEach((line) => line.dashOffset(0));
        });
    }

    // --- Drawing ---

    /** What the dotted line and the arrowhead of a curve look like. */
    function getShape(curve) {
        const { tip, angle, back, bodyLength } = getHead(curve);
        // The dotted line stops exactly where the arrowhead begins
        const body = [...curve.slice(0, bodyLength), back];
        return {
            points: body.flatMap((point) => [point.x, point.y]),
            head: { x: tip.x, y: tip.y, rotation: angle * 180 / Math.PI }
        };
    }

    function createArrow({ curve, color, to }) {
        const { points, head } = getShape(curve);
        return {
            line: new Konva.Line({
                name: `aspect-line-${to}`,
                points,
                stroke: color,
                strokeWidth: 2.5,
                dash: DOTS,
                dashOffset: isAnimated() ? getFlowOffset(performance.now()) : 0,
                lineCap: 'round',
                lineJoin: 'round',
                listening: false
            }),
            head: new Konva.Line({
                name: `aspect-head-${to}`,
                ...head,
                points: [0, 0, -HEAD_LENGTH, -HEAD_WIDTH / 2, -HEAD_LENGTH, HEAD_WIDTH / 2],
                closed: true,
                fill: color,
                listening: false
            })
        };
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
        const placed = getPlacedGrahas(template).map((graha) => findDragged(graha.id) ?? graha);
        const activeId = dragged?.id ?? template.selectedPlanet?.id;
        return placed.map((graha) => Object.assign(graha, {
            aspects: getAspectsInChart(graha, placed),
            isActive: graha.id === activeId,
            isShown: graha.id === activeId || pinned.has(graha.id)
        })).filter((graha) => graha.aspects.length > 0);
    }

    // --- Planning ---

    /**
     * Give every arrow its curve. Working out the best ones takes a moment, so nobody waits for it:
     * until they are ready, arrows stay where they are on the screen, and new ones are not drawn.
     * Then they glide to their places.
     */
    function placeArrows(arrows, template) {
        const chartGroup = template.getChartGroup();
        const scene = {
            boxes: getNumberBoxes(template.getLayer()),
            names: getNameBoxes(chartGroup),
            label: getLabelBox(chartGroup)
        };
        const houses = template.getHouseData();
        // Selecting or pinning a Graha changes none of this, so the arrows can stay as they are
        const key = JSON.stringify([
            arrows.map(({ id, from, to, anchor }) => [id, from, to, anchor]), Object.values(houses).map(getOutline), scene,
            dragged !== null
        ]);
        if (lastLayout.key !== key) {
            stopPlanning();
            lastLayout = { key, curves: null };
            const plain = arrows.map(({ key: name, id, from, to, anchor }) => ({ key: name, id, from, to, anchor }));
            planInBackground(plain, { ...scene, houses }, dragged !== null);
        }
        // Still lines must not move once they are there, so these are drawn in their final place
        if (planning && !isAnimated() && arrows.some((arrow) => arrow.isShown)) {
            finishPlanning();
        }
        const curves = lastLayout.curves ?? (displayed.template === template ? displayed.curves : new Map());
        arrows.forEach((arrow) => {
            arrow.curve = curves.get(arrow.key);
        });
    }

    /** A few milliseconds at a time, so that everything else stays quick. */
    function planInBackground(arrows, scene, isQuick) {
        const SLICE = 5; // milliseconds
        const steps = CitranaAspectPaths.planInSteps(arrows, scene, isQuick);
        const work = () => {
            const end = performance.now() + SLICE;
            let isDone = false;
            do {
                isDone = steps.next().done;
            } while (!isDone && performance.now() < end);
            if (isDone) {
                finishPlanning();
                sync();
            } else {
                planning.timer = setTimeout(work, 0);
            }
        };
        planning = { steps, arrows, timer: setTimeout(work, 0) };
    }

    function stopPlanning() {
        clearTimeout(planning?.timer);
        planning = null;
    }

    /** Do what is left of it at once. */
    function finishPlanning() {
        const { steps, arrows } = planning;
        while (!steps.next().done);
        lastLayout.curves = new Map(arrows.map((arrow) => [arrow.key, arrow.curve]));
        stopPlanning();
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
        const houses = template.getHouseData();
        const hasActive = shown.some((graha) => graha.isActive);
        const arrows = grahas.flatMap((graha) => {
            const anchor = getAnchor(graha, chartGroup, getOutline(houses[graha.houseNumber]));
            return graha.aspects.map((aspect) => ({
                id: graha.id,
                key: `${graha.id}:${aspect}`,
                color: graha.color,
                isShown: graha.isShown,
                // Pinned lines step back while another Graha is active
                opacity: hasActive && !graha.isActive ? 0.7 : 1,
                from: graha.houseNumber,
                to: countFrom(graha.houseNumber, aspect),
                anchor
            }));
        });
        if (arrows.length > 0) {
            placeArrows(arrows, template);
        }
        const visible = arrows.filter((arrow) => arrow.isShown && arrow.curve);

        previous?.destroy();
        if (visible.length === 0) {
            displayed = { template: null, curves: new Map() };
            glide = null;
        } else {
            const group = new Konva.Group({ name: GROUP_NAME, listening: false });

            // Every tint goes below every arrow
            new Set(visible.map((arrow) => arrow.to)).forEach((to) => {
                group.add(...createTints(getOutline(houses[to]), visible.filter((arrow) => arrow.to === to), to));
            });

            // The active Graha is drawn last, on top
            shown.sort((a, b) => a.isActive - b.isActive).forEach((graha) => {
                const own = visible.filter((arrow) => arrow.id === graha.id);
                if (own.length === 0) {
                    return; // still being planned
                }
                const layer = new Konva.Group({
                    name: `aspects-of-${graha.id}`,
                    opacity: own[0].opacity,
                    listening: false
                });
                const origin = new Konva.Circle({
                    name: 'aspect-origin',
                    ...own[0].curve[0],
                    radius: ORIGIN_RADIUS,
                    fill: graha.color,
                    listening: false
                });
                own.forEach((arrow) => {
                    Object.assign(arrow, createArrow(arrow), { origin });
                    layer.add(arrow.line, arrow.head);
                });
                layer.add(origin);
                group.add(layer);
            });
            placeUnderText(chartGroup, group);
            startMoving(template, visible);
        }
        if (previous || visible.length > 0) {
            template.getLayer().batchDraw();
        }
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

    /**
     * Show the aspects a dragged Graha would have from the Bhava it is over.
     * @param {object} planet
     * @param {number} houseNumber
     * @param {object|null} partner - the Graha that moves with it, with its own `houseNumber` and `centre`
     */
    function previewDrag(planet, houseNumber, partner = null) {
        if (!window.app?.options?.showAspectLines) {
            return;
        }
        if (dragged?.houseNumber === houseNumber && dragged.id === planet.id) {
            return;
        }
        const pick = (graha, house) => ({ id: graha.id, abbr: graha.abbr, color: graha.color, houseNumber: house });
        dragged = {
            ...pick(planet, houseNumber),
            partner: partner && { ...pick(partner, partner.houseNumber), centre: partner.centre }
        };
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
        restForExport,
        isPlanning: () => planning !== null,
        sync
    };
})();
