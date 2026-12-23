"""Everyday editing details with a mouse and keyboard."""
import pytest

pytestmark = pytest.mark.desktop
KINDS = pytest.mark.parametrize("kind", ["south", "north"])
SHAPE = "app.getDrawingShapes()[0]"


def open_graha_bar(app, abbr):
    app.page.mouse.dblclick(*app.graha_point(abbr))
    app.page.locator("#text-edit-controls").wait_for()
    app.page.wait_for_function("document.activeElement.id === 'text-edit-input'")


@KINDS
@pytest.mark.parametrize("finish", ["Enter", "save", "outside"])
def test_double_click_a_graha_and_save(app, kind, finish):
    app.create_chart(kind)
    app.place("Sa", 7)
    app.page.wait_for_timeout(450)
    open_graha_bar(app, "Sa")
    app.page.locator("#text-edit-input").fill("Sa 28")
    app.page.locator("#text-edit-retrograde").click()
    if finish == "Enter":
        app.page.locator("#text-edit-input").press("Enter")
    elif finish == "save":
        app.page.locator("#text-edit-save").click()
    else:
        app.click(1250, 700)
    app.settle()
    saturn = app.grahas()["Sa"]
    assert (saturn["label"], saturn["retrograde"], saturn["bhava"]) == ("Sa 28", True, 7)
    app.undo()
    assert app.grahas()["Sa"]["label"] == "Sa"
    app.redo()
    assert app.grahas()["Sa"]["label"] == "Sa 28"

    # Opening it again shows what was saved
    app.page.wait_for_timeout(450)
    open_graha_bar(app, "Sa")
    assert app.page.locator("#text-edit-input").input_value() == "Sa 28"
    assert "active" in app.page.locator("#text-edit-retrograde").get_attribute("class")


@KINDS
def test_graha_text_stays_centred(app, kind):
    app.create_chart(kind)
    app.place("Su", 7)
    app.items("edit-graha")
    app.page.wait_for_function("document.activeElement.id === 'text-edit-input'")
    app.page.locator("#text-edit-input").fill("WWWWWWWW")
    app.page.keyboard.press("Enter")
    app.settle()
    assert app.graha_point("Su")[0] == pytest.approx(app.bhava_point(7)[0], abs=1.5)


@KINDS
def test_many_grahas_fit_in_one_bhava(app, kind):
    app.create_chart(kind)
    for abbr in ("Su", "Mo", "Ma", "Me", "Ju", "Ve", "Sa"):
        app.place(abbr, 1)
    tops = [app.graha_point(abbr)[1] for abbr in ("Su", "Mo", "Ma", "Me", "Ju", "Ve", "Sa")]
    gaps = [b - a for a, b in zip(tops, tops[1:])]
    assert min(gaps) > 5
    assert max(gaps) - min(gaps) < 1


@KINDS
@pytest.mark.parametrize("handle", ["startPoint", "endPoint"])
def test_handles_on_both_ends(app, kind, handle):
    app.create_chart(kind)
    app.draw("arrow", *app.canvas_spot())
    app.click(*app.middle("arrow"))
    where = "(end) => { const p = app.drawingTools.controlPoints[end].absolutePosition(); return [p.x, p.y]; }"
    x, y = app.js(where, handle)
    app.page.mouse.move(x, y)
    app.settle()

    def look():
        """Colour of the handle, and the mouse cursor."""
        return app.js("(end) => [app.drawingTools.controlPoints[end].fill(), document.getElementById('canvas-container').style.cursor]", handle)

    over, away = ["#000000", "grab"], ["#ffffff", "default"]
    assert look() == over
    app.drag((x, y), (x - 40, y - 50))
    assert app.js(where, handle) == pytest.approx([x - 40, y - 50], abs=1)

    # Black for as long as the mouse is over it, also just after letting go …
    assert look() == over
    app.page.mouse.move(x - 38, y - 49)
    app.settle()
    assert look() == over
    # … and white once it leaves, slowly or in one jump
    app.page.mouse.move(1250, 700)
    app.settle()
    assert look() == away
    app.drag((x - 40, y - 50), (x - 60, y - 20))
    assert look() == over
    app.page.mouse.move(1250, 700)
    app.settle()
    assert look() == away


@pytest.mark.parametrize("tool", ["text", "heading"])
def test_escape_cancels_typing(app, tool):
    app.use(tool)
    app.click(900, 300)
    before = app.js(f"{SHAPE}.text()")
    app.page.wait_for_timeout(450)
    app.page.mouse.dblclick(*app.middle(tool))
    app.page.locator(".konva-textarea").fill("Oops")
    app.page.keyboard.press("Escape")
    app.settle()
    assert app.js(f"{SHAPE}.text()") == before
    assert app.js(f"{SHAPE}.visible()") is True


def test_click_outside_saves_typing(app):
    app.use("text")
    app.click(900, 300)
    app.page.wait_for_timeout(450)
    app.page.mouse.dblclick(*app.middle("text"))
    app.page.wait_for_timeout(150)
    app.page.locator(".konva-textarea").fill("Kept")
    app.click(1200, 650)
    assert app.js(f"{SHAPE}.text()") == "Kept"
    assert app.page.locator(".konva-textarea").count() == 0


def test_emptied_text_can_still_be_found(app):
    app.use("text")
    app.click(900, 300)
    app.items("edit-annotation-text")
    app.page.locator(".konva-textarea").fill("")
    app.page.keyboard.press("Enter")
    app.settle()
    assert app.js(f"{SHAPE}.text()").strip()
    assert app.box("text")["width"] > 20


def test_emptied_heading_can_still_be_found(app):
    app.use("heading")
    app.click(900, 300)
    app.items("edit-annotation-text")
    app.page.locator(".konva-textarea").fill("")
    app.page.keyboard.press("Enter")
    app.settle()
    assert app.js(f"{SHAPE}.text()").strip()
    assert app.box("heading")["width"] > 20


def test_centre_label_is_limited_to_four_lines(app):
    app.create_chart("south")
    r = app.js("(() => { const r = app.layer.findOne((n) => n.name() === 'center-label-text').getClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()")
    app.page.mouse.dblclick(*r)
    app.page.locator(".konva-textarea").fill("1\n2\n3\n4\n5\n6")
    app.page.keyboard.press("Enter")
    app.settle()
    label = "app.layer.findOne((n) => n.name() === 'center-label-text').text()"
    assert app.js(label) == "1\n2\n3\n4"
    app.page.wait_for_timeout(450)
    app.page.mouse.dblclick(*r)
    app.page.locator(".konva-textarea").fill("Wrong")
    app.page.keyboard.press("Escape")
    assert app.js(label) == "1\n2\n3\n4"


@pytest.mark.parametrize("style", ["Bold", "Italic"])
def test_handwriting_can_be_bold_and_italic(app, style):
    app.use("text")
    app.click(900, 300)
    app.items("style-annotation")
    app.page.get_by_title("Hand-written font").click()
    app.page.wait_for_function(f"{SHAPE}.fontFamily().includes('Shantell')")
    app.page.get_by_title(style).click()
    app.page.wait_for_function(f"{SHAPE}.fontStyle().includes('{style.lower()}')")
    app.page.get_by_title(style).click()
    app.page.wait_for_function(f"!{SHAPE}.fontStyle().includes('{style.lower()}')")


def test_text_colour_and_transparency(app):
    app.use("text")
    app.click(900, 300)
    app.items("style-annotation")
    app.page.locator("#edit-ui-content .color-picker").click()
    app.page.locator('.cp_dialog.cp_open .cp_swatch[data-color="#5856D6"]').click()
    app.settle()
    assert app.js(f"{SHAPE}.fill()").lower() == "#5856d6"
    # Halfway along the transparency slider
    slider = app.page.locator(".cp_dialog.cp_open .cp_slider-alpha").bounding_box()
    app.page.mouse.click(slider["x"] + slider["width"] / 2, slider["y"] + slider["height"] / 2)
    app.settle()
    assert app.js(f"CitranaColorPicker.parseColorString({SHAPE}.fill()).opacity") == pytest.approx(0.5, abs=0.06)


def test_colours_in_every_notation(app):
    cases = {
        "#abc": ["#aabbcc", 1], "#112233": ["#112233", 1], "#11223380": ["#112233", 0.5], "rgb(1, 2, 3)": ["#010203", 1],
        "rgba(255, 0, 0, 0.25)": ["#ff0000", 0.25], "red": ["red", 1], "": ["#000000", 1],
    }
    for colour, (paint, opacity) in cases.items():
        parsed = app.js("(c) => CitranaColorPicker.parseColorString(c)", colour)
        assert parsed["paint"].lower() == paint
        assert parsed["opacity"] == pytest.approx(opacity, abs=0.01)


def test_export_keeps_the_selected_arrow(app):
    app.create_chart("south")
    app.js("app.setSaveChartOnly(true)")
    app.draw("arrow", *app.canvas_spot())
    app.click(*app.middle("arrow"))
    app.download("#export-btn")
    assert app.js("!!app.drawingTools.controlPoints.startPoint?.getLayer()")
    assert app.selected()["type"] == "annotation"


@KINDS
def test_delete_key_prefers_the_graha(app, kind):
    app.create_chart(kind)
    app.place("Su", 7)
    app.draw("line", *app.canvas_spot())
    app.click(*app.graha_point("Su"))
    app.page.keyboard.press("Delete")
    app.settle()
    assert app.grahas() == {}
    assert app.drawings() == ["line"]
    app.page.keyboard.press("Delete")  # nothing selected
    assert app.drawings() == ["line"]


def test_draw_on_top_of_a_chart(app):
    app.create_chart("north")
    for down, tool in enumerate(("arrow", "line", "pen")):
        app.draw(tool, *app.canvas_spot(down=down * 70))
    assert app.drawings() == ["arrow", "line", "pen"]
    # The pen does not start on top of another drawing
    app.draw("pen", *app.canvas_spot())
    assert app.drawings() == ["arrow", "line", "pen"]


@pytest.mark.parametrize("tool", ["arrow", "line", "pen"])
def test_a_click_without_dragging(app, tool):
    """A stray click with a drawing tool must not leave anything that cannot be removed."""
    app.use(tool)
    app.click(900, 400)
    app.use("select")
    for _ in app.drawings():
        app.items("delete-annotation")
        app.page.locator("#items-modal-close").click()
    assert app.drawings() == []


def test_switching_tools_keeps_drawings(app):
    app.draw("line", *app.canvas_spot())
    for tool in ("hand", "text", "laser", "arrow", "select"):
        app.use(tool)
    assert app.drawings() == ["line"]
    assert app.page.locator("#select-tool.active").count() == 1


@KINDS
def test_zoom_never_breaks_dropping(app, kind):
    app.create_chart(kind)
    app.place("Su", 1)
    app.js("() => { app.zoomLocked = false; app.setZoomStep('small'); }")
    for zooms in (("zoomIn",) * 2, ("zoomOut",) * 5):
        for zoom in zooms:
            app.js(f"app.{zoom}()")
        for bhava in (7, 10, 1):
            app.settle()  # what can be clicked follows on the next frame
            app.drag(app.graha_point("Su"), app.bhava_point(bhava))
            assert app.grahas()["Su"]["bhava"] == bhava
