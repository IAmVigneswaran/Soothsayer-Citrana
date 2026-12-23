"""Where the arrowheads of the Aspect Lines end: deep in the Bhava, and clear of names and numbers."""
import pytest

KINDS = pytest.mark.parametrize("kind", ["south", "north"])

# Every arrowhead: how far in it is (0 at the edge, 1 at the centre), and what its corners touch
HEADS = """() => {
    const template = app.contextMenu.getActiveChartTemplate();
    const houses = template.getHouseData();
    const outline = ({ points, x, y, width, height }) => points ?? [x, y, x + width, y, x + width, y + height, x, y + height];
    const fromEdge = (points, p) => Math.min(...points.flatMap((_, i) => {
        if (i % 2) return [];
        const [ax, ay] = [points[i], points[i + 1]];
        const [bx, by] = [points[(i + 2) % points.length], points[(i + 3) % points.length]];
        return [Math.abs((bx - ax) * (ay - p.y) - (ax - p.x) * (by - ay)) / Math.hypot(bx - ax, by - ay)];
    }));
    const rects = (find) => app.layer.find(find).map((n) => n.getClientRect({ skipShadow: true }));
    const names = rects((n) => n._textCentre && n._planetId);
    const boxes = rects((n) => /NumberBoxNorth|NumberSouthBox/.test(n.name() || ''));
    const touches = (list, corners) => list.some((r) => corners.some((p) => (
        p.x > r.x && p.x < r.x + r.width && p.y > r.y && p.y < r.y + r.height)));
    return app.layer.find((n) => (n.name() || '').startsWith('aspect-head-')).map((head) => {
        const bhava = Number(head.name().split('-')[2]);
        const cornersIn = (transform) => [0, 2, 4].map((i) => transform.point({ x: head.points()[i], y: head.points()[i + 1] }));
        const corners = cornersIn(head.getTransform()); // on the chart
        const onScreen = cornersIn(head.getAbsoluteTransform()); // as the names and numbers are measured
        const points = outline(houses[bhava]);
        const centre = { x: 0, y: 0 };
        points.forEach((v, i) => { centre[i % 2 ? 'y' : 'x'] += v / (points.length / 2); });
        return {
            bhava,
            depth: fromEdge(points, head.position()) / fromEdge(points, centre),
            inside: corners.every((p) => template.findHouseAtChartPoint(p.x, p.y) === bhava),
            onName: touches(names, onScreen),
            onNumber: touches(boxes, onScreen),
        };
    });
}"""


def move(app, abbr, bhava):
    """Leave one Graha on the chart, selected."""
    app.js("""([abbr, bhava]) => {
        const template = app.contextMenu.getActiveChartTemplate();
        for (let i = 1; i <= 12; i += 1) template.removePlanetFromHouseById(i, 'test', true);
        template.addPlanetToHouse(abbr, bhava, null, 'test');
        template.selectPlanet(app.contextMenu.findPlanetTextNode(bhava, 'test'), bhava, abbr, 'test');
    }""", [abbr, bhava])


@pytest.fixture
def lines(app):
    app.js("app.setAnimateAspectLines(false); app.setShowAspectLines(true);")
    return app


@KINDS
@pytest.mark.parametrize("abbr", ["Su", "Ma", "Ju", "Sa"])
def test_deep_into_every_empty_bhava(lines, kind, abbr):
    lines.create_chart(kind)
    for bhava in range(1, 13):
        move(lines, abbr, bhava)
        heads = lines.js(HEADS)
        assert len(heads) == (1 if abbr == "Su" else 3)
        for head in heads:
            where = f"{abbr} in {bhava}: {head}"
            assert head["depth"] > 0.4, where  # mostly 0.6 to 0.85
            assert head["inside"] and not head["onNumber"], where


@KINDS
@pytest.mark.parametrize("count", [1, 3])
def test_stops_before_the_names(lines, kind, count):
    lines.create_chart(kind)
    for target in range(1, 13):
        for abbr in ("AL", "GL", "HL")[:count]:  # no aspect lines of their own
            lines.js("([abbr, bhava]) => app.planetSystem.placePlanetInHouse(abbr, bhava)", [abbr, target])
    for bhava in range(1, 13):
        move(lines, "Sa", bhava)
        lines.settle()  # names are centred on the next frame
        heads = lines.js(HEADS)
        assert len(heads) == 3
        for head in heads:
            where = f"Sa in {bhava}: {head}"
            assert head["inside"] and not head["onName"] and not head["onNumber"], where
            assert head["depth"] > 0.2, where


@KINDS
def test_dots_reach_the_arrowhead(lines, kind):
    """No gap between the dotted line and its arrowhead."""
    lines.create_chart(kind)
    move(lines, "Ju", 2)
    gaps = lines.js("""() => app.layer.find((n) => (n.name() || '').startsWith('aspect-line-')).map((line) => {
        const head = line.getParent().findOne(`.${line.name().replace('line', 'head')}`);
        const [x, y] = line.points().slice(-2);
        const back = head.getTransform().point({ x: head.points()[2], y: 0 });
        return Math.hypot(back.x - x, back.y - y);
    })""")
    assert len(gaps) == 3 and max(gaps) < 0.01


@KINDS
def test_two_lines_of_one_graha_are_told_apart(lines, kind):
    """No arrowhead sits on another line of the same Graha, where it would look like one line."""
    lines.create_chart(kind)
    for abbr in ("Ma", "Ju", "Sa"):
        for bhava in range(1, 13):
            move(lines, abbr, bhava)
            nearest = lines.js("""() => {
                const all = (part) => app.layer.find((n) => (n.name() || '').startsWith(`aspect-${part}-`));
                return Math.min(...all('head').flatMap((head) => all('line')
                    .filter((line) => line.name().split('-')[2] !== head.name().split('-')[2])
                    .flatMap((line) => line.points().flatMap((x, i, points) => (
                        i % 2 ? [] : [Math.hypot(x - head.x(), points[i + 1] - head.y())])))));
            }""")
            assert nearest > 8, f"{abbr} in {bhava}"
