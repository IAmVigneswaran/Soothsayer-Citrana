import json

import pytest

ALERT = "#confirmation-modal.confirmation-modal--alert.active"


def session(**chart):
    chart = {"chartType": "south-indian", "lagnaHouse": 1, "planetsByHouse": {}, **chart}
    options = {"northHideIndicators": False, "southHideIndicators": False, "saveChartOnly": False}
    return {"format": "citrana-session", "version": 1, "chartData": chart, "drawingData": [], "options": options}


@pytest.fixture
def save_file(tmp_path):
    def save(data):
        path = tmp_path / "test.citrana.json"
        path.write_text(json.dumps(data))
        return path
    return save


@pytest.mark.parametrize("kind", ["south", "north"])
def test_save_and_open_restores_everything(app, tmp_path, kind):
    app.create_chart(kind)
    app.place("Su", 1)
    app.place("Mo", 6)
    app.js("""() => {
        const template = app.contextMenu.getActiveChartTemplate();
        template.getHouseData()[1].planets[0].color = '#123456';
        template.updatePlanetsInHouse(1);
    }""")
    app.swipe(app.graha_point("Mo"), app.bhava_point(8))
    for down, tool in enumerate(("arrow", "line", "pen")):
        app.draw(tool, *app.canvas_spot(down=down * 60))
    grahas = app.grahas()
    assert grahas["Mo"]["bhava"] == 8

    download = app.download("#save-session-btn")
    assert download.suggested_filename.endswith(".citrana.json")
    path = tmp_path / "saved.citrana.json"
    download.save_as(path)

    app.page.reload()
    app.page.wait_for_function("window.app?.chartTemplates")
    assert app.chart is None
    app.open_session(path)
    app.page.wait_for_function("app.chartTemplates.currentChartType && !app.isSessionBusy")
    assert app.chart == f"{kind}-indian"
    assert app.grahas() == grahas
    assert app.drawings() == ["arrow", "line", "pen"]


@pytest.mark.parametrize("data", [
    pytest.param({"format": "something-else"}, id="not-a-session"),
    pytest.param(session(chartType="round"), id="unknown-chart"),
    pytest.param(session(planetsByHouse={"1": "abc"}), id="grahas-not-a-list"),
    pytest.param(session(planetsByHouse={"1": [None]}), id="empty-graha"),
    pytest.param(session(planetsByHouse={"1": [{"abbr": "Su", "label": 5}]}), id="label-not-text"),
    pytest.param({**session(), "drawingData": [{"className": "Image"}]}, id="unknown-drawing"),
])
def test_damaged_session_is_refused(app, save_file, data):
    app.create_chart("north")
    app.open_session(save_file(data))
    app.page.locator(ALERT).wait_for()
    # The current chart is untouched
    assert app.chart == "north-indian"


def test_session_cannot_run_code(app, save_file):
    attack = '"><img src=x onerror="window.hacked = true">'
    app.open_session(save_file(session(planetsByHouse={"1": [{"abbr": "Su", "label": attack, "id": attack}]})))
    app.page.wait_for_timeout(300)
    app.page.keyboard.press("Escape")
    # Even if such data got in, the panel must show it as plain text
    app.js("""(attack) => {
        app.chartTemplates.createSouthIndianChart();
        app.chartTemplates.southIndianTemplate.addPlanetToHouse('Su', 1, attack, attack);
        app.itemsMenu.open();
    }""", attack)
    app.page.wait_for_timeout(300)
    assert app.js("window.hacked") is None


@pytest.mark.parametrize("chart_only", [False, True], ids=["full", "chart-only"])
def test_export_png(app, tmp_path, chart_only):
    app.create_chart("south")
    app.js("(on) => app.setSaveChartOnly(on)", chart_only)
    download = app.download("#export-btn")
    assert download.suggested_filename.endswith(".png")
    path = tmp_path / "chart.png"
    download.save_as(path)
    assert path.read_bytes().startswith(b"\x89PNG")
    assert path.stat().st_size > 5000
