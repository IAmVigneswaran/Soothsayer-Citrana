"""Hold Shift to snap arrows and lines to every 15 degrees."""
import math

import pytest

pytestmark = pytest.mark.desktop
TOOLS = pytest.mark.parametrize("tool", ["arrow", "line"])
ENDS = """() => {
    const shape = app.getDrawingShapes()[0];
    const points = CitranaArrow.isArrow(shape) ? CitranaArrow.getAnchors(shape) : shape.points();
    return points.slice(0, 4).map((value, i) => value + (i % 2 ? shape.y() : shape.x()));
}"""


def angle_and_length(app):
    x1, y1, x2, y2 = app.js(ENDS)
    return math.degrees(math.atan2(y2 - y1, x2 - x1)), math.hypot(x2 - x1, y2 - y1)


def near(value):
    return pytest.approx(value, abs=0.05)


def start(app, tool):
    """Press the mouse at (600, 400) with a drawing tool."""
    app.use(tool)
    app.page.mouse.move(600, 400)
    app.page.mouse.down()


@TOOLS
@pytest.mark.parametrize("to, angle", [
    ((800, 410), 0), ((800, 440), 15), ((780, 570), 45), ((610, 600), 90), ((400, 395), 180), ((500, 230), -120),
])
def test_snaps_while_drawing(app, tool, to, angle):
    start(app, tool)
    app.page.keyboard.down("Shift")
    app.page.mouse.move(*to, steps=4)
    app.page.mouse.up()
    app.page.keyboard.up("Shift")
    app.settle()
    drawn, length = angle_and_length(app)
    assert abs(drawn) == near(180) if angle == 180 else drawn == near(angle)
    assert length == pytest.approx(math.dist((600, 400), to), abs=1)  # only the angle changes


@TOOLS
def test_shift_works_at_once_while_the_mouse_is_still(app, tool):
    start(app, tool)
    app.page.mouse.move(800, 440, steps=4)
    free = angle_and_length(app)[0]
    assert free == near(math.degrees(math.atan2(40, 200)))
    app.page.keyboard.down("Shift")
    assert angle_and_length(app)[0] == near(15)
    app.page.keyboard.up("Shift")
    assert angle_and_length(app)[0] == near(free)
    app.page.mouse.up()
    app.page.keyboard.press("Shift")  # finished: nothing moves any more
    assert angle_and_length(app)[0] == near(free)


@TOOLS
@pytest.mark.parametrize("end", ["start", "end"])
@pytest.mark.parametrize("zoom", [1, 1.6])
def test_end_handles_snap(app, tool, end, zoom):
    start(app, tool)
    app.page.mouse.move(700, 460, steps=4)
    app.page.mouse.up()
    app.js("(zoom) => { app.stage.scale({ x: zoom, y: zoom }); app.stage.position({ x: -300, y: -200 }); }", zoom)
    app.js("app.drawingTools.selectShape(app.getDrawingShapes()[0])")
    app.settle()
    before = app.js(ENDS)
    handle = app.js("(end) => app.drawingTools.controlPoints[`${end}Point`].absolutePosition()", end)
    mouse = app.page.mouse
    mouse.move(handle["x"], handle["y"])
    mouse.down()
    mouse.move(handle["x"] + 40, handle["y"] - 37, steps=4)
    free = angle_and_length(app)[0]
    assert abs(free / 15 - round(free / 15)) > 0.05
    app.page.keyboard.down("Shift")
    snapped = angle_and_length(app)[0]
    assert snapped == near(round(free / 15) * 15)
    mouse.move(handle["x"] + 44, handle["y"] - 35)
    mouse.up()
    app.page.keyboard.up("Shift")
    app.settle()
    after = app.js(ENDS)
    angle = angle_and_length(app)[0]
    assert angle == near(round(angle / 15) * 15)
    fixed = slice(2, 4) if end == "start" else slice(0, 2)
    assert after[fixed] == pytest.approx(before[fixed], abs=0.01)
    # The handle sits on the end, and one undo brings the old place back
    place = app.js("(end) => app.drawingTools.controlPoints[`${end}Point`].position()", end)
    moved = after[:2] if end == "start" else after[2:]
    assert [place["x"], place["y"]] == pytest.approx(moved, abs=0.1)
    app.undo()
    assert app.js(ENDS) == pytest.approx(before, abs=0.01)


def test_other_tools_do_not_snap(app):
    app.use("pen")
    app.page.keyboard.down("Shift")
    app.drag((600, 400), (700, 420), (720, 500))
    app.page.keyboard.up("Shift")
    assert app.drawings() == ["pen"]
    app.use("select")
    box = app.box("pen")
    app.page.keyboard.down("Shift")
    app.drag(app.middle("pen"), (app.middle("pen")[0] + 50, app.middle("pen")[1] + 7))
    app.page.keyboard.up("Shift")
    assert app.box("pen") != pytest.approx(box, abs=1)


def test_shift_is_forgotten_when_the_window_loses_the_keyboard(app):
    start(app, "line")
    app.page.keyboard.down("Shift")
    app.page.mouse.move(800, 440, steps=2)
    app.js("window.dispatchEvent(new Event('blur'))")
    assert angle_and_length(app)[0] == near(math.degrees(math.atan2(40, 200)))
    app.page.keyboard.up("Shift")
    app.page.mouse.up()
