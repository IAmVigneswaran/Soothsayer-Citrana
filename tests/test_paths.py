"""How the Aspect Lines are planned: around names, with few crossings, and always the same way."""
import random

import pytest

KINDS = pytest.mark.parametrize("kind", ["south", "north"])
GRAHAS = ["Su", "Mo", "Ma", "Me", "Ju", "Ve", "Sa", "Ra", "Ke"]

LINES = """() => Object.fromEntries(app.layer.find((n) => (n.name() || '').startsWith('aspects-of-')).flatMap((group) => (
    group.find('Line').filter((n) => /aspect-(line|head)/.test(n.name())).map((n) => [
        `${group.name()} ${n.name()}`,
        n.name().includes('head') ? [n.x(), n.y(), n.rotation()] : n.points(),
    ]))))"""


def random_chart(seed):
    pick = random.Random(seed)
    return [(abbr, pick.randint(1, 12)) for abbr in GRAHAS]


def build(app, chart):
    """Replace every Graha. The IDs are the same each time, so that charts can be compared."""
    app.js("""(chart) => {
        const template = app.contextMenu.getActiveChartTemplate();
        Object.entries(template.getHouseData()).forEach(([bhava, house]) => {
            [...(house.planets || [])].forEach(({ id }) => template.removePlanetFromHouseById(Number(bhava), id, true));
        });
        chart.forEach(([abbr, bhava]) => template.addPlanetToHouse(abbr, bhava, null, `test-${abbr}`));
        CitranaAspects.pinAll();
    }""", chart)


def rounded(lines):
    return {name: [round(value, 3) for value in values] for name, values in lines.items()}


@pytest.fixture
def still(app):
    app.js("app.setAnimateAspectLines(false); app.setShowAspectLines(true);")
    return app


@KINDS
def test_lines_go_around_every_name(still, kind):
    """Only a line's own Graha may be near it, wherever the others are."""
    still.create_chart(kind)
    through = total = 0
    for seed in range(25):
        build(still, random_chart(seed))
        hits, count = still.js("""() => {
            const names = app.layer.find((n) => n._textCentre && n._planetId);
            const lines = app.layer.find((n) => (n.name() || '').startsWith('aspect-line-'));
            const hits = lines.filter((line) => names.some((name) => {
                if (line.getParent().name() === `aspects-of-${name._planetId}`) return false;
                const { x, y } = name._textCentre;
                return line.points().some((px, i, points) => (
                    i % 2 === 0 && Math.abs(px - x) < name.width() / 2 && Math.abs(points[i + 1] - y) < name.height() / 2));
            }));
            return [hits.length, lines.length];
        }""")
        through += hits
        total += count
    # In a very crowded chart there is not always a way around
    assert total > 400 and through <= total * 0.01, f"{through} of {total}"


@KINDS
def test_fewer_crossings_than_the_quick_plan(still, kind):
    """Planning the whole chart together must untangle it."""
    still.create_chart(kind)
    still.js("""() => {
        const { plan } = CitranaAspectPaths;
        const side = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0;
        const cross = (a, b) => {
            let count = 0;
            for (let i = 1; i < a.length; i += 1) for (let j = 1; j < b.length; j += 1) {
                if (side(a[i - 1], a[i], b[j - 1]) !== side(a[i - 1], a[i], b[j])
                    && side(b[j - 1], b[j], a[i - 1]) !== side(b[j - 1], b[j], a[i])) count += 1;
            }
            return count;
        };
        const total = (arrows) => arrows.reduce((sum, a, i) => (
            sum + arrows.slice(0, i).reduce((more, b) => more + cross(a.curve, b.curve), 0)), 0);
        window.crossings = { quick: 0, thorough: 0 };
        const { planInSteps } = CitranaAspectPaths;
        CitranaAspectPaths.planInSteps = (arrows, scene, isQuick) => {
            const copy = arrows.map((arrow) => ({ ...arrow }));
            window.crossings.quick += (plan(copy, scene, true), total(copy));
            window.crossings.thorough += (plan(copy, scene, false), total(copy));
            return planInSteps(arrows, scene, isQuick);
        };
    }""")
    for seed in range(8):
        build(still, random_chart(seed))
    crossings = still.js("window.crossings")
    assert crossings["thorough"] < crossings["quick"] * 0.95, crossings


@KINDS
def test_same_chart_same_lines(still, kind):
    """However the chart came to be: other pins, other charts before it, undo, or a reload."""
    app = still
    app.create_chart(kind)
    chart = random_chart(3)
    build(app, chart)
    expected = rounded(app.js(LINES))
    assert len(expected) >= 30

    build(app, random_chart(4))
    assert rounded(app.js(LINES)) != expected
    build(app, chart)
    assert rounded(app.js(LINES)) == expected

    # One at a time: each Graha's lines are where they were among all the others
    app.js("CitranaAspects.setPins([])")
    for abbr, _ in chart:
        app.js("(id) => CitranaAspects.setPins([id])", f"test-{abbr}")
        for name, values in rounded(app.js(LINES)).items():
            assert expected[name] == values, name


@KINDS
def test_a_drag_ends_in_the_usual_place(still, kind):
    """Dragging uses a quicker plan. Letting go must give the same lines as any other way there."""
    app = still
    app.create_chart(kind)
    app.place("Sa", 1)
    app.place("Ju", 5)
    app.js("CitranaAspects.pinAll()")
    app.drag(app.graha_point("Sa"), app.bhava_point(4), app.bhava_point(7))
    app.settle()
    assert app.grahas()["Sa"]["bhava"] == 7
    after_drag = rounded(app.js(LINES))
    app.js("app.setShowAspectLines(false)")
    app.js("app.setShowAspectLines(true)")
    app.js("app.contextMenu.getActiveChartTemplate().clearSelectedPlanet()")
    app.settle()
    assert rounded(app.js(LINES)) == after_drag


@KINDS
def test_planning_is_quick_enough(still, kind):
    """Counts the calculations instead of the time, which depends on how busy the test computer is."""
    still.create_chart(kind)
    still.js("""() => {
        const { planInSteps } = CitranaAspectPaths;
        const names = ['hypot', 'min', 'max', 'abs'];
        const real = Object.fromEntries(names.map((name) => [name, Math[name]]));
        let count = 0;
        const counted = Object.fromEntries(names.map((name) => [name, (...args) => { count += 1; return real[name](...args); }]));
        window.work = { quick: [], thorough: [] };
        CitranaAspectPaths.planInSteps = function* (arrows, scene, isQuick) {
            const steps = planInSteps(arrows, scene, isQuick);
            let total = 0;
            for (let isDone = false; !isDone;) {
                count = 0;
                Object.assign(Math, counted);
                try { isDone = steps.next().done; } finally { Object.assign(Math, real); }
                total += count;
                if (!isDone) yield;
            }
            window.work[isQuick ? 'quick' : 'thorough'].push(total);
        };
    }""")
    build(still, random_chart(1))
    still.js("""() => {
        const graha = { id: 'test-Su', abbr: 'Su', color: '#000000' };
        for (let bhava = 1; bhava <= 12; bhava += 1) CitranaAspects.previewDrag(graha, bhava);
        // Selecting or pinning must not plan anything again
        window.planned = window.work.quick.length;
        for (let i = 0; i < 10; i += 1) CitranaAspects.sync();
    }""")
    work = still.js("window.work")
    assert len(work["quick"]) == still.js("window.planned") == 12
    # Up to 2.6 and 6.7 million when this was written: about 15 and 40 ms on a laptop
    assert max(work["quick"]) < 4_000_000 and max(work["thorough"]) < 10_000_000


@KINDS
def test_nothing_waits_for_the_lines(app, kind):
    """Selecting plans nothing, and everything else plans in the background, in short slices."""
    app.create_chart(kind)
    app.js("app.setShowAspectLines(true)")
    build(app, random_chart(1))
    app.settle()
    result = app.js("""async () => {
        const template = app.contextMenu.getActiveChartTemplate();
        const texts = () => app.layer.find((n) => n._textCentre && n._planetId);
        const { planInSteps } = CitranaAspectPaths;
        let plans = 0;
        let steps = 0;
        CitranaAspectPaths.planInSteps = function* (...args) {
            plans += 1;
            for (const step of planInSteps(...args)) { steps += 1; yield step; }
        };
        for (let i = 0; i < 9; i += 1) {
            const text = texts().sort((a, b) => (a._planetId < b._planetId ? -1 : 1))[i];
            template.selectPlanet(text, text._planetHouseNumber, 'x', text._planetId);
        }
        const selecting = { plans, isPlanning: CitranaAspects.isPlanning() };
        template.addPlanetToHouse('Su', 3, null, 'new');
        const placing = { steps, isPlanning: CitranaAspects.isPlanning() };
        while (CitranaAspects.isPlanning()) await new Promise((done) => setTimeout(done, 5));
        return { selecting, placing, plans, steps };
    }""")
    assert result["selecting"] == {"plans": 0, "isPlanning": False}
    assert result["placing"] == {"steps": 0, "isPlanning": True}  # nothing done yet: it did not wait
    assert result["plans"] == 1 and result["steps"] > 10


@KINDS
def test_background_and_still_lines_end_in_the_same_place(app, kind):
    app.create_chart(kind)
    app.js("app.setShowAspectLines(true)")
    for seed in (5, 6, 7):
        build(app, random_chart(seed))
        app.settle()
        app.page.wait_for_timeout(700)  # the glide
        moving = rounded(app.js(LINES))
        app.js("app.setAnimateAspectLines(false)")
        assert rounded(app.js(LINES)) == moving
        app.js("app.setAnimateAspectLines(true)")
