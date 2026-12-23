import pytest

@pytest.fixture
def start_end(app):
    return app.canvas_spot()


@pytest.mark.parametrize("tool", ["arrow", "line", "pen"])
def test_draw_undo_redo(app, start_end, tool):
    app.draw(tool, *start_end)
    assert app.drawings() == [tool]
    assert app.tool == ("pen" if tool == "pen" else "select")

    app.undo()
    assert app.drawings() == []
    app.redo()
    assert app.drawings() == [tool]


@pytest.mark.parametrize("restored", [False, True], ids=["new", "after-undo"])
@pytest.mark.parametrize("tool", ["arrow", "line", "pen"])
def test_move_by_dragging_the_body(app, start_end, tool, restored):
    app.draw(tool, *start_end)
    app.use("select")
    if restored:
        app.draw("line", *app.canvas_spot(down=120))
        app.undo()
        app.use("select")
    before = app.box(tool)

    x, y = app.middle(tool)
    app.swipe((x, y), (x + 40, y + 60))
    after = app.box(tool)
    assert after["x"] - before["x"] == pytest.approx(40, abs=1)
    assert after["y"] - before["y"] == pytest.approx(60, abs=1)
    assert after["width"] == pytest.approx(before["width"], abs=1)
    # The end of a drag is not a click
    assert not app.js("app.drawingTools.editUI.isVisible")

    app.undo()
    assert app.box(tool)["x"] == pytest.approx(before["x"], abs=1)


@pytest.mark.desktop
@pytest.mark.parametrize("tool", ["arrow", "line"])
def test_handle_moves_only_its_own_end(app, start_end, tool):
    app.draw(tool, *start_end)
    app.click(*app.middle(tool))
    ends = """() => {
        const { startPoint, endPoint } = app.drawingTools.controlPoints;
        return [startPoint, endPoint].map((p) => [p.absolutePosition().x, p.absolutePosition().y]);
    }"""
    start, end = app.js(ends)
    app.drag(end, (end[0] + 50, end[1] + 30))
    new_start, new_end = app.js(ends)
    assert new_start == pytest.approx(start, abs=1)
    assert new_end == pytest.approx([end[0] + 50, end[1] + 30], abs=1)


@pytest.mark.desktop
@pytest.mark.parametrize("tool", ["arrow", "line", "pen"])
def test_select_and_delete_straight_after_drawing(app, start_end, tool):
    app.draw(tool, *start_end)
    app.use("select")
    # Pause, so this counts as a single click and not a double-click with the drawing
    app.page.wait_for_timeout(600)
    app.click(*app.middle(tool))
    assert (app.selected() or {}).get("type") == "annotation"
    app.page.keyboard.press("Delete")
    app.settle()
    assert app.drawings() == []


@pytest.mark.desktop
def test_change_arrow_thickness(app, start_end):
    app.draw("arrow", *start_end)
    app.click(*app.middle("arrow"))
    app.page.get_by_title("Increase thickness").click()
    assert app.js("app.getDrawingShapes()[0].getAttr('arrowStrokeWidth')") == 5


@pytest.mark.desktop
@pytest.mark.parametrize("tool", ["text", "heading"])
def test_type_and_style_text(app, start_end, tool):
    app.use(tool)
    app.click(*start_end[0])
    app.page.wait_for_function("app.currentTool === 'select'")
    app.page.mouse.dblclick(*app.middle(tool))
    app.page.locator(".konva-textarea").fill("Hello")
    app.page.keyboard.press("Enter")
    app.settle()
    text = "app.getDrawingShapes()[0]"
    assert app.js(f"{text}.text()") == "Hello"

    app.items("style-annotation")
    bold, italic = app.page.get_by_title("Bold"), app.page.get_by_title("Italic")
    was_bold = "active" in bold.get_attribute("class")
    bold.click()
    assert ("active" in bold.get_attribute("class")) is not was_bold
    assert ("Arial Black" in app.js(f"{text}.fontFamily()")) is not was_bold
    italic.click()
    assert app.js(f"{text}.fontStyle()") == "italic"

    app.page.get_by_title("Hand-written font").click()
    app.page.wait_for_function(f"{text}.fontFamily().includes('Shantell')")
    app.page.get_by_title("Normal font", exact=True).click()
    assert "Arial" in app.js(f"{text}.fontFamily()")


def test_laser_is_temporary(app, start_end):
    app.draw("laser", *start_end)
    assert app.drawings() == []
    assert app.page.locator("#undo-btn").is_disabled()


def test_reset_annotations_keeps_grahas(app, start_end):
    app.create_chart("south")
    app.place("Su", 1)
    app.draw("line", *start_end)
    assert app.drawings() == ["line"]
    app.items("reset-drawings")
    app.confirm()
    assert app.drawings() == []
    assert list(app.grahas()) == ["Su"]


OUTLINE = """() => {
    const outlines = app.layer.find((n) => n.name() === 'selection-pill');
    if (outlines.length !== 1) return outlines.length;
    const [outline] = outlines;
    const shape = app.drawingTools.selectedShape;
    const round = (r) => [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10);
    const box = CitranaPen.isTaperedPen(shape)
        ? app.drawingTools.getTaperedPenBoundsInLayer(shape) : shape.getClientRect({ relativeTo: app.layer });
    return { outline: round(outline.getAttrs()), box: round(box), listening: outline.listening() };
}"""


def assert_outlined(app):
    """One outline, evenly around the selected drawing."""
    seen = app.js(OUTLINE)
    assert isinstance(seen, dict), f"{seen} outlines"
    (x, y, width, height), (bx, by, bwidth, bheight) = seen["outline"], seen["box"]
    gap = bx - x
    assert 3 < gap < 20
    assert (by - y, x + width - bx - bwidth, y + height - by - bheight) == pytest.approx((gap, gap, gap), abs=0.3)
    assert seen["listening"] is False


@pytest.mark.parametrize("tool", ["arrow", "line", "pen"])
def test_same_outline_for_every_drawing(app, tool):
    """Shown while selected, follows every move, and goes when the selection does."""
    app.draw(tool, *app.canvas_spot())
    app.use("select")
    x, y = app.middle(tool)
    app.click(x, y)
    assert_outlined(app)
    app.page.mouse.move(x, y)
    app.page.mouse.down()
    for step in (15, 30, 45):
        app.page.mouse.move(x + step, y + step)
        app.settle()
        assert_outlined(app)
    app.page.mouse.up()
    app.settle()
    assert_outlined(app)
    app.undo()
    assert app.js(OUTLINE) == 0
    app.redo()
    app.click(*app.middle(tool))
    assert_outlined(app)
    app.page.keyboard.press("Delete")
    app.settle()
    assert app.js(OUTLINE) == 0


@pytest.mark.desktop
@pytest.mark.parametrize("tool", ["arrow", "line"])
@pytest.mark.parametrize("handle", ["startPoint", "endPoint"])
def test_outline_follows_the_handles(app, tool, handle):
    app.draw(tool, *app.canvas_spot())
    app.use("select")
    app.click(*app.middle(tool))
    where = "(end) => { const p = app.drawingTools.controlPoints[end].absolutePosition(); return [p.x, p.y]; }"
    x, y = app.js(where, handle)
    app.page.mouse.move(x, y)
    app.page.mouse.down()
    for step in (20, 40):
        app.page.mouse.move(x - step, y + step)
        app.settle()
        assert_outlined(app)
    app.page.mouse.up()
    app.settle()
    assert app.js(where, handle) == pytest.approx([x - 40, y + 40], abs=1)
    # The handles stay in front, so they can be used again
    assert app.js("""(end) => {
        const p = app.drawingTools.controlPoints[end].absolutePosition();
        return app.stage.getIntersection(p) === app.drawingTools.controlPoints[end];
    }""", handle)
