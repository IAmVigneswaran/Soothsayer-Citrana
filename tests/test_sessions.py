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

    app.reload()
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


# --- Annotations stay where they were drawn, whatever the size of the window ---

AWAY = """() => {
    const graha = app.layer.findOne((node) => node._planetId && node._textCentre);
    const line = app.getDrawingShapes()[0];
    const [x, y] = line.points();
    return [line.x() + x - graha._textCentre.x, line.y() + y - graha._textCentre.y];
}"""


def draw_from_graha(app, kind):
    """A line that starts exactly on a Graha."""
    app.create_chart(kind)
    app.place("Ju", 4)
    x, y = app.graha_point("Ju")
    app.js("""([x, y]) => {
        const place = (left, top) => {
            app.stage.setPointersPositions({ clientX: left, clientY: top });
            return app.drawingTools.getPrecisePositionFromKonva();
        };
        app.drawingTools.startDrawing(place(x, y), 'line');
        app.drawingTools.draw(place(x + 60, y + 40), 'line');
        app.drawingTools.stopDrawing();
    }""", [x, y])
    app.settle()


@pytest.mark.parametrize("size", [(1920, 1080), (900, 700), (390, 700)])
@pytest.mark.parametrize("kind", ["south", "north"])
def test_annotations_stay_in_place_on_another_screen(app, kind, size):
    draw_from_graha(app, kind)
    before = app.js(AWAY)
    session = app.js("JSON.stringify(CitranaSession.capture(app))")
    app.js("app.clearChart()")
    app.page.set_viewport_size({"width": size[0], "height": size[1]})
    app.settle()
    app.open_session({"name": "t.citrana.json", "mimeType": "application/json", "buffer": session.encode()})
    app.page.wait_for_function("app.chartTemplates.currentChartType && !app.isSessionBusy")
    app.settle()
    assert app.js(AWAY) == pytest.approx(before, abs=0.01)
    # In the middle of the screen, as always
    left, width = app.js("""() => {
        const rect = app.chartTemplates.getExportCropRect();
        return [rect.x, rect.width];
    }""")
    assert left + width / 2 == pytest.approx(size[0] / 2, abs=2)


@pytest.mark.parametrize("kind", ["south", "north"])
def test_annotations_stay_in_place_after_a_resize_and_undo(app, kind):
    draw_from_graha(app, kind)
    before = app.js(AWAY)
    place = app.js("app.chartTemplates.getExportCropRect()")
    app.page.set_viewport_size({"width": 1200, "height": 680})
    app.settle()
    app.place("Mo", 7)
    app.undo()
    assert app.js(AWAY) == pytest.approx(before, abs=0.01)
    after = app.js("app.chartTemplates.getExportCropRect()")
    assert [after["x"], after["y"]] == pytest.approx([place["x"], place["y"]], abs=0.5)  # and nothing jumps


def test_south_files_from_before_still_open_in_the_middle(app):
    """They do not say where the chart was, so it is placed for this window, as it always was."""
    app.create_chart("south")
    session = app.js("CitranaSession.capture(app)")
    middle = app.js("app.chartTemplates.getActiveTemplate().origin")
    del session["chartData"]["origin"]
    app.js("app.clearChart()")
    app.open_session({"name": "t.citrana.json", "mimeType": "application/json", "buffer": json.dumps(session).encode()})
    app.page.wait_for_function("app.chartTemplates.currentChartType && !app.isSessionBusy")
    assert app.js("app.chartTemplates.getActiveTemplate().origin") == middle


@pytest.mark.parametrize("origin", ["left", [1, 2], {"x": 1}, {"x": "1", "y": 2}, {"x": None, "y": 2}])
def test_a_damaged_place_is_refused(app, origin):
    app.create_chart("south")
    session = app.js("CitranaSession.capture(app)")
    session["chartData"]["origin"] = origin
    assert app.js("(session) => { try { CitranaSession.validate(session); return false; } catch { return true; } }", session)
