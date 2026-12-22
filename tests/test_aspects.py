"""Aspect Lines. The rules are written out again here, separately from the app, and every
Graha is checked from every position in both charts."""
import json

import pytest

ASPECTS = {"Su": [7], "Mo": [7], "Me": [7], "Ve": [7], "Ma": [4, 7, 8], "Ju": [5, 7, 9], "Sa": [3, 7, 10]}
KINDS = pytest.mark.parametrize("kind", ["south", "north"])


def walk(start, aspect):
    """Count along the Bhavas one at a time, with the starting Bhava as 1."""
    position = start
    for _ in range(aspect - 1):
        position = 1 if position == 12 else position + 1
    return position


def aspected(abbr, start):
    return sorted(walk(start, aspect) for aspect in ASPECTS[abbr])


def shown(app):
    """Bhavas with an aspect line right now. Each must have its tint, line, and arrowhead."""
    parts = app.js("""() => ['tint', 'line', 'head'].map((part) => app.layer
        .find((n) => (n.name() || '').startsWith(`aspect-${part}-`))
        .map((n) => Number(n.name().split('-')[2])).sort((a, b) => a - b))""")
    assert parts[0] == parts[1] == parts[2]
    return parts[0]


@pytest.fixture
def lines(app):
    app.js("app.setShowAspectLines(true)")
    return app


@KINDS
def test_every_graha_from_every_bhava(lines, kind):
    app = lines
    app.create_chart(kind)
    results = app.js("""(abbrs) => {
        const template = app.contextMenu.getActiveChartTemplate();
        const outcome = [];
        for (const abbr of abbrs) for (let bhava = 1; bhava <= 12; bhava += 1) {
            template.addPlanetToHouse(abbr, bhava, null, 'test');
            template.selectPlanet(app.contextMenu.findPlanetTextNode(bhava, 'test'), bhava, abbr, 'test');
            const find = (part) => app.layer.find((n) => (n.name() || '').startsWith(`aspect-${part}-`));
            const at = (x, y) => template.findHouseAtChartPoint(x, y);
            outcome.push({
                abbr, bhava,
                tints: find('tint').map((n) => Number(n.name().split('-')[2])).sort((a, b) => a - b),
                // Where the drawing really starts and ends, read from its coordinates
                starts: find('line').map((n) => at(n.points()[0], n.points()[1])),
                tips: find('head').map((n) => at(n.x(), n.y())).sort((a, b) => a - b),
            });
            template.removePlanetFromHouseById(bhava, 'test', true);
        }
        return outcome;
    }""", list(ASPECTS))
    assert len(results) == 7 * 12
    for r in results:
        expected = aspected(r["abbr"], r["bhava"])
        where = f"{r['abbr']} in Bhava {r['bhava']}"
        assert r["tints"] == expected, where
        assert r["tips"] == expected, where
        assert r["starts"] == [r["bhava"]] * len(expected), where


@pytest.mark.parametrize("abbr,rashi,expected", [
    ("Sa", 12, [2, 6, 9]), ("Ju", 6, [2, 10, 12]), ("Ma", 10, [1, 4, 5]),
    ("Me", 7, [1]), ("Su", 8, [2]), ("Mo", 9, [3]), ("Ve", 8, [2]),
])
def test_known_examples(lines, abbr, rashi, expected):
    """Worked examples from a reference app, in Rashi numbers."""
    app = lines
    app.create_chart("south")
    app.place(abbr, rashi)
    app.items("select-graha")
    assert shown(app) == expected


def test_all_languages_and_nothing_else(app):
    """Tamil and Hindi follow the English Grahas; the other 33 library entries have no lines."""
    pages = app.js("""[1, 2, 3, 4, 5].map((page) => Object.keys(app.planetSystem[`planetsPage${page}`])
        .map((abbr) => [abbr, CitranaAspects.getAspects(abbr)]))""")
    english, karakas, tamil, hindi, upagrahas = pages
    assert {abbr: rule for abbr, rule in english if rule} == {**ASPECTS, "Ra": [3, 11], "Ke": [3, 11]}
    # The three language pages list the Grahas in the same order
    assert [rule for _, rule in tamil] == [rule for _, rule in english]
    assert [rule for _, rule in hindi] == [rule for _, rule in english]
    assert all(rule == [] for _, rule in karakas + upagrahas)
    assert app.js("['toString', 'constructor', '', '__proto__'].map(CitranaAspects.getAspects)") == [[], [], [], []]


@KINDS
@pytest.mark.parametrize("abbr", ["சனி", "शनि"])
def test_tamil_and_hindi_lines(lines, kind, abbr):
    app = lines
    app.create_chart(kind)
    app.place(abbr, 11)
    app.items("select-graha")
    assert shown(app) == aspected("Sa", 11)


RAHU_KETU = ["Ra", "Ke", "ரா", "கே", "राहु", "केतु"]


def choose(app, *aspects):
    """Tick exactly these boxes under Rahu and Ketu Aspects in Options."""
    app.page.locator("#options-btn").click()
    for box in app.page.locator("#rahu-ketu-aspects input").all():
        box.set_checked(int(box.get_attribute("value")) in aspects)
    app.page.locator("#options-modal-close").click()
    app.settle()


@KINDS
def test_rahu_and_ketu_use_the_chosen_aspects(lines, kind):
    app = lines
    app.create_chart(kind)
    app.place("Ra", 2)
    app.items("select-graha")
    assert shown(app) == sorted([walk(2, 3), walk(2, 11)])  # the default
    # The lines change as soon as the choice does
    for aspects in ([5, 7, 9], [7], [3, 5, 7, 9, 11], []):
        choose(app, *aspects)
        assert shown(app) == sorted(walk(2, aspect) for aspect in aspects)


@KINDS
def test_rahu_and_ketu_from_every_bhava(lines, kind):
    app = lines
    app.create_chart(kind)
    choose(app, 3, 5, 7, 9, 11)
    results = app.js("""(abbrs) => {
        const template = app.contextMenu.getActiveChartTemplate();
        return abbrs.flatMap((abbr) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((bhava) => {
            template.addPlanetToHouse(abbr, bhava, null, 'test');
            template.selectPlanet(app.contextMenu.findPlanetTextNode(bhava, 'test'), bhava, abbr, 'test');
            const tips = app.layer.find((n) => (n.name() || '').startsWith('aspect-head-'))
                .map((n) => template.findHouseAtChartPoint(n.x(), n.y())).sort((a, b) => a - b);
            template.removePlanetFromHouseById(bhava, 'test', true);
            return [bhava, tips];
        }));
    }""", RAHU_KETU)
    assert len(results) == 72
    for bhava, tips in results:
        assert tips == sorted(walk(bhava, aspect) for aspect in (3, 5, 7, 9, 11))


def test_rahu_and_ketu_choice_is_remembered(app, tmp_path):
    choice = "app.options.rahuKetuAspects"
    boxes = app.page.locator("#rahu-ketu-aspects input")
    assert app.js(choice) == [3, 11]
    app.page.locator("#options-btn").click()
    assert boxes.first.is_disabled()  # only matters while the lines are on
    app.page.locator("#show-aspect-lines-toggle").click()
    assert boxes.first.is_enabled()
    app.page.locator("#options-modal-close").click()

    choose(app, 5, 9)
    app.reload()
    assert app.js(choice) == [5, 9]
    app.create_chart("south")
    path = tmp_path / "choice.citrana.json"
    app.download("#save-session-btn").save_as(path)

    # Choosing none is remembered too, and is not the same as the default
    choose(app)
    app.reload()
    assert app.js(choice) == []

    app.open_session(path)
    app.page.wait_for_function("app.chartTemplates.currentChartType && !app.isSessionBusy")
    assert app.js(choice) == [5, 9]


def test_damaged_choice_is_cleaned_up(app):
    assert app.js("['3,11', '', '7,7,99,x', '4', null].map(CitranaAspects.readRahuKetu)") == [[3, 11], [], [7], [], [3, 11]]
    assert app.js("[[11, 3], ['3'], 'x', undefined].map(CitranaAspects.resolveRahuKetu)") == [[3, 11], [], [3, 11], [3, 11]]


@KINDS
def test_north_and_south_agree_for_every_lagna(lines, kind):
    """The same Graha in the same Rashi aspects the same Rashis, in either chart and any Lagna."""
    app = lines
    app.create_chart(kind)
    app.place("Sa", 5)  # Lagna is Rashi 1, so this is Rashi 5
    for lagna in range(1, 13):
        app.items("set-lagna", f'[data-house="{lagna}"]')
        app.items("select-graha")
        bhavas = shown(app)
        rashis = bhavas if kind == "south" else app.js(
            "(bhavas) => bhavas.map((b) => app.chartTemplates.northIndianTemplate.getRashiNumberForHouse(b))", bhavas)
        assert sorted(rashis) == [2, 7, 11], f"Lagna in Rashi {lagna}"


@KINDS
def test_lines_follow_a_drag(lines, kind):
    app = lines
    app.create_chart(kind)
    app.place("Sa", 1)
    start = app.graha_point("Sa")
    touch = app.js("'ontouchstart' in window")

    def move(point):
        if touch:
            app.touch("touchmove", *point)
        else:
            app.page.mouse.move(*point, steps=4)

    if touch:
        app.touch("touchstart", *start)
    else:
        app.page.mouse.move(*start)
        app.page.mouse.down()
    # Before letting go, they already show the Bhava underneath
    for bhava in (10, 7, 4):
        move(app.bhava_point(bhava))
        assert shown(app) == aspected("Sa", bhava)
    if touch:
        app.touch("touchend", *app.bhava_point(4))
    else:
        app.page.mouse.up()
    app.settle()
    assert app.grahas()["Sa"]["bhava"] == 4
    assert shown(app) == aspected("Sa", 4)
    assert (app.selected()["type"], app.selected()["houseNumber"]) == ("graha", 4)


@KINDS
def test_lines_after_a_drop_in_the_same_bhava(lines, kind):
    app = lines
    app.create_chart(kind)
    app.place("Ma", 7)
    x, y = app.graha_point("Ma")
    app.swipe((x, y), (x + 14, y + 10))
    assert app.grahas()["Ma"]["bhava"] == 7
    assert shown(app) == aspected("Ma", 7)


@KINDS
def test_lines_stay_right_through_changes(lines, kind):
    app = lines
    app.create_chart(kind)
    app.place("Ju", 2)
    app.place("Mo", 2)
    app.items("select-graha")
    assert shown(app) == aspected("Ju", 2)

    # Another Graha arriving or leaving redraws the Bhava
    app.place("Su", 2)
    assert shown(app) == aspected("Ju", 2)
    app.undo()
    app.items("select-graha")
    assert shown(app) == aspected("Ju", 2)

    app.items("clear-house", '[data-house="2"]')
    assert shown(app) == []
    app.undo()
    assert shown(app) == []
    app.items("select-graha")
    assert shown(app) == aspected("Ju", 2)
    app.items("reset-chart")
    app.confirm()
    assert shown(app) == []


def test_north_lines_follow_a_selected_graha_when_lagna_changes(lines):
    app = lines
    app.create_chart("north")
    app.place("Sa", 1)  # Rashi 1
    app.items("select-graha")
    app.items("set-lagna", '[data-house="4"]')  # Rashi 1 is now the tenth Bhava
    assert app.grahas()["Sa"]["bhava"] == 10
    assert shown(app) == aspected("Sa", 10)
    assert app.js("app.layer.find((n) => n.name() === 'selection-pill').length") == 1


@pytest.mark.desktop
@KINDS
def test_selecting_something_else(lines, kind):
    app = lines
    app.create_chart(kind)
    app.place("Sa", 1)
    app.place("Mo", 7)
    app.place("Lg", 4)
    app.click(*app.graha_point("Sa"))
    assert shown(app) == aspected("Sa", 1)
    # Lines and tints are never in the way: Moon sits in an aspected Bhava
    app.click(*app.graha_point("Mo"))
    assert shown(app) == aspected("Mo", 7)
    app.click(*app.graha_point("Lg"))
    assert shown(app) == []
    app.click(*app.graha_point("Sa"))
    app.click(1250, 700)
    assert shown(app) == []


def test_option_is_off_by_default_and_remembered(app):
    app.create_chart("south")
    app.place("Sa", 1)
    app.items("select-graha")
    assert shown(app) == []

    def switch():
        app.page.locator("#options-btn").click()
        app.page.locator("#show-aspect-lines-toggle").click()
        app.page.locator("#options-modal-close").click()
        app.settle()

    switch()
    assert shown(app) == aspected("Sa", 1)  # straight away, for the Graha already selected
    app.reload()
    assert app.js("app.options.showAspectLines") is True
    switch()
    assert app.js("app.options.showAspectLines") is False
    assert app.js("localStorage.getItem('citrana_show_aspect_lines')") is None


def test_renamed_and_recoloured_graha(lines):
    """The rule comes from the Graha itself, not from its label. The colour follows the Graha."""
    app = lines
    app.create_chart("south")
    app.place("Sa", 3)
    app.items("edit-graha")
    app.page.wait_for_function("document.activeElement.id === 'text-edit-input'")
    app.page.locator("#text-edit-input").fill("Su")
    app.js("CitranaColorPicker.setValue(document.getElementById('text-edit-color'), '#123456', true)")
    app.page.locator("#text-edit-save").click()
    app.settle()
    app.items("select-graha")
    assert shown(app) == aspected("Sa", 3)
    assert app.js("app.layer.findOne((n) => (n.name() || '').startsWith('aspect-line-')).stroke()").lower() == "#123456"


@KINDS
def test_lines_do_not_affect_the_chart(lines, tmp_path, kind):
    app = lines
    app.create_chart(kind)
    app.place("Sa", 1)
    group = "(() => { const r = app.contextMenu.getActiveChartTemplate().getChartGroup().getClientRect(); return [r.x, r.y, r.width, r.height]; })()"
    app.js("app.clearCanvasSelection()")
    size, steps = app.js(group), app.js("app.history.entries.length")
    app.items("select-graha")
    assert len(shown(app)) == 3
    assert app.js(group) == pytest.approx(size)  # nothing sticks out of the chart
    assert app.js("app.history.entries.length") == steps

    path = tmp_path / "aspects.citrana.json"
    app.download("#save-session-btn").save_as(path)
    saved = json.loads(path.read_text())
    assert "aspect" not in json.dumps([saved["chartData"], saved["drawingData"]])
    assert saved["options"]["showAspectLines"] is True

    app.js("app.setShowAspectLines(false)")
    app.open_session(path)
    app.confirm()
    app.page.wait_for_function("!app.isSessionBusy && app.options.showAspectLines")
    app.items("select-graha")
    assert shown(app) == aspected("Sa", 1)


def test_older_sessions_leave_the_option_alone(lines, tmp_path):
    from test_old_sessions import FILES
    app = lines
    app.open_session(FILES / "south-2.0.0.citrana.json")
    app.page.wait_for_function("app.chartTemplates.currentChartType && !app.isSessionBusy")
    assert app.js("app.options.showAspectLines") is True


@pytest.mark.touch
def test_tap_a_graha(lines):
    app = lines
    app.create_chart("south")
    app.place("Ma", 6)
    app.tap(*app.graha_point("Ma"))
    assert shown(app) == aspected("Ma", 6)
