"""Saved work must keep opening. The files in tests/files were saved by the version in their name.

When you release a version that changes what sessions contain, save new ones and add them.
"""
import json
from pathlib import Path

import pytest

FILES = Path(__file__).parent / "files"


def open_file(app, path):
    app.open_session(path)
    app.page.wait_for_function("app.chartTemplates.currentChartType && !app.isSessionBusy")
    app.settle()


@pytest.mark.parametrize("path", sorted(FILES.glob("*.citrana.json")), ids=lambda path: path.name.split(".citrana")[0])
def test_open_saved_file(app, path):
    saved = json.loads(path.read_text())
    open_file(app, path)

    data = app.js("app.captureHistoryState()")
    data["chartData"].pop("origin", None)  # not in files from before 2.1.0
    assert data["chartData"] == saved["chartData"]
    assert app.drawings() == ["arrow", "heading", "line", "pen", "text"]
    assert app.js("app.getDrawingShapes().find((s) => s.name() === 'drawing-text').text()") == "Old note"

    # The restored annotations still work
    for tool in ("arrow", "line", "pen"):
        app.js("(tool) => app.drawingTools.selectShape(app.layer.findOne((n) => n.name() === 'drawing-' + tool))", tool)
        assert app.selected()["type"] == "annotation"


def write(tmp_path, chart, drawings=()):
    path = tmp_path / "old.citrana.json"
    path.write_text(json.dumps({
        "format": "citrana-session", "version": 1, "drawingData": list(drawings),
        "chartData": {"chartType": "south-indian", "lagnaHouse": 1, "planetsByHouse": {}, **chart},
        "options": {"northHideIndicators": False, "southHideIndicators": False, "saveChartOnly": False},
    }))
    return path


@pytest.mark.parametrize("kind", ["south", "north"])
def test_old_retrograde_mark_becomes_an_underline(app, tmp_path, kind):
    graha = {"abbr": "Sa", "label": "Saᵣ", "id": "a1", "color": "#0000ff", "rashiNumber": 1}
    open_file(app, write(tmp_path, {"chartType": f"{kind}-indian", "planetsByHouse": {"1": [graha]}}))
    saturn = app.grahas()["Sa"]
    assert (saturn["label"], saturn["retrograde"]) == ("Sa", True)


def test_old_arrows_are_converted(app, tmp_path):
    arrow = {"className": "Arrow", "attrs": {
        "name": "drawing-arrow", "points": [500, 200, 650, 260], "stroke": "#00ff00", "fill": "#00ff00",
        "strokeWidth": 3, "pointerLength": 10, "pointerWidth": 10,
    }}
    open_file(app, write(tmp_path, {}, [arrow]))
    assert app.drawings() == ["arrow"]
    assert app.js("CitranaArrow.getAnchors(app.getDrawingShapes()[0])") == [500, 200, 650, 260]
    assert app.js("app.getDrawingShapes()[0].fill()").lower() == "#00ff00"


def test_old_handwriting_font_is_recognised(app, tmp_path):
    text = {"className": "Text", "attrs": {
        "name": "drawing-text", "x": 300, "y": 200, "text": "Note", "fontSize": 16, "fontFamily": "Caveat Brush, cursive",
    }}
    open_file(app, write(tmp_path, {}, [text]))
    assert app.js("CitranaAnnotationFonts.isHandwritten(app.getDrawingShapes()[0])")
