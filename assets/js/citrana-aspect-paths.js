/**
 * citrana-aspect-paths.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * Where the Aspect Lines run — plans every arrow together, around names, numbers, and each other
 */
const CitranaAspectPaths = (() => {
    const CURVE_STEPS = 60;
    /** Lines are compared by every third point, which is plenty for such gentle curves. */
    const COARSE_STEPS = 20;
    const HEAD_LENGTH = 11;
    const HEAD_WIDTH = 10;

    /** Arrows into the same spot are spread this far apart. */
    const LANE_WIDTH = 18;
    /** Space between a Graha's text and its lines. */
    const TEXT_GAP = 7;
    /** Space between an arrowhead and the names in the Bhava it points into. */
    const NAME_GAP = 9;
    /** Space between a line and a name it passes. */
    const PASSING_GAP = 3;
    /** Space between a line and the point where another Graha's lines start. */
    const ORIGIN_GAP = 8;
    /** Lines of one Graha closer than this look like one. */
    const FAN_GAP = 11;
    /** Lines passing this close to the middle of the chart go around it. */
    const MIDDLE_ZONE = 45;

    /** From the edge of a Bhava (0) to its centre (1). Crowded Bhavas use the smaller ones. */
    const DEPTHS = [0.85, 0.65, 0.45];
    const MIN_DEPTH = 0.3;
    /** Distance of an arrowhead from the nearest edge, as a share of the distance from the centre. */
    const DEEP_ENOUGH = 0.5;

    /** What each fault costs. Layouts themselves differ by up to about 20. */
    const COST = {
        wrongBhava: 1e6,
        headOverEdge: 1e5,
        outsideChart: 1e4,
        nearEdge: 150, // times how far short of DEEP_ENOUGH the arrowhead is
        tipsMeet: 200,
        headOnNumber: 80,
        headOnName: 60,
        throughName: 60,
        throughOwnName: 90,
        throughOrigin: 30, // where another Graha's lines start, as if they belonged together
        headOnLine: 25,
        throughNumber: 12,
        throughLabel: 12,
        sideBySide: 10, // for each part where two lines of one Graha look like one
        crossing: 8,
        // Only for choosing where the lines of a Graha start
        originOnName: 300,
        notBeside: 6,
        length: 0.05
    };

    /**
     * How much planning to do: `tried` layouts for each bundle, the best `options` of them compared
     * with every other bundle. Quick while dragging, thorough once the chart is at rest.
     * Counted in work and never in time, so that a slow phone and a fast computer always draw
     * the same chart in the same way.
     */
    const EFFORT = {
        quick: { tried: 140, options: 18, orders: 1 },
        thorough: { tried: 300, options: 60, orders: 4 }
    };
    const MAX_ROUNDS = 6; // times the whole chart is gone over again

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

    function getSquaredDistance(point, ax, ay, bx, by) {
        const [dx, dy] = [bx - ax, by - ay];
        const along = Math.max(0, Math.min(1, ((point.x - ax) * dx + (point.y - ay) * dy) / (dx * dx + dy * dy || 1)));
        return (ax + dx * along - point.x) ** 2 + (ay + dy * along - point.y) ** 2;
    }

    /** Distance of a point from the nearest edge of an outline. */
    function getEdgeDistance(outline, point) {
        let nearest = Infinity;
        for (let i = 0; i < outline.length; i += 2) {
            const next = (i + 2) % outline.length;
            nearest = Math.min(nearest, getSquaredDistance(point, outline[i], outline[i + 1], outline[next], outline[next + 1]));
        }
        return Math.sqrt(nearest);
    }

    function getBounds(points) {
        const xs = points.map((point) => point.x);
        const ys = points.map((point) => point.y);
        return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
    }

    const grow = ({ left, right, top, bottom }, by) => (
        { left: left - by, right: right + by, top: top - by, bottom: bottom + by }
    );
    const isOnBox = (box, point) => (
        point.x > box.left && point.x < box.right && point.y > box.top && point.y < box.bottom
    );
    const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const isWithin = (distance, a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < distance ** 2;

    /** Whether a line between two points touches a box, even when both points are beyond it. */
    function segmentHits(box, a, b) {
        let from = 0;
        let to = 1;
        for (const [start, change, low, high] of [
            [a.x, b.x - a.x, box.left, box.right],
            [a.y, b.y - a.y, box.top, box.bottom]
        ]) {
            if (change === 0) {
                if (start <= low || start >= high) {
                    return false;
                }
            } else {
                const first = (low - start) / change;
                const second = (high - start) / change;
                from = Math.max(from, Math.min(first, second));
                to = Math.min(to, Math.max(first, second));
            }
        }
        return from < to;
    }

    const haveSameOrigin = (a, b) => a.points[0].x === b.points[0].x && a.points[0].y === b.points[0].y;

    /**
     * How often two lines cross. This runs many thousands of times for one chart, so it is
     * written out in plain numbers and skips everything that is not near.
     */
    function countCrossings(a, b) {
        const near = {
            left: Math.max(a.bounds.left, b.bounds.left),
            right: Math.min(a.bounds.right, b.bounds.right),
            top: Math.max(a.bounds.top, b.bounds.top),
            bottom: Math.min(a.bounds.bottom, b.bounds.bottom)
        };
        const isNear = (p, q) => !((p.x < near.left && q.x < near.left) || (p.x > near.right && q.x > near.right)
            || (p.y < near.top && q.y < near.top) || (p.y > near.bottom && q.y > near.bottom));
        const isSameGraha = haveSameOrigin(a, b);
        let count = 0;
        for (let i = 1; i < a.points.length; i += 1) {
            const p = a.points[i - 1];
            const q = a.points[i];
            if (!isNear(p, q)) {
                continue;
            }
            const dx = q.x - p.x;
            const dy = q.y - p.y;
            // Which side of this piece the other line is on. A change means it may cross here.
            let isLeft = dx * (b.points[0].y - p.y) - dy * (b.points[0].x - p.x) > 0;
            for (let j = 1; j < b.points.length; j += 1) {
                const s = b.points[j];
                const isNowLeft = dx * (s.y - p.y) - dy * (s.x - p.x) > 0;
                // Lines of one Graha meet where they start, which is no crossing
                if (isNowLeft !== isLeft && !(isSameGraha && i === 1 && j === 1)) {
                    const r = b.points[j - 1];
                    const ex = s.x - r.x;
                    const ey = s.y - r.y;
                    if ((ex * (p.y - r.y) - ey * (p.x - r.x) > 0) !== (ex * (q.y - r.y) - ey * (q.x - r.x) > 0)) {
                        count += 1;
                    }
                }
                isLeft = isNowLeft;
            }
        }
        return count;
    }

    /** The arrowhead at the end of a curve: its tip, direction, the middle of its back edge, and
     *  how many points of the curve come before it. */
    function getHead(curve) {
        const tip = curve[curve.length - 1];
        let bodyLength = curve.length - 1;
        while (bodyLength > 1 && isWithin(HEAD_LENGTH, tip, curve[bodyLength - 1])) {
            bodyLength -= 1;
        }
        const from = curve[bodyLength - 1];
        const angle = Math.atan2(tip.y - from.y, tip.x - from.x);
        const back = { x: tip.x - Math.cos(angle) * HEAD_LENGTH, y: tip.y - Math.sin(angle) * HEAD_LENGTH };
        return { tip, angle, back, bodyLength };
    }

    function getHeadCorners(curve) {
        const { tip, angle, back } = getHead(curve);
        const wing = { x: -Math.sin(angle) * HEAD_WIDTH / 2, y: Math.cos(angle) * HEAD_WIDTH / 2 };
        return [tip, back, { x: back.x + wing.x, y: back.y + wing.y }, { x: back.x - wing.x, y: back.y - wing.y }];
    }

    // --- One line ---

    const getTextBox = ({ x, y, width, height }) => (
        { left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 }
    );

    /** Places right beside, below, and above a Graha's text, all at the same distance from it. */
    function getPossibleOrigins({ x, y, width, height }) {
        const [across, down] = [width / 2 + TEXT_GAP, height / 2 + TEXT_GAP];
        return [
            { x: x + across, y, side: 1 },
            { x: x - across, y, side: -1 },
            { x, y: y + down, side: 0 },
            { x, y: y - down, side: 0 }
        ];
    }

    /**
     * How a line leaves its origin for one Bhava. It may first have to run sideways (`clear`), to
     * pass Grahas above or below it, or to turn back around its own text.
     * @param {object[]} neighbours - anchors of the Grahas with aspects in the same Bhava
     */
    function getStart(origin, anchor, neighbours, target) {
        const { x, y, side } = origin;
        if (side === 0) {
            // From below to a Bhava higher up, or the other way: swing out past the text first
            const turnsBack = (target.y - y) * (y - anchor.y) < 0;
            return { x, y, clear: turnsBack ? Math.sign(target.x - x || 1) * (anchor.width / 2 + TEXT_GAP * 2) : 0 };
        }
        const isBelow = target.y > anchor.y;
        const passed = neighbours.filter((other) => (isBelow ? other.y > anchor.y : other.y < anchor.y));
        const widest = Math.max(0, ...passed.map((other) => other.width - anchor.width));
        const turnsBack = (target.x - anchor.x) * side < 0 && Math.abs(target.x - anchor.x) > Math.abs(target.y - anchor.y);
        return { x, y, clear: side * (passed.length * TEXT_GAP * 1.6 + widest / 2 + (turnsBack ? TEXT_GAP * 2 : 0)) };
    }

    /**
     * The one point where all lines of a Graha start. Each possible place is tried with every
     * Bhava it aspects, and the one from which they all leave most freely wins.
     * @param {object[]} own - all arrows of one Graha
     * @returns {{ x: number, y: number, side: number }}
     */
    function getOrigin(own, neighbours, scene) {
        const { anchor, id, from } = own[0];
        const home = getOutline(scene.houses[from]);
        const text = getTextBox(anchor);
        const others = scene.names.filter((name) => name.id !== id);
        let best = null;
        let bestCost = Infinity;
        getPossibleOrigins(anchor).forEach((origin) => {
            let cost = origin.side === 0 ? COST.notBeside : 0;
            cost += isInside(home, origin) ? 0 : COST.outsideChart;
            cost += others.some((name) => isOnBox(grow(name, PASSING_GAP), origin)) ? COST.originOnName : 0;
            cost += scene.boxes.some((box) => isOnBox(box, origin)) ? COST.originOnName : 0;
            own.forEach(({ to }) => {
                const outline = getOutline(scene.houses[to]);
                const start = getStart(origin, anchor, neighbours, getCentre(outline));
                cost += Math.min(...[0.2, 0.34].map((bow) => {
                    const points = getPoints(getPath(start, outline, scene.middle, 0, bow).at, 1, COARSE_STEPS);
                    const passes = (box) => points.some((point, i) => i > 0 && segmentHits(box, points[i - 1], point));
                    const length = points.reduce((sum, point, i) => (
                        i === 0 ? 0 : sum + Math.hypot(point.x - points[i - 1].x, point.y - points[i - 1].y)), 0);
                    // Names in the aspected Bhava do not count: the line stops before them
                    return (passes(text) ? COST.throughOwnName : 0) + length * COST.length
                        + others.filter((name) => name.house !== to && passes(name)).length * COST.throughName;
                }));
            });
            if (cost < bestCost) {
                best = origin;
                bestCost = cost;
            }
        });
        return best;
    }

    /**
     * A curved line from beside a Graha's text towards the centre of a Bhava.
     * @param {{ x: number, y: number, clear: number }} start
     * @param {number[]} to - outline of the aspected Bhava
     * @param {{ x: number, y: number }} middle - of the chart
     * @param {number} shift - pixels to move the end sideways, to stay beside other lines
     * @param {number} bow - how far the line bends, as a share of its length; negative is the other way
     * @returns {{ at: (t: number) => object, enters: number }} `enters` is where it crosses the edge
     */
    function getPath(start, to, middle, shift, bow) {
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
            const [a, b, c, d] = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3];
            return {
                x: a * start.x + b * first.x + c * control.x + d * end.x,
                y: a * start.y + b * first.y + c * control.y + d * end.y
            };
        };

        let enters = 1;
        while (enters > 0.4 && isInside(to, at(enters))) {
            enters -= 0.05;
        }
        while (enters < 1 && !isInside(to, at(enters))) {
            enters += 0.01;
        }
        return { at, enters };
    }

    /**
     * Where a path should stop: deep inside the Bhava, but just before any name in its way.
     * @param {object[]} names - boxes around the names in the Bhava
     * @param {number} depth - how far to go from the edge (0) to the centre (1)
     */
    function getEnd({ at, enters }, names, depth) {
        const along = (share) => enters + (1 - enters) * share;
        let reached = MIN_DEPTH;
        while (reached < depth && !names.some((name) => isOnBox(name, at(along(reached + 0.05))))) {
            reached += 0.05;
        }
        return along(reached);
    }

    const getPoints = (at, end, steps) => Array.from({ length: steps + 1 }, (_, i) => at(end * i / steps));

    // --- Ways to draw a set of arrows ---

    /**
     * Ways to lay out a bundle: [spacing, lane, bow]. With spacing 0 every line aims at the
     * centre of its Bhava, so there is always at least one layout that ends inside it.
     */
    const LAYOUTS = [0.2, 0.34, 0.48, 0.08, -0.12, -0.24].flatMap((bow) => [
        [0, 0, bow],
        ...[0.8, 1, 1.4, 1.8].flatMap((spacing) => (
            [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, 3, -3].map((lane) => [spacing, lane, bow])
        ))
    ]);

    /** Every layout at every depth with its own small cost, the most preferred first. */
    const CANDIDATES = LAYOUTS.flatMap((layout) => {
        const [spacing, lane, bow] = layout;
        // Bending the usual way looks best; the rest are for getting out of a tangle
        const bending = bow >= 0.2 ? bow * 5 : 3 + Math.abs(bow) * 5;
        return DEPTHS.map((depth) => ({
            layout,
            depth,
            cost: Math.abs(lane) + Math.abs(spacing - 1) + bending + (1 - depth) * 20
        }));
    }).sort((a, b) => a.cost - b.cost);

    /** Faults of one line by itself, whatever else is on the chart. */
    function getOwnFaults(line, { outline, reach, chart, boxes, names, label, origins }, arrow) {
        const { points, bounds, tip } = line;
        if (!isInside(outline, tip)) {
            return COST.wrongBhava;
        }
        const passes = (box) => overlap(box, bounds)
            && points.some((point, i) => i > 0 && segmentHits(box, points[i - 1], point));

        const corners = getHeadCorners(points);
        if (!corners.every((corner) => isInside(outline, corner))) {
            return COST.headOverEdge;
        }
        let cost = Math.max(0, DEEP_ENOUGH - getEdgeDistance(outline, tip) / reach) * COST.nearEdge;
        cost += points.every((point) => isOnBox(chart, point)) ? 0 : COST.outsideChart;
        boxes.filter((box) => overlap(box, bounds)).forEach((box) => {
            cost += corners.some((corner) => isOnBox(box, corner)) ? COST.headOnNumber : 0;
            cost += passes(box) ? COST.throughNumber : 0;
        });
        cost += passes(getTextBox(arrow.anchor)) ? COST.throughOwnName : 0;
        names.filter((name) => name.id !== arrow.id).forEach((name) => {
            cost += corners.some((corner) => isOnBox(name, corner)) ? COST.headOnName : 0;
            cost += passes(grow(name, PASSING_GAP)) ? COST.throughName : 0;
        });
        origins.forEach(({ x, y }, id) => {
            const box = grow({ left: x, right: x, top: y, bottom: y }, ORIGIN_GAP);
            cost += id !== arrow.id && passes(box) ? COST.throughOrigin : 0;
        });
        return cost + (label && passes(label) ? COST.throughLabel : 0);
    }

    const isTipOnLine = (a, b) => isOnBox(grow(b.bounds, HEAD_LENGTH), a.tip)
        && b.points.some((point, i) => i > 0
            && getSquaredDistance(a.tip, b.points[i - 1].x, b.points[i - 1].y, point.x, point.y) < HEAD_LENGTH ** 2);

    /** In how many places two lines of one Graha still run together, once they have left it. */
    function countSideBySide(a, b) {
        const isClose = (point, line) => line.points.some((next, i) => i > 0
            && getSquaredDistance(point, line.points[i - 1].x, line.points[i - 1].y, next.x, next.y) < FAN_GAP ** 2);
        return [5, 8, 11, 14, 17].filter((i) => isClose(a.points[i], b) || isClose(b.points[i], a)).length;
    }

    /** Faults between two lines. The same whichever comes first. */
    function getSharedFaults(a, b) {
        if (!overlap(grow(a.bounds, LANE_WIDTH), b.bounds)) {
            return 0;
        }
        let cost = 0;
        if (isWithin(LANE_WIDTH * 0.8, a.tip, b.tip)) {
            cost += COST.tipsMeet;
        } else if (isTipOnLine(a, b) || isTipOnLine(b, a)) {
            cost += COST.headOnLine;
        }
        cost += haveSameOrigin(a, b) ? countSideBySide(a, b) * COST.sideBySide : 0;
        return cost + countCrossings(a, b) * COST.crossing;
    }

    /**
     * The best ways to draw one bundle (the arrows from one Bhava to another), ignoring all
     * others, the most preferred first.
     */
    function getOptions(bundle, scene, ownSide, effort) {
        const outline = getOutline(scene.houses[bundle[0].to]);
        const reach = getEdgeDistance(outline, getCentre(outline));
        const inTarget = scene.names.filter((name) => name.house === bundle[0].to).map((name) => grow(name, NAME_GAP));
        const paths = new Map();
        const getPaths = (layout) => {
            if (!paths.has(layout)) {
                const [spacing, lane, bow] = layout;
                paths.set(layout, bundle.map((arrow, i) => {
                    const place = (i - (bundle.length - 1) / 2) * spacing + ownSide + lane;
                    return getPath(arrow.start, outline, scene.middle, spacing === 0 ? 0 : place * LANE_WIDTH, bow);
                }));
            }
            return paths.get(layout);
        };

        const options = [];
        // Past the usual number, keep looking until there is one with nothing seriously wrong
        let hasGood = false;
        for (let i = 0; i < CANDIDATES.length && (i < effort.tried || !hasGood); i += 1) {
            const { layout, depth, cost } = CANDIDATES[i];
            const lines = getPaths(layout).map((path) => {
                const end = getEnd(path, inTarget, depth);
                const points = getPoints(path.at, end, COARSE_STEPS);
                return { at: path.at, end, points, bounds: getBounds(points), tip: points[COARSE_STEPS] };
            });
            let total = cost;
            lines.forEach((line, n) => {
                if (total >= COST.headOverEdge) {
                    return;
                }
                total += getOwnFaults(line, { ...scene, outline, reach }, bundle[n]);
                lines.slice(0, n).forEach((other) => {
                    total += getSharedFaults(line, other);
                });
            });
            hasGood ||= total < COST.outsideChart;
            options.push({ lines, cost: total, shared: new Map() });

            // Once there are enough, a layout that starts out worse than all of them cannot help
            if (options.length > effort.options * 2) {
                options.sort((a, b) => a.cost - b.cost);
                options.length = effort.options;
                if (CANDIDATES[i + 1]?.cost >= options[effort.options - 1].cost) {
                    break;
                }
            }
        }
        return options.sort((a, b) => a.cost - b.cost).slice(0, effort.options);
    }

    /** Faults between two options, worked out once and remembered. */
    function getCostTogether(a, b) {
        if (!a.shared.has(b)) {
            let cost = 0;
            a.lines.forEach((line) => b.lines.forEach((other) => {
                cost += getSharedFaults(line, other);
            }));
            a.shared.set(b, cost);
            b.shared.set(a, cost);
        }
        return a.shared.get(b);
    }

    // --- The whole chart ---

    /**
     * Choose one option for every bundle, so that they are best together. The first round places
     * them one by one. Each round after that goes over all of them again, now knowing where the
     * others are, and moves any that can do better, until none can.
     * @param {number[]} order - which bundle to place first, second, …
     */
    function chooseInOrder(options, order) {
        const chosen = [];
        for (let round = 0; round < MAX_ROUNDS; round += 1) {
            let hasMoved = false;
            order.forEach((i) => {
                const others = chosen.filter((option, j) => option && j !== i);
                let best = null;
                let bestCost = Infinity;
                for (const option of options[i]) {
                    // They are sorted, so nothing after this can be better
                    if (option.cost >= bestCost) {
                        break;
                    }
                    let cost = option.cost;
                    for (let j = 0; j < others.length && cost < bestCost; j += 1) {
                        cost += getCostTogether(option, others[j]);
                    }
                    if (cost < bestCost) {
                        best = option;
                        bestCost = cost;
                    }
                }
                hasMoved ||= chosen[i] !== best;
                chosen[i] = best;
            });
            if (!hasMoved) {
                break;
            }
        }
        return chosen;
    }

    /** Where it starts decides which knots it can untie, so try several orders and keep the best. */
    function* choose(options, effort) {
        const forwards = options.map((_, i) => i);
        const byFreedom = [...forwards].sort((a, b) => options[b][0].cost - options[a][0].cost);
        const orders = [forwards, [...forwards].reverse(), byFreedom, [...byFreedom].reverse()];
        const getTotal = (chosen) => chosen.reduce((sum, option, i) => (
            sum + option.cost + chosen.slice(0, i).reduce((shared, other) => shared + getCostTogether(option, other), 0)
        ), 0);
        let best = null;
        let bestTotal = Infinity;
        for (const order of orders.slice(0, effort.orders)) {
            const chosen = chooseInOrder(options, order);
            const total = getTotal(chosen);
            if (total < bestTotal) {
                best = chosen;
                bestTotal = total;
            }
            yield;
        }
        return best;
    }

    /**
     * Plan every arrow on the chart. All Grahas are planned, shown or not, so selecting or
     * pinning one never moves another's lines.
     * @param {{ id: string, from: number, to: number, anchor: object }[]} arrows - each gets a `curve`
     * @param {object} scene
     * @param {object} scene.houses - Bhavas of the chart
     * @param {object[]} scene.boxes - number boxes
     * @param {object[]} scene.names - boxes around the names, with the `id` and `house` of each
     * @param {object} [scene.label] - box around the centre label
     * @param {boolean} [isQuick] - while dragging
     */
    function plan(arrows, scene, isQuick = false) {
        const steps = planInSteps(arrows, scene, isQuick);
        while (!steps.next().done);
    }

    /** The same, a few milliseconds at a time. The arrows get their curves with the last step. */
    function* planInSteps(arrows, scene, isQuick = false) {
        const effort = isQuick ? EFFORT.quick : EFFORT.thorough;
        const corners = Object.values(scene.houses).flatMap((house) => getOutline(house));
        const xs = corners.filter((_, i) => i % 2 === 0);
        const ys = corners.filter((_, i) => i % 2 === 1);
        const middle = getCentre(corners);
        const chart = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
        const whole = { ...scene, middle, chart };

        const getNeighbours = (from) => (
            [...new Set(arrows.filter((arrow) => arrow.from === from).map((arrow) => arrow.anchor))]
        );
        const origins = new Map();
        arrows.forEach(({ id, from }) => {
            if (!origins.has(id)) {
                origins.set(id, getOrigin(arrows.filter((arrow) => arrow.id === id), getNeighbours(from), whole));
            }
        });

        whole.origins = origins;
        yield;

        const bundles = new Map();
        arrows.forEach((arrow) => {
            const key = `${arrow.from}-${arrow.to}`;
            bundles.set(key, [...(bundles.get(key) || []), arrow]);
        });
        const sorted = [...bundles.values()].sort((a, b) => a[0].from - b[0].from || a[0].to - b[0].to);

        const options = [];
        for (const bundle of sorted) {
            const { from, to } = bundle[0];
            const target = getCentre(getOutline(scene.houses[to]));
            const centre = getCentre(getOutline(scene.houses[from]));
            bundle.forEach((arrow) => {
                arrow.start = getStart(origins.get(arrow.id), arrow.anchor, getNeighbours(from), target);
            });
            // Side by side in the order they start, so they do not cross
            const order = ({ start }) => -(target.y - centre.y) * start.x + (target.x - centre.x) * start.y;
            bundle.sort((a, b) => order(a) - order(b));
            // Arrows coming back the other way take the other side
            options.push(getOptions(bundle, whole, bundles.has(`${to}-${from}`) ? bundle.length / 2 : 0, effort));
            yield;
        }

        const chosen = yield* choose(options, effort);
        sorted.forEach((bundle, i) => bundle.forEach((arrow, n) => {
            const { at, end } = chosen[i].lines[n];
            arrow.curve = getPoints(at, end, CURVE_STEPS);
        }));
    }

    /** A curve partway between two others, from the first (0) to the second (1). */
    function blend(from, to, share) {
        return to.map((point, i) => ({
            x: from[i].x + (point.x - from[i].x) * share,
            y: from[i].y + (point.y - from[i].y) * share
        }));
    }

    return { HEAD_LENGTH, HEAD_WIDTH, getOutline, getCentre, getHead, plan, planInSteps, blend };
})();
