"""The skill in skills/citrana-session: what it makes must open in Citrana, exactly as asked."""
import importlib.util
import json

import pytest

from conftest import ROOT

SKILL = ROOT / "skills" / "citrana-session"
LAGNA = 4
CHART = "Ju=Cancer, Mo=4, Sa=Tula 20 R, Ra=Sagittarius, Ma=Capricorn, Su=Pisces, Ve=Pisces, Me=Aries, Ke=Gemini, Md=Leo"
RASHIS = {"Ju": 4, "Mo": 4, "Sa": 7, "Ra": 9, "Ma": 10, "Su": 12, "Ve": 12, "Me": 1, "Ke": 3, "Md": 5}

if not SKILL.exists():
    pytest.skip("the minified site has no skills", allow_module_level=True)

spec = importlib.util.spec_from_file_location("session", SKILL / "session.py")
skill = importlib.util.module_from_spec(spec)
spec.loader.exec_module(skill)


def open_it(app, session):
    app.open_session({"name": "t.citrana.json", "mimeType": "application/json", "buffer": json.dumps(session).encode()})
    app.page.wait_for_function("(type) => app.chartTemplates.currentChartType === type && !app.isSessionBusy", arg=session["chartData"]["chartType"])
    app.settle()


def on_the_chart(app):
    return app.js("""() => {
        const template = app.chartTemplates.getActiveTemplate();
        const isNorth = app.chartTemplates.currentChartType === 'north-indian';
        return Object.entries(template.getHouseData()).flatMap(([house, { planets }]) => planets.map((graha) => ({
            abbr: graha.abbr,
            label: graha.label,
            rashi: isNorth ? template.getRashiNumberForHouse(Number(house)) : Number(house),
            bhava: template.getBhavaNumberForHouse(Number(house)),
            retrograde: graha.retrograde,
            color: graha.color,
            libraryColor: app.planetSystem.getPlanetInfo(graha.abbr)?.color
        })));
    }""")


def test_the_skill_knows_every_graha(app):
    pages = app.js("CitranaGrahaData.PAGES")
    english = {abbr for page in (0, 1, 4) for abbr in pages[page]} - {"Cu"}
    assert {*skill.GRAHAS, *skill.OTHERS} == english
    for abbr, (tamil, hindi, color) in skill.GRAHAS.items():
        assert pages[0][abbr]["color"] == pages[2][tamil]["color"] == pages[3][hindi]["color"] == color
        aspects = app.js("(names) => names.map((name) => CitranaAspects.GRAHAS[name] ?? null)", [abbr, tamil, hindi])
        assert len(set(aspects)) == 1 and (aspects[0] is None) == (abbr not in skill.WITH_ASPECTS)


@pytest.mark.parametrize("language", ["english", "tamil", "hindi"])
@pytest.mark.parametrize("chart", ["north", "south"])
def test_charts_open_as_asked(app, chart, language):
    grahas = skill.read_grahas(CHART)
    open_it(app, skill.make(chart, LAGNA, grahas, "Sri Ram\nD1", language, pins=["Ma", "Sa"]))
    column = skill.LANGUAGES[language]
    names = {abbr: abbr if column is None else skill.GRAHAS[abbr][column] for abbr in RASHIS}
    placed = {graha["abbr"]: graha for graha in on_the_chart(app)}
    assert {name: graha["rashi"] for name, graha in placed.items()} == {names[abbr]: rashi for abbr, rashi in RASHIS.items()}
    for graha in placed.values():
        assert graha["bhava"] == (graha["rashi"] - LAGNA) % 12 + 1
        assert graha["color"] == graha["libraryColor"]
        assert graha["retrograde"] is (graha["abbr"] == names["Sa"])
    assert placed[names["Sa"]]["label"] == f"{names['Sa']}-20"
    assert app.js("CitranaAspects.getPins().length") == 2
    assert app.js("app.layer.find((node) => (node.name() || '').startsWith('aspect-head-')).length") == 6

    if chart == "south":
        assert app.js("app.chartTemplates.getActiveTemplate().getLabel().text()") == "Sri Ram\nD1"
    else:
        # The title is above the chart, in the middle. Without Arial Black, as on Linux, it is narrower
        # than the script expects, and so a little to the left
        middle, bottom = app.js("""() => {
            const heading = app.getDrawingShapes()[0];
            return [heading.x() + heading.width() / 2, heading.y() + heading.height()];
        }""")
        assert middle == pytest.approx(239.3, abs=10) and bottom == pytest.approx(-6.8, abs=1)


@pytest.mark.parametrize("file", sorted((SKILL / "examples").glob("*.json")), ids=lambda file: file.name.split(".")[0])
def test_examples_open(app, file):
    session = json.loads(file.read_text(encoding="utf-8"))
    assert skill.find_errors(session) == []
    open_it(app, session)
    count = sum(map(len, session["chartData"]["planetsByHouse"].values()))
    assert len(on_the_chart(app)) == count == 9
    assert len(app.drawings()) == len(session["drawingData"])


@pytest.mark.parametrize("size", [(1280, 800), (1920, 1080)])
@pytest.mark.parametrize("kind", ["north", "south"])
def test_notes_in_the_examples_point_at_jupiter(app, kind, size):
    app.page.set_viewport_size({"width": size[0], "height": size[1]})
    open_it(app, json.loads((SKILL / "examples" / f"annotations-{kind}-indian.citrana.json").read_text(encoding="utf-8")))
    away = app.js("""() => {
        const jupiter = app.layer.findOne((node) => node._planetId && node.text?.() === 'Ju').getClientRect();
        const circle = app.getDrawingShapes().find((shape) => shape.name() === 'drawing-pen');
        const box = circle.boundingBox.getClientRect();
        return [box.x + box.width / 2 - jupiter.x - jupiter.width / 2, box.y + box.height / 2 - jupiter.y - jupiter.height / 2];
    }""")
    assert away == pytest.approx([0, 0], abs=8)


def test_the_example_in_the_instructions_opens(app):
    text = (SKILL / "SKILL.md").read_text(encoding="utf-8")
    session = json.loads(text.split("```json\n")[1].split("```")[0])
    assert skill.find_errors(session) == []
    open_it(app, session)
    assert {graha["abbr"]: graha["bhava"] for graha in on_the_chart(app)} == {"Ju": 1, "Sa": 4}


@pytest.mark.parametrize("path, value", [
    (["format"], "other"), (["version"], 2), (["chartData", "chartType"], "west-indian"), (["chartData", "lagnaHouse"], 13),
    (["chartData", "planetsByHouse", "13"], []), (["chartData", "planetsByHouse", "1"], "Su"),
    (["chartData", "planetsByHouse", "1", 0, "abbr"], ""), (["chartData", "planetsByHouse", "1", 0, "id"], "a b"),
    (["chartData", "planetsByHouse", "1", 0, "rashiNumber"], 13), (["options", "saveChartOnly"], "no"),
    (["chartData", "origin"], {"x": 1}), (["options", "zoomStep"], "huge"), (["drawingData"], [{"className": "Circle", "attrs": {"name": "drawing-x"}}]),
])
def test_the_checker_agrees_with_citrana(app, path, value):
    """Everything Citrana refuses, the script must refuse as well."""
    session = skill.make("north", LAGNA, skill.read_grahas(CHART), "Title")
    is_refused = "(session) => { try { CitranaSession.validate(session); return false; } catch { return true; } }"
    assert skill.find_errors(session) == [] and not app.js(is_refused, session)
    part = session
    for key in path[:-1]:
        part = part[key]
    part[path[-1]] = value
    assert app.js(is_refused, session)
    assert skill.find_errors(session) != []


@pytest.mark.parametrize("text", ["Xx=1", "Su=13", "Su Leo", "Su=Leo 30", "kl=1", ""])
def test_unclear_grahas_are_refused(text):
    with pytest.raises(skill.Problem):
        skill.read_grahas(text)


def test_doubts_are_reported():
    doubts = " ".join(skill.find_doubts(skill.read_grahas("Ra=1, Ke=2, Su=3, Su=4")))
    assert "not opposite" in doubts and "Su is there 2 times" in doubts and "Mo Ma Me Ju Ve Sa" in doubts
