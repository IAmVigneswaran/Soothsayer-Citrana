"""All Aspect Lines of a Graha start at one point, whatever is on the chart and whatever happens."""
import random

import pytest

KINDS = pytest.mark.parametrize("kind", ["south", "north"])
GRAHAS = {
    "english": ["Su", "Mo", "Ma", "Me", "Ju", "Ve", "Sa", "Ra", "Ke", "Md"],
    "tamil": ["சூ", "சந்", "செவ்", "பு", "குரு", "சுக்", "சனி", "ரா", "கே", "மா"],
    "hindi": ["सूर्य", "चंद्र", "मंगल", "बुद्ध", "गुरु", "शुक्र", "शनि", "राहु", "केतु", "मांदी"],
}

# For each Graha with lines: how far apart its lines start, and where that is next to its name
ORIGINS = """() => {
    const groups = app.layer.find((n) => (n.name() || '').startsWith('aspects-of-')).map((group) => ({
        id: group.name().slice('aspects-of-'.length),
        lines: group.find('Line').filter((n) => n.name().startsWith('aspect-line-')).map((n) => n.points()),
    }));
    const starts = Object.fromEntries(groups.map(({ id, lines }) => [id, lines[0].slice(0, 2)]));
    return groups.map(({ id, lines }) => {
        const [x, y] = starts[id];
        const text = app.layer.findOne((n) => n._planetId === id && n._textCentre);
        const { x: cx, y: cy } = text._textCentre;
        return {
            id, lines: lines.length,
            apart: Math.max(...lines.map((points) => Math.hypot(points[0] - x, points[1] - y))),
            gap: Math.max(Math.abs(x - cx) - text.width() / 2, Math.abs(y - cy) - text.height() / 2),
            level: Math.min(Math.abs(x - cx), Math.abs(y - cy)),
        };
    });
}"""

FILL = """(chart) => {
    const template = app.contextMenu.getActiveChartTemplate();
    Object.entries(template.getHouseData()).forEach(([bhava, house]) => {
        [...(house.planets || [])].forEach(({ id }) => template.removePlanetFromHouseById(Number(bhava), id, true));
    });
    chart.forEach(([abbr, bhava], i) => template.addPlanetToHouse(abbr, bhava, null, `test-${i}`));
    CitranaAspects.pinAll();
}"""


def assert_one_origin(app, about=""):
    grahas = app.js(ORIGINS)
    assert grahas, about
    for graha in grahas:
        assert graha["apart"] == 0, (graha, about)  # exactly, not roughly
        assert graha["gap"] == pytest.approx(7, abs=0.5) and graha["level"] < 0.5, (graha, about)
    return grahas


@pytest.fixture
def lines(app):
    app.js("""() => {
        app.setAnimateAspectLines(false);
        app.setShowAspectLines(true);
        app.setAspectChoice('rahuKetuAspects', [3, 5, 7, 9, 11, 12]);
        app.setAspectChoice('maandiAspects', [2, 7, 12]);
    }""")
    return app


@KINDS
@pytest.mark.parametrize("language", GRAHAS)
def test_every_graha_in_every_bhava(lines, kind, language):
    lines.create_chart(kind)
    for bhava in range(1, 13):
        for abbr in GRAHAS[language]:
            lines.js(FILL, [[abbr, bhava]])
            assert_one_origin(lines, (abbr, bhava))


@KINDS
@pytest.mark.parametrize("language", GRAHAS)
def test_random_charts(lines, kind, language):
    """From well spread to all in one Bhava."""
    lines.create_chart(kind)
    dice = random.Random(41)
    for _ in range(12):
        bhavas = dice.sample(range(1, 13), dice.choice([1, 2, 4, 12]))
        chart = [[abbr, dice.choice(bhavas)] for abbr in GRAHAS[language]]
        lines.js(FILL, chart)
        assert len(assert_one_origin(lines, chart)) == len(chart)


@KINDS
def test_mars_in_the_second(lines, kind):
    """Mars in the 2nd once sent two lines from its right and one from its left."""
    lines.create_chart(kind)
    lines.js(FILL, [["Ma", 2]])
    assert assert_one_origin(lines)[0]["lines"] == 3


@KINDS
def test_renamed_resized_and_undone(lines, kind):
    app = lines
    app.create_chart(kind)
    app.place("Sa", 7)
    app.js("CitranaAspects.pinAll()")
    assert_one_origin(app)
    for label in ("Saturn 28° 14′", "S"):
        app.click(*app.graha_point("Sa"))
        app.items("edit-graha")
        app.page.wait_for_function("document.activeElement.id === 'text-edit-input'")
        app.page.locator("#text-edit-input").fill(label)
        app.page.keyboard.press("Enter")
        app.settle()
        assert_one_origin(app, label)
    app.undo()
    assert_one_origin(app)
    app.redo()
    assert_one_origin(app)
    app.js("app.zoomIn()")
    assert_one_origin(app)


@KINDS
def test_together_all_the_way_through_a_glide(app, kind):
    """While dragging, and at every moment that the lines are moving."""
    app.create_chart(kind)
    app.js("app.setShowAspectLines(true)")
    app.js(FILL, [["Sa", 1], ["Ma", 5], ["Ju", 5], ["Ve", 9]])
    apart = app.js("""async () => {
        const graha = app.contextMenu.getActiveChartTemplate().getHouseData()[5].planets[0];
        let apart = 0;
        for (let bhava = 1; bhava <= 12; bhava += 1) {
            CitranaAspects.previewDrag(graha, bhava);
            for (let i = 0; i < 4; i += 1) {
                await new Promise((done) => requestAnimationFrame(done));
                app.layer.find((n) => (n.name() || '').startsWith('aspects-of-')).forEach((group) => {
                    const starts = group.find('Line').filter((n) => n.name().startsWith('aspect-line-')).map((n) => n.points());
                    starts.forEach(([x, y]) => { apart = Math.max(apart, Math.hypot(x - starts[0][0], y - starts[0][1])); });
                });
            }
        }
        return apart;
    }""")
    assert apart < 1e-6


@KINDS
def test_lines_of_one_graha_fan_apart(lines, kind):
    """Sharing a start must not make two lines look like one."""
    lines.create_chart(kind)
    for abbr in ("Ma", "Ju", "Sa"):
        for bhava in range(1, 13):
            lines.js(FILL, [[abbr, bhava]])
            together = lines.js("""() => {
                const lines = app.layer.find((n) => (n.name() || '').startsWith('aspect-line-')).map((n) => {
                    const points = n.points();
                    return points.filter((_, i) => i % 2 === 0).map((x, i) => [x, points[i * 2 + 1]]);
                });
                // The outer half of each line, away from where they meet
                return Math.max(...lines.map((line, i) => line.slice(Math.floor(line.length / 2)).filter(([x, y]) => (
                    lines.some((other, k) => k !== i && other.some(([ox, oy]) => Math.hypot(ox - x, oy - y) < 8)))).length));
            }""")
            assert together <= 3, (abbr, bhava, together)


@KINDS
def test_a_dot_marks_the_origin(app, kind):
    """One for each Graha, in its colour, exactly where its lines start, also while they glide."""
    app.create_chart(kind)
    app.js("app.setShowAspectLines(true)")
    app.js(FILL, [["Sa", 1], ["Ma", 5], ["Ve", 9]])
    app.settle()
    dots = """() => app.layer.find((n) => (n.name() || '').startsWith('aspects-of-')).map((group) => {
        const dots = group.find('Circle');
        const line = group.findOne((n) => (n.name() || '').startsWith('aspect-line-'));
        const [x, y] = line.points();
        return { count: dots.length, away: Math.hypot(dots[0].x() - x, dots[0].y() - y), same: dots[0].fill() === line.stroke(), listening: dots[0].listening() };
    })"""
    expected = {"count": 1, "away": pytest.approx(0, abs=0.01), "same": True, "listening": False}
    assert app.js(dots) == [expected] * 3
    app.js("CitranaAspects.previewDrag(app.contextMenu.getActiveChartTemplate().getHouseData()[5].planets[0], 8)")
    for _ in range(6):
        app.page.wait_for_timeout(60)
        assert app.js(dots) == [expected] * 3
    app.js("CitranaAspects.setPins([])")
    app.js("CitranaAspects.finishDrag(app.contextMenu.getActiveChartTemplate(), { id: 'none' }, 1)")
    app.settle()
    assert app.js("app.layer.find((n) => n.name() === 'aspect-origin').length") == 0
