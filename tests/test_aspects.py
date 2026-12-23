"""Aspect Lines. The rules are written out again here, separately from the app, and every
Graha is checked from every position in both charts."""
import json
import random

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
    assert parts[0] == parts[1] == parts[2]  # one band of colour per arrow
    return parts[0]


@pytest.fixture
def lines(app):
    """Still lines, which are in their place at once. test_flow.py covers the moving ones."""
    app.js("app.setAnimateAspectLines(false); app.setShowAspectLines(true);")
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
    """Tamil and Hindi follow the English Grahas; the other 30 library entries have no lines."""
    app.js("app.setAspectChoice('maandiAspects', [2, 7, 12])")  # none by default
    pages = app.js("""[1, 2, 3, 4, 5].map((page) => Object.keys(app.planetSystem.pages[page - 1])
        .map((abbr) => [abbr, CitranaAspects.getAspects(abbr)]))""")
    english, karakas, tamil, hindi, upagrahas = pages
    assert {abbr: rule for abbr, rule in english if rule} == {**ASPECTS, "Ra": [3, 11], "Ke": [3, 11], "Md": [2, 7, 12]}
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
MAANDI = ["Md", "மா", "मांदी"]


def choose(app, *aspects, row="rahu-ketu"):
    """Tick exactly these boxes for Rahu and Ketu, or for Maandi, in Options."""
    app.page.locator("#options-btn").click()
    for box in app.page.locator(f"#{row}-aspects input").all():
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
    for aspects in ([5, 7, 9], [12], [3, 5, 7, 9, 11, 12], []):
        choose(app, *aspects)
        assert shown(app) == sorted(walk(2, aspect) for aspect in aspects)


@KINDS
@pytest.mark.parametrize("row,abbrs,aspects", [
    ("rahu-ketu", RAHU_KETU, (3, 5, 7, 9, 11, 12)), ("maandi", MAANDI, (2, 7, 12)),
], ids=["rahu-ketu", "maandi"])
def test_chosen_aspects_from_every_bhava(lines, kind, row, abbrs, aspects):
    app = lines
    app.create_chart(kind)
    choose(app, *aspects, row=row)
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
    }""", abbrs)
    assert len(results) == len(abbrs) * 12
    for bhava, tips in results:
        assert tips == sorted(walk(bhava, aspect) for aspect in aspects)


@KINDS
def test_maandi_has_no_lines_until_chosen(lines, kind):
    app = lines
    app.create_chart(kind)
    app.place("Md", 5)
    app.place("Ra", 5)
    # Ketu comes with it, opposite
    both = {"Ra": sorted([walk(5, 3), walk(5, 11)]), "Ke": sorted([walk(11, 3), walk(11, 11)])}
    app.js("CitranaAspects.pinAll()")
    assert shown_by(app) == both
    choose(app, 2, 12, row="maandi")
    app.js("CitranaAspects.pinAll()")
    # Rahu and Ketu keep their own choice
    assert shown_by(app) == {**both, "Md": [4, 6]}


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
    choose(app, 7, row="maandi")
    app.reload()
    assert app.js(choice) == [5, 9]
    assert app.js("app.options.maandiAspects") == [7]
    app.create_chart("south")
    path = tmp_path / "choice.citrana.json"
    app.download("#save-session-btn").save_as(path)

    # Choosing none is remembered too, and is not the same as the default
    choose(app)
    choose(app, row="maandi")
    app.reload()
    assert app.js(choice) == app.js("app.options.maandiAspects") == []

    app.open_session(path)
    app.page.wait_for_function("app.chartTemplates.currentChartType && !app.isSessionBusy")
    assert app.js(choice) == [5, 9]
    assert app.js("app.options.maandiAspects") == [7]


def test_damaged_choice_is_cleaned_up(app):
    assert app.js("""['3,11', '', '7,7,99,x', '4', null].map((saved) => {
        if (saved === null) localStorage.removeItem('citrana_rahu_ketu_aspects');
        else localStorage.setItem('citrana_rahu_ketu_aspects', saved);
        return CitranaAspects.readChoices().rahuKetuAspects;
    })""") == [[3, 11], [], [7], [], [3, 11]]
    resolve = "(values) => values.map((value) => CitranaAspects.resolveChoice('rahuKetuAspects', value))"
    assert app.js(resolve, [[11, 3], ["3"], "x", None]) == [[3, 11], [], [3, 11], [3, 11]]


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


# --- The full Moon: with a Sun in the 7th from it, the Moon aspects the 6th, 7th, and 8th ---

@KINDS
def test_full_moon_from_every_bhava(lines, kind):
    """The Moon in every Bhava with the Sun in every Bhava: 144 combinations."""
    app = lines
    app.create_chart(kind)
    results = app.js("""() => {
        const template = app.contextMenu.getActiveChartTemplate();
        const outcome = [];
        for (let moon = 1; moon <= 12; moon += 1) for (let sun = 1; sun <= 12; sun += 1) {
            template.addPlanetToHouse('Su', sun, null, 'sun');
            template.addPlanetToHouse('Mo', moon, null, 'moon');
            const lines = (id, abbr, bhava) => {
                template.selectPlanet(app.contextMenu.findPlanetTextNode(bhava, id), bhava, abbr, id);
                return app.layer.find((n) => (n.name() || '').startsWith('aspect-head-'))
                    .map((n) => template.findHouseAtChartPoint(n.x(), n.y())).sort((a, b) => a - b);
            };
            outcome.push([moon, sun, lines('moon', 'Mo', moon), lines('sun', 'Su', sun)]);
            template.removePlanetFromHouseById(moon, 'moon', true);
            template.removePlanetFromHouseById(sun, 'sun', true);
        }
        return outcome;
    }""")
    assert len(results) == 144
    for moon, sun, moon_lines, sun_lines in results:
        aspects = (6, 7, 8) if sun == walk(moon, 7) else (7,)
        assert moon_lines == sorted(walk(moon, aspect) for aspect in aspects), f"Moon {moon}, Sun {sun}"
        assert sun_lines == [walk(sun, 7)]  # the Sun itself does not change


@pytest.mark.parametrize("moon,sun", [("Mo", "Su"), ("சந்", "சூ"), ("चंद्र", "सूर्य"), ("Mo", "சூ")])
def test_full_moon_in_every_language(lines, moon, sun):
    app = lines
    app.create_chart("south")
    app.place(moon, 2)
    app.place(sun, 8)
    app.js("CitranaAspects.pinAll()")
    assert shown_by(app) == {moon: [7, 8, 9], sun: [2]}


@KINDS
def test_full_moon_follows_the_sun(lines, kind):
    app = lines
    app.create_chart(kind)
    app.place("Mo", 1)
    app.place("Me", 7)  # only the Sun counts
    pin(app, "Mo")
    assert shown_by(app) == {"Mo": [7]}
    app.place("Su", 7)
    assert shown_by(app) == {"Mo": [6, 7, 8]}
    app.undo()
    assert shown_by(app) == {"Mo": [7]}
    app.redo()
    assert shown_by(app) == {"Mo": [6, 7, 8]}

    # Live while dragging: away from the 7th, then back
    touch = app.js("'ontouchstart' in window")
    start = app.graha_point("Su")
    app.touch("touchstart", *start) if touch else (app.page.mouse.move(*start), app.page.mouse.down())
    for bhava, expected in ((4, [7]), (7, [6, 7, 8]), (10, [7])):
        point = app.bhava_point(bhava)
        app.touch("touchmove", *point) if touch else app.page.mouse.move(*point, steps=4)
        assert shown_by(app)["Mo"] == expected
    app.touch("touchend", *point) if touch else app.page.mouse.up()
    app.settle()
    assert app.grahas()["Su"]["bhava"] == 10
    assert shown_by(app)["Mo"] == [7]

    # Moving the Moon opposite the Sun counts just the same
    app.swipe(app.graha_point("Mo"), app.bhava_point(4))
    assert shown_by(app)["Mo"] == [9, 10, 11]


# --- Pinning: lines of several Grahas at once ---

def shown_by(app):
    """What each Graha's lines point at now, read from the arrowheads: {abbr: [bhavas]}."""
    return app.js("""() => {
        const template = app.contextMenu.getActiveChartTemplate();
        const found = {};
        for (const { planets } of Object.values(template.getHouseData())) for (const graha of planets || []) {
            const group = app.layer.findOne((n) => n.name() === `aspects-of-${graha.id}`);
            if (!group) continue;
            found[graha.abbr] = group.find((n) => (n.name() || '').startsWith('aspect-head-'))
                .map((n) => template.findHouseAtChartPoint(n.x(), n.y())).sort((a, b) => a - b);
        }
        return found;
    }""")


def pin(app, *abbrs):
    """Pin or unpin Grahas in Canvas Items, which stays open in between."""
    app.page.locator("#items-menu-btn").click()
    for abbr in abbrs:
        app.page.locator(f'#items-modal-body [data-action="toggle-aspect-pin"][data-abbr="{abbr}"]').click()
    app.page.locator("#items-modal-close").click()
    app.settle()


@KINDS
def test_pin_several_grahas(lines, kind):
    app = lines
    app.create_chart(kind)
    for abbr, bhava in (("Sa", 1), ("Ju", 5), ("Ma", 10), ("Mo", 3)):
        app.place(abbr, bhava)
    pin(app, "Sa", "Ju")
    both = {"Sa": aspected("Sa", 1), "Ju": aspected("Ju", 5)}
    assert shown_by(app) == both

    # Selecting another Graha adds its lines for as long as it is selected
    app.js("""() => {
        const template = app.contextMenu.getActiveChartTemplate();
        const { id } = template.getHouseData()[10].planets[0];
        template.selectPlanet(app.contextMenu.findPlanetTextNode(10, id), 10, 'Ma', id);
    }""")
    assert shown_by(app) == {**both, "Ma": aspected("Ma", 10)}
    app.items("clear-selection")
    assert shown_by(app) == both

    pin(app, "Sa")
    assert shown_by(app) == {"Ju": both["Ju"]}


@pytest.mark.desktop
@KINDS
def test_shift_click_pins_and_unpins(app, kind):
    app.create_chart(kind)
    app.place("Sa", 1)
    app.place("Mo", 7)
    app.place("Lg", 4)
    assert app.js("app.options.showAspectLines") is False
    app.page.keyboard.down("Shift")
    app.click(*app.graha_point("Sa"))
    app.click(*app.graha_point("Mo"))
    # Pinning switches the lines on, and does not select
    assert app.js("app.options.showAspectLines") is True
    assert app.selected() is None
    assert shown_by(app) == {"Sa": aspected("Sa", 1), "Mo": aspected("Mo", 7)}
    app.click(*app.graha_point("Sa"))
    assert shown_by(app) == {"Mo": aspected("Mo", 7)}
    # Lagna has no aspects, so Shift-click selects it as usual
    app.click(*app.graha_point("Lg"))
    app.page.keyboard.up("Shift")
    assert app.selected()["type"] == "graha"


@pytest.mark.desktop
def test_pin_from_the_graha_menu(lines):
    app = lines
    app.create_chart("south")
    app.place("Sa", 2)
    app.place("Lg", 8)
    item = app.page.locator('#context-menu [data-action="toggle-aspect-pin"]')
    app.click(*app.graha_point("Sa"), button="right")
    assert item.inner_text().strip() == "Pin Aspect Lines"
    item.click()
    app.items("clear-selection")
    assert shown_by(app) == {"Sa": aspected("Sa", 2)}
    app.click(*app.graha_point("Sa"), button="right")
    assert item.inner_text().strip() == "Unpin Aspect Lines"
    item.click()
    app.items("clear-selection")
    assert shown_by(app) == {}
    app.click(*app.graha_point("Lg"), button="right")
    assert item.count() == 0


@KINDS
def test_pin_all_and_unpin_all(lines, kind):
    app = lines
    app.create_chart(kind)
    places = {"Su": 1, "Mo": 1, "Me": 2, "Ve": 4, "Ma": 7, "Ju": 7, "Sa": 10}
    for abbr, bhava in {**places, "Lg": 1, "AK": 3}.items():
        app.place(abbr, bhava)
    app.items("pin-all-aspects")
    app.page.locator("#items-modal-close").click()
    assert shown_by(app) == {abbr: aspected(abbr, bhava) for abbr, bhava in places.items()}
    app.items("unpin-all-aspects")
    app.page.locator("#items-modal-close").click()
    assert shown_by(app) == {}


MAIN = ["Su", "Mo", "Me", "Ve", "Ma", "Ju", "Sa", "Ra", "Ke"]

DRAW = """(charts) => charts.map(({ places, pins, selected }) => {
    const template = app.contextMenu.getActiveChartTemplate();
    template.clearAllPlanets();
    places.forEach(([abbr, bhava], i) => template.addPlanetToHouse(abbr, bhava, null, `g${i}`, { skipSnapshot: true }));
    template.clearSelectedPlanet();
    CitranaAspects.setPins(pins.map((i) => `g${i}`));
    if (selected !== null) {
        const [abbr, bhava] = places[selected];
        template.selectPlanet(app.contextMenu.findPlanetTextNode(bhava, `g${selected}`), bhava, abbr, `g${selected}`);
    }
    const round = (n) => Math.round(n * 100) / 100;
    return Object.fromEntries(places.map((_, i) => {
        const group = app.layer.findOne((n) => n.name() === `aspects-of-g${i}`);
        const text = app.contextMenu.findPlanetTextNode(places[i][1], `g${i}`);
        const all = (part) => (group ? group.find((n) => (n.name() || '').startsWith(`aspect-${part}-`)) : []);
        return [i, {
            text: [text._textCentre.x, text._textCentre.y, text.width(), text.height()],
            tips: all('head').map((n) => [round(n.x()), round(n.y())]),
            names: all('head').map((n) => Number(n.name().split('-')[2])),
            lands: all('head').map((n) => template.findHouseAtChartPoint(n.x(), n.y())),
            starts: all('line').map((n) => n.points().slice(0, 2)),
            inChart: all('line').every((n) => n.points().every((v, k) => k % 2 || template.findHouseAtChartPoint(v, n.points()[k + 1]) !== undefined)),
        }];
    }));
})"""


def rule(abbr, bhava, places):
    if abbr in ("Ra", "Ke"):
        return [3, 11]
    if abbr == "Mo" and ("Su", walk(bhava, 7)) in [tuple(p) for p in places]:
        return [6, 7, 8]
    return ASPECTS[abbr]


@KINDS
def test_random_charts(lines, kind):
    """150 random charts holding all nine Grahas, with random pins and selections."""
    app = lines
    app.create_chart(kind)
    dice = random.Random(2100)
    charts = []
    for _ in range(150):
        # Few Bhavas in some charts, so that Grahas crowd together
        bhavas = dice.sample(range(1, 13), dice.choice([2, 4, 12]))
        places = [[abbr, dice.choice(bhavas)] for abbr in MAIN]
        pins = dice.sample(range(9), dice.randint(0, 9))
        charts.append({"places": places, "pins": pins, "selected": dice.choice([None, *range(9)])})

    for chart, result in zip(charts, app.js(DRAW, charts)):
        visible = set(chart["pins"]) | ({chart["selected"]} - {None})
        for i, (abbr, bhava) in enumerate(chart["places"]):
            arrows = result[str(i)]
            expected = sorted(walk(bhava, a) for a in rule(abbr, bhava, chart["places"])) if i in visible else []
            assert sorted(arrows["names"]) == expected, (abbr, chart)
            assert arrows["lands"] == arrows["names"], (abbr, chart)  # each really ends in its Bhava
            # All its lines start at one point, right next to its text on one of the four sides
            x, y, width, height = arrows["text"]
            assert len({tuple(start) for start in arrows["starts"]}) == (1 if expected else 0), (abbr, chart)
            for start_x, start_y in arrows["starts"]:
                away = (abs(start_x - x), abs(start_y - y))
                sides = [(width / 2 + 7, 0), (0, height / 2 + 7)]
                assert any(away == pytest.approx(side, abs=0.5) for side in sides), (abbr, chart)


@KINDS
@pytest.mark.parametrize("seed", [1, 2, 3])
def test_two_hundred_random_actions(lines, kind, seed):
    """After every single action, the lines must match a fresh reading of the chart."""
    app = lines
    app.create_chart(kind)
    result = app.js("""async (seed) => {
        // Small repeatable random numbers
        let state = seed;
        const random = (n) => { state = (state * 48271) % 2147483647; return state % n; };
        const aspects = { Su: [7], Mo: [7], Me: [7], Ve: [7], Ma: [4, 7, 8], Ju: [5, 7, 9], Sa: [3, 7, 10] };
        const walk = (start, aspect) => { let at = start; for (let i = 1; i < aspect; i += 1) at = at === 12 ? 1 : at + 1; return at; };
        const chart = () => app.contextMenu.getActiveChartTemplate();
        const placed = () => Object.entries(chart().getHouseData()).flatMap(([h, d]) => (d.planets || []).map((g) => ({ ...g, h: Number(h) })));
        const pick = () => { const all = placed(); return all[random(all.length)]; };
        const text = (g) => app.contextMenu.findPlanetTextNode(g.h, g.id);
        const drop = app.chartTemplates.resolveDropHouse;

        const actions = {
            place() { app.planetSystem.placePlanetInHouse(['Su', 'Mo', 'Me', 'Ve', 'Ma', 'Ju', 'Sa', 'Ra', 'Ke', 'Lg', 'Md'][random(11)], random(12) + 1); },
            select() { const g = pick(); if (g) chart().selectPlanet(text(g), g.h, g.abbr, g.id); },
            pin() { const g = pick(); if (g) CitranaAspects.toggleWithSelection(chart(), g); },
            drag() {
                const g = pick();
                if (!g) return;
                const node = text(g);
                node.fire('dragstart', { evt: {} });
                for (let i = 0; i < 3; i += 1) { const over = random(13) || null; app.chartTemplates.resolveDropHouse = () => over; node.fire('dragmove', { evt: {} }); }
                node.fire('dragend', { evt: {} });
                app.chartTemplates.resolveDropHouse = drop;
            },
            remove() { const g = pick(); if (g) chart().removePlanetFromHouseById(g.h, g.id); },
            clear() { app.contextMenu.clearHousePlanets(random(12) + 1); },
            lagna() { app.chartTemplates.setLagnaHouse(random(12) + 1); },
            undo() { app.undo(); if (!app.chartTemplates.currentChartType) app.redo(); },
            redo() { app.redo(); },
            zoom() { app.zoomLocked = false; random(2) ? app.zoomIn() : app.zoomToFit(); },
            choose() { app.setAspectChoice('rahuKetuAspects', [3, 5, 7, 9, 11, 12].filter(() => random(2))); app.setAspectChoice('maandiAspects', [2, 7, 12].filter(() => random(2))); },
            off() { app.setShowAspectLines(false); app.setShowAspectLines(true); },
            unselect() { app.clearCanvasSelection(); },
        };
        const often = ['place', 'place', 'place', 'select', 'select', 'pin', 'pin', 'drag', 'drag', 'drag', 'undo', 'redo'];
        const names = [...often, ...Object.keys(actions)];

        const log = [];
        for (let step = 0; step < 200; step += 1) {
            const name = names[random(names.length)];
            log.push(name);
            actions[name]();
            const all = placed();
            const selected = chart().selectedPlanet;
            for (const g of all) {
                const rule = g.abbr === 'Ra' || g.abbr === 'Ke' ? app.options.rahuKetuAspects
                    : g.abbr === 'Md' ? app.options.maandiAspects
                    : g.abbr === 'Mo' && all.some((o) => o.abbr === 'Su' && o.h === walk(g.h, 7)) ? [6, 7, 8]
                    : aspects[g.abbr] || [];
                const up = CitranaAspects.isPinned(g.id) || selected?.id === g.id;
                const wanted = up ? rule.map((a) => walk(g.h, a)).sort((a, b) => a - b) : [];
                const groups = app.layer.find((n) => n.name() === `aspects-of-${g.id}`);
                const heads = groups.flatMap((group) => group.find((n) => (n.name() || '').startsWith('aspect-head-')));
                const got = heads.map((n) => chart().findHouseAtChartPoint(n.x(), n.y())).sort((a, b) => a - b);
                if (String(got) !== String(wanted)) return { step, graha: g.abbr, bhava: g.h, got, wanted, log: log.slice(-6) };
            }
            // Nothing left over: no lines of removed Grahas, one outline at most
            const lines = app.layer.find((n) => (n.name() || '').startsWith('aspects-of-')).map((n) => n.name().slice(11));
            const known = new Set(all.map((g) => g.id));
            const outlines = app.layer.find((n) => n.name() === 'selection-pill').length;
            if (lines.some((id) => !known.has(id)) || outlines !== (selected ? 1 : 0)) return { step, lines, outlines, log: log.slice(-6) };
        }
        return { done: log.length };
    }""", seed)
    assert result == {"done": 200}


@KINDS
def test_an_arrow_never_moves_because_of_another(lines, kind):
    """Whatever else is pinned or selected, and in any order, each arrow stays exactly in place."""
    app = lines
    app.create_chart(kind)
    dice = random.Random(77)
    for _ in range(12):
        bhavas = dice.sample(range(1, 13), dice.choice([1, 3, 12]))
        places = [[abbr, dice.choice(bhavas)] for abbr in MAIN]
        chart = {"places": places, "pins": list(range(9)), "selected": None}
        views = [chart, {**chart, "pins": list(range(8, -1, -1)), "selected": 4}]
        views += [{**chart, "pins": [], "selected": i} for i in range(9)]
        everything, reverse, *alone = app.js(DRAW, views)
        for i in map(str, range(9)):
            assert reverse[i]["tips"] == everything[i]["tips"]
            assert alone[int(i)][i]["tips"] == everything[i]["tips"]
            assert alone[int(i)][i]["starts"] == everything[i]["starts"]


@KINDS
def test_arrowheads_stay_apart(lines, kind):
    """In ordinary charts, with all nine Grahas pinned, no arrowhead covers another."""
    app = lines
    app.create_chart(kind)
    dice = random.Random(5)
    charts = [{"places": [[abbr, dice.randint(1, 12)] for abbr in MAIN], "pins": list(range(9)), "selected": None} for _ in range(80)]
    for chart, result in zip(charts, app.js(DRAW, charts)):
        tips = [tip for graha in result.values() for tip in graha["tips"]]
        gaps = [((ax - bx) ** 2 + (ay - by) ** 2) ** 0.5 for i, (ax, ay) in enumerate(tips) for bx, by in tips[i + 1:]]
        assert min(gaps) > 10, chart


@KINDS
@pytest.mark.parametrize("count", range(1, 8))
def test_shared_bhava_is_divided_equally(lines, kind, count):
    """Up to seven Grahas aspecting one Bhava: equal bands that cover it without mixing."""
    app = lines
    app.create_chart(kind)
    # From every Bhava in turn, so that all shapes are divided: squares, diamonds, and triangles
    for source in range(1, 13):
        target = walk(source, 7)
        bands = app.js("""([abbrs, source, target]) => {
            const template = app.contextMenu.getActiveChartTemplate();
            template.clearAllPlanets();
            abbrs.forEach((abbr, i) => {
                template.addPlanetToHouse(abbr, source, null, `g${i}`);
                template.getHouseData()[source].planets[i].color = `#00000${i + 1}`;
            });
            CitranaAspects.setPins(abbrs.map((_, i) => `g${i}`));
            const area = (p) => Math.abs(p.reduce((sum, v, i) => (i % 2 ? sum : sum + v * p[(i + 3) % p.length] - p[(i + 2) % p.length] * p[i + 1]), 0)) / 2;
            const house = template.getHouseData()[target];
            return {
                whole: house.points ? area(house.points) : house.width * house.height,
                height: house.points ? Math.max(...house.points.filter((_, i) => i % 2)) - Math.min(...house.points.filter((_, i) => i % 2)) : house.height,
                bands: app.layer.find((n) => n.name() === `aspect-tint-${target}`).map((n) => {
                    const xs = n.points().filter((_, i) => i % 2 === 0);
                    const middle = n.points().reduce((c, v, i) => { c[i % 2] += v / (n.points().length / 2); return c; }, [0, 0]);
                    return { color: n.fill(), area: area(n.points()), left: Math.min(...xs), right: Math.max(...xs), inside: template.findHouseAtChartPoint(...middle) };
                }),
                tips: app.layer.find((n) => n.name() === `aspect-head-${target}`).sort((a, b) => a.x() - b.x()).map((n) => n.fill()),
            };
        }""", [list(ASPECTS)[:count], source, target])
        parts = bands["bands"]
        assert len({band["color"] for band in parts}) == len(parts) == count
        assert all(band["inside"] == target for band in parts)
        # Equal shares that together fill the Bhava, apart from the hairlines between them
        for band in parts:
            assert band["area"] == pytest.approx(bands["whole"] / count, abs=2 * bands["height"] + 0.01)
        assert sum(band["area"] for band in parts) >= bands["whole"] - 2 * bands["height"] * (count - 1) - 1
        # Side by side, never on top of each other, in the same order as the arrowheads
        assert all(a["right"] < b["left"] for a, b in zip(parts, parts[1:]))
        assert [band["color"] for band in parts] == bands["tips"]


@pytest.mark.desktop
@KINDS
def test_shift_click_keeps_the_first_graha(lines, kind):
    """Click one, then Shift-click others: all of them count, at full strength."""
    app = lines
    app.create_chart(kind)
    for abbr in ("Su", "Me", "Sa"):
        app.place(abbr, 1)
    app.click(*app.graha_point("Me"))
    app.page.keyboard.down("Shift")
    app.click(*app.graha_point("Su"))
    app.click(*app.graha_point("Sa"))
    app.page.keyboard.up("Shift")
    everyone = {"Su": [7], "Me": [7], "Sa": aspected("Sa", 1)}
    assert shown_by(app) == everyone
    assert app.js("app.layer.find((n) => (n.name() || '').startsWith('aspects-of-')).every((n) => n.opacity() === 1)")
    app.click(1250, 700)
    assert shown_by(app) == everyone


@KINDS
def test_arrows_do_not_cover_each_other(lines, kind):
    """Three Grahas together, and one opposite, all aspecting back and forth."""
    app = lines
    app.create_chart(kind)
    for abbr, bhava in (("Sa", 1), ("Ju", 1), ("Su", 1), ("Ma", 7), ("Mo", 7)):
        app.place(abbr, bhava)
    app.js("CitranaAspects.pinAll()")
    tips = app.js("app.layer.find((n) => (n.name() || '').startsWith('aspect-head-')).map((n) => [n.x(), n.y()])")
    assert len(tips) == 3 + 3 + 1 + 3 + 3  # the Moon is full, opposite the Sun
    gaps = [((ax - bx) ** 2 + (ay - by) ** 2) ** 0.5 for i, (ax, ay) in enumerate(tips) for bx, by in tips[i + 1:]]
    assert min(gaps) > 13


@KINDS
def test_pins_follow_moves_undo_and_lagna(lines, kind):
    app = lines
    app.create_chart(kind)
    app.place("Sa", 1)
    app.place("Mo", 5)
    pin(app, "Sa")
    steps = app.js("app.history.entries.length")

    # Dragging another Graha leaves the pinned lines up; dragging the pinned one moves them
    app.swipe(app.graha_point("Mo"), app.bhava_point(6))
    assert shown_by(app) == {"Sa": aspected("Sa", 1), "Mo": aspected("Mo", 6)}
    app.swipe(app.graha_point("Sa"), app.bhava_point(4))
    assert shown_by(app)["Sa"] == aspected("Sa", 4)
    assert app.js("app.history.entries.length") == steps + 2  # the two moves, not the pin

    app.undo()
    assert shown_by(app) == {"Sa": aspected("Sa", 1)}
    app.items("set-lagna", '[data-house="3"]')
    bhava = app.grahas()["Sa"]["bhava"]
    assert shown_by(app) == {"Sa": aspected("Sa", bhava)}

    # Deleting removes the lines, and bringing the Graha back restores them
    app.items("clear-house", f'[data-house="{bhava}"]')
    assert shown_by(app) == {}
    app.undo()
    assert shown_by(app) == {"Sa": aspected("Sa", bhava)}


def test_option_hides_pinned_lines_without_losing_them(lines):
    app = lines
    app.create_chart("south")
    app.place("Sa", 1)
    pin(app, "Sa")
    app.js("app.setShowAspectLines(false)")
    assert shown_by(app) == {}
    app.js("app.setShowAspectLines(true)")
    assert shown_by(app) == {"Sa": aspected("Sa", 1)}


def test_pins_are_saved_in_sessions(lines, tmp_path):
    app = lines
    app.create_chart("north")
    app.place("Sa", 1)
    app.place("Ju", 5)
    app.place("Mo", 9)
    pin(app, "Sa", "Ju")
    path = tmp_path / "pins.citrana.json"
    app.download("#save-session-btn").save_as(path)
    app.reload()
    app.open_session(path)
    app.page.wait_for_function("app.chartTemplates.currentChartType && !app.isSessionBusy")
    app.settle()
    assert shown_by(app) == {"Sa": aspected("Sa", 1), "Ju": aspected("Ju", 5)}

    # Opening a session without pins clears them
    from test_old_sessions import FILES
    app.open_session(FILES / "north-2.0.0.citrana.json")
    app.confirm()
    app.page.wait_for_function("!app.isSessionBusy && app.chartTemplates.getChartData().lagnaHouse === 4")
    assert app.js("CitranaAspects.getPins()") == []
    assert shown_by(app) == {}

    data = json.loads(path.read_text())
    data["pinnedAspects"] = ['"><img src=x>']
    path.write_text(json.dumps(data))
    app.open_session(path)
    app.page.locator("#confirmation-modal.confirmation-modal--alert.active").wait_for()
