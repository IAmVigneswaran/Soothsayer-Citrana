"""Rahu and Ketu, linked to stay opposite each other."""
import json

import pytest

KINDS = pytest.mark.parametrize("kind", ["south", "north"])
PAIRS = pytest.mark.parametrize("rahu,ketu", [("Ra", "Ke"), ("ரா", "கே"), ("राहु", "केतु")])


def opposite(bhava):
    """Count to the 7th, with the first as 1."""
    for _ in range(6):
        bhava = 1 if bhava == 12 else bhava + 1
    return bhava


def where(app):
    """Every Graha and its Bhavas, e.g. {"Ra": [3], "Ke": [9]}."""
    return app.js("""() => {
        const found = {};
        Object.entries(app.chartTemplates.getChartData().planetsByHouse).forEach(([bhava, grahas]) => {
            grahas.forEach(({ abbr }) => (found[abbr] ??= []).push(Number(bhava)));
        });
        return found;
    }""")


@KINDS
@PAIRS
def test_placing_one_adds_the_other(app, kind, rahu, ketu):
    app.create_chart(kind)
    for first, second in ((rahu, ketu), (ketu, rahu)):
        for bhava in range(1, 13):
            app.js("([abbr, bhava]) => { app.chartTemplates.clearAllPlanets(); app.planetSystem.placePlanetInHouse(abbr, bhava); }", [first, bhava])
            assert where(app) == {first: [bhava], second: [opposite(bhava)]}


@KINDS
@PAIRS
def test_the_last_one_placed_decides(app, kind, rahu, ketu):
    app.create_chart(kind)
    app.place(rahu, 3)
    app.place(ketu, 5)
    assert where(app) == {ketu: [5], rahu: [11]}
    app.place(rahu, 5)  # onto the other one
    assert where(app) == {rahu: [5], ketu: [11]}
    app.place(rahu, 5)  # again
    assert where(app) == {rahu: [5], ketu: [11]}


@KINDS
@PAIRS
@pytest.mark.desktop
def test_dragging_one_moves_the_other(app, kind, rahu, ketu):
    app.create_chart(kind)
    app.place("Su", 6)
    app.place(rahu, 3)
    for abbr, other, bhava in ((rahu, ketu, 5), (ketu, rahu, 6), (rahu, ketu, 6), (ketu, rahu, 1)):
        app.drag(app.graha_point(abbr), app.bhava_point(bhava))
        app.settle()
        assert where(app) == {"Su": [6], abbr: [bhava], other: [opposite(bhava)]}
    # Dropped where it was, or off the chart: both stay
    app.drag(app.graha_point(ketu), (20, 780))
    app.settle()
    assert where(app) == {"Su": [6], ketu: [1], rahu: [7]}


@KINDS
def test_one_undo_for_both(app, kind):
    app.create_chart(kind)
    app.place("Ra", 3)
    app.js("app.contextMenu.getActiveChartTemplate().movePlanet(app.contextMenu.getActiveChartTemplate().findPlanets('Ra')[0].planet, 3, 4)")
    assert where(app) == {"Ra": [4], "Ke": [10]}
    app.undo()
    assert where(app) == {"Ra": [3], "Ke": [9]}
    app.undo()
    assert where(app) == {}
    app.redo()
    app.redo()
    assert where(app) == {"Ra": [4], "Ke": [10]}


@KINDS
@pytest.mark.desktop
def test_everything_else_about_them_is_kept(app, kind):
    app.create_chart(kind)
    app.place("Ra", 2)
    template = "app.contextMenu.getActiveChartTemplate()"
    app.js(f"""() => {{
        const {{ planet }} = {template}.findPlanets('Ke')[0];
        Object.assign(planet, {{ label: 'Ke 12', color: '#5856D6', retrograde: true }});
        {template}.updatePlanetsInHouse(8);
        CitranaAspects.setPins([planet.id]);
    }}""")
    before = app.js(f"{template}.findPlanets('Ke')[0].planet")
    app.settle()
    app.drag(app.graha_point("Ra"), app.bhava_point(5))
    app.settle()
    after = app.js(f"{template}.findPlanets('Ke')[0]")
    assert after["houseNumber"] == 11
    for key in ("id", "label", "color", "retrograde"):
        assert after["planet"][key] == before[key]
    assert app.js("CitranaAspects.getPins()") == [before["id"]]


@KINDS
@pytest.mark.desktop
def test_both_are_seen_moving(app, kind):
    """Before the drop: the other one is already in its new Bhava, and so are its aspect lines."""
    app.create_chart(kind)
    app.js("app.setAnimateAspectLines(false); app.setShowAspectLines(true);")
    app.place("Mo", 11)
    app.place("Ra", 2)
    app.js("CitranaAspects.pinAll()")
    app.settle()
    start = app.graha_point("Ke")
    lines = """(abbr) => {
        const template = app.contextMenu.getActiveChartTemplate();
        const { planet } = template.findPlanets(abbr)[0];
        const group = app.layer.findOne((n) => n.name() === `aspects-of-${planet.id}`);
        return group.find('Line').filter((n) => n.name().startsWith('aspect-head-')).map((n) => Number(n.name().split('-')[2])).sort((a, b) => a - b);
    }"""
    in_bhava = """(abbr) => {
        const r = app.layer.findOne((n) => (n.name() || '').startsWith(`planet-${abbr}-`)).getClientRect({ relativeTo: app.layer });
        return app.chartTemplates.findHouseAtChartPoint(r.x + r.width / 2, r.y + r.height / 2);
    }"""
    mouse = app.page.mouse
    mouse.move(*app.graha_point("Ra"))
    mouse.down()
    for bhava in (5, 8, 2, 5):
        mouse.move(*app.bhava_point(bhava), steps=4)
        app.settle()
        other = opposite(bhava)
        assert app.js(in_bhava, "Ke") == other
        assert app.js(lines, "Ke") == sorted((other + aspect - 2) % 12 + 1 for aspect in (3, 11))
        assert where(app)["Ke"] == [8]  # nothing has really moved yet
        assert app.graha_point("Ke")[1] != app.graha_point("Mo")[1] or other != 11  # not on another name
    # Let go outside: both go back
    mouse.move(20, 780, steps=4)
    mouse.up()
    app.settle()
    assert app.graha_point("Ke") == pytest.approx(start, abs=1)
    assert app.js("app.layer.find((n) => n._planetId && n.opacity() < 1).length") == 0


@KINDS
def test_deleting_one_leaves_the_other(app, kind):
    app.create_chart(kind)
    app.place("Ra", 3)
    template = "app.contextMenu.getActiveChartTemplate()"
    app.js(f"{template}.removePlanetFromHouseById(9, {template}.findPlanets('Ke')[0].planet.id)")
    assert where(app) == {"Ra": [3]}
    app.js(f"{template}.movePlanet({template}.findPlanets('Ra')[0].planet, 3, 6)")
    assert where(app) == {"Ra": [6]}  # does not come back by itself
    app.place("Ke", 1)
    assert where(app) == {"Ke": [1], "Ra": [7]}


@KINDS
def test_opposite_after_every_lagna(app, kind):
    app.create_chart(kind)
    app.place("Ra", 3)
    for lagna in range(1, 13):
        app.js("(n) => app.chartTemplates.setLagnaHouse(n)", lagna)
        places = where(app)
        assert places["Ke"] == [opposite(places["Ra"][0])]


@KINDS
def test_languages_are_separate(app, kind):
    app.create_chart(kind)
    app.place("Ra", 3)
    app.place("ரா", 5)
    assert where(app) == {"Ra": [3], "Ke": [9], "ரா": [5], "கே": [11]}
    app.place("केतु", 1)
    app.place("Ra", 2)
    assert where(app) == {"Ra": [2], "Ke": [8], "ரா": [5], "கே": [11], "केतु": [1], "राहु": [7]}


@KINDS
def test_switched_off(app, kind):
    """As before there was a link: only the one that is placed, anywhere, and as many as you like."""
    app.js("app.setLinkRahuKetu(false)")
    app.create_chart(kind)
    app.place("Ra", 3)
    assert where(app) == {"Ra": [3]}
    app.place("Ke", 4)
    app.place("Ra", 5)
    assert where(app) == {"Ra": [3, 5], "Ke": [4]}

    # Switching it on moves nothing, and with two Rahus nobody knows which one Ketu belongs to
    app.js("app.setLinkRahuKetu(true)")
    assert where(app) == {"Ra": [3, 5], "Ke": [4]}
    template = "app.contextMenu.getActiveChartTemplate()"
    app.js(f"{template}.movePlanet({template}.findPlanets('Ra')[0].planet, 3, 7)")
    assert where(app) == {"Ra": [5, 7], "Ke": [4]}


@KINDS
def test_switching_on_counts_from_the_next_move(app, kind):
    app.js("app.setLinkRahuKetu(false)")
    app.create_chart(kind)
    app.place("Ra", 3)
    app.place("Ke", 5)
    app.js("app.setLinkRahuKetu(true)")
    assert where(app) == {"Ra": [3], "Ke": [5]}
    template = "app.contextMenu.getActiveChartTemplate()"
    app.js(f"{template}.movePlanet({template}.findPlanets('Ra')[0].planet, 3, 4)")
    assert where(app) == {"Ra": [4], "Ke": [10]}


def test_option_is_on_by_default_and_remembered(app):
    toggle = app.page.locator("#link-rahu-ketu-toggle")
    app.page.locator("#options-btn").click()
    assert toggle.is_checked()
    toggle.click()
    app.page.locator("#options-modal-close").click()
    app.reload()
    assert app.js("app.options.linkRahuKetu") is False
    app.page.locator("#options-btn").click()
    assert not toggle.is_checked()
    toggle.click()
    assert app.js("app.options.linkRahuKetu") is True


@KINDS
def test_sessions(app, kind):
    """The choice is saved. Opening a session never moves anything, also from before there was a link."""
    app.js("app.setLinkRahuKetu(false)")
    app.create_chart(kind)
    app.place("Ra", 3)
    app.place("Ke", 5)
    session = app.js("JSON.parse(JSON.stringify(CitranaSession.capture(app)))")
    assert session["options"]["linkRahuKetu"] is False
    app.js("app.setLinkRahuKetu(true)")
    del session["options"]["linkRahuKetu"]
    for saved, linked in ((session, True), ({**session, "options": {**session["options"], "linkRahuKetu": False}}, False)):
        app.js("app.clearChart()")
        app.open_session({"name": "t.citrana.json", "mimeType": "application/json", "buffer": json.dumps(saved).encode()})
        app.page.wait_for_function("!app.isSessionBusy && app.chartTemplates.currentChartType")
        assert where(app) == {"Ra": [3], "Ke": [5]}
        assert app.js("app.options.linkRahuKetu") is linked
