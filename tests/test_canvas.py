"""Panning, zooming, colours, and what ends up in an exported picture."""
import base64

import pytest


def view(app):
    return app.js("({ x: app.stage.x(), y: app.stage.y(), scale: app.stage.scaleX() })")


# --- Pan and zoom ---

@pytest.mark.desktop
def test_pan_with_the_hand_tool(app):
    app.create_chart("south")
    before = view(app)
    app.use("hand")
    app.drag((900, 400), (960, 450))
    after = view(app)
    assert after["x"] - before["x"] == pytest.approx(60, abs=6)
    assert after["y"] - before["y"] == pytest.approx(50, abs=6)
    app.use("select")
    app.drag((1200, 100), (1100, 200))
    assert view(app) == after


@pytest.mark.desktop
def test_scroll_wheel_zooms_around_the_pointer(app):
    app.create_chart("south")
    point = app.bhava_point(5)
    app.page.mouse.move(*point)
    before = view(app)
    app.page.mouse.wheel(0, -100)
    app.settle()
    assert view(app) == before  # locked

    app.page.locator("#zoom-lock").click()
    app.page.mouse.move(*point)
    app.page.mouse.wheel(0, -100)
    app.settle()
    assert view(app)["scale"] > before["scale"]
    assert app.bhava_point(5) == pytest.approx(point, abs=1)


def test_reset_zoom(app):
    app.create_chart("south")
    fitted = view(app)
    app.page.locator("#zoom-lock").click()
    for _ in range(5):
        app.page.locator("#zoom-out").click()
    assert view(app)["scale"] < fitted["scale"]
    app.page.locator("#reset-zoom").click()
    assert view(app) == pytest.approx(fitted)


def test_undo_keeps_zoom_and_position(app):
    app.create_chart("south")
    app.page.locator("#zoom-lock").click()
    app.page.locator("#zoom-in").click()
    app.place("Su", 1)
    before = view(app)
    app.undo()
    assert view(app) == before


@pytest.mark.desktop
def test_draw_and_drop_while_zoomed(app):
    app.create_chart("south")
    app.js("() => { app.setZoomStep('large'); app.toggleZoomLock(); app.zoomOut(); }")
    app.settle()
    app.place("Su", 1)
    app.drag(app.graha_point("Su"), app.bhava_point(8))
    assert app.grahas()["Su"]["bhava"] == 8
    app.draw("line", (950, 300), (1050, 350))
    box = app.box("line")
    assert box["x"] == pytest.approx(950, abs=4) and box["y"] == pytest.approx(300, abs=4)


@pytest.mark.desktop
@pytest.mark.parametrize("kind", ["south", "north"])
def test_whole_chart_is_visible(app, kind):
    app.create_chart(kind)
    for bhava in range(1, 13):
        x, y = app.bhava_point(bhava)
        assert 0 < x < 1280 and 0 < y < 800


# --- Colours and styles ---

@pytest.fixture
def pick(app):
    """Choose a colour in the picker that a button opens."""
    def choose(button, swatch=None, value=None):
        app.page.locator(button).click()
        dialog = app.page.locator(".cp_dialog.cp_open")
        if swatch:
            dialog.locator(f'.cp_swatch[data-color="{swatch}"]').click()
        if value:
            dialog.locator(".cp_value").fill(value)
            app.page.keyboard.press("Enter")
        app.settle()
    return choose


@pytest.mark.desktop
@pytest.mark.parametrize("tool,colour", [
    ("line", "s.stroke()"), ("arrow", "s.fill()"), ("pen", "s.getAttr('penStrokeColor')"),
])
def test_pick_a_drawing_colour(app, pick, tool, colour):
    app.draw(tool, *app.canvas_spot())
    app.items("edit-annotation")
    pick("#edit-ui-content .color-picker", swatch="#007AFF")
    assert app.js(f"((s) => {colour})(app.getDrawingShapes()[0])").lower() == "#007aff"

    app.page.keyboard.press("Escape")
    app.js("app.drawingTools.editUI.hide()")
    app.undo()
    assert app.js(f"((s) => {colour})(app.getDrawingShapes()[0])").lower() == "#ff0000"


@pytest.mark.desktop
def test_pick_a_graha_colour(app, pick):
    app.create_chart("south")
    app.place("Su", 1)
    app.items("edit-graha")
    pick("#text-edit-color", swatch="#34C759")
    app.page.keyboard.press("Escape")
    app.js("app.drawingTools.dismissPlanetEditing()")
    app.settle()
    assert app.grahas()["Su"]["color"].lower() == "#34c759"


@pytest.mark.desktop
def test_typing_a_colour_does_not_switch_tools(app):
    app.draw("line", *app.canvas_spot())
    app.items("edit-annotation")
    app.page.locator("#edit-ui-content .color-picker").click()
    field = app.page.locator(".cp_dialog.cp_open .cp_value")
    field.fill("#")
    field.press_sequentially("a1b2c3")
    assert field.input_value() == "#a1b2c3"
    assert app.tool == "select"
    assert app.js("app.planetSystem.currentPage") == 1


def test_see_through_arrow(app):
    app.draw("arrow", *app.canvas_spot())
    app.js("CitranaColorPicker.applyToKonvaArrow(app.getDrawingShapes()[0], 'rgba(255, 0, 0, 0.5)')")
    app.js("app.recordHistory('Test')")
    app.draw("line", *app.canvas_spot(down=60))
    app.undo()
    assert app.js("app.getDrawingShapes()[0].opacity()") == pytest.approx(0.5, abs=0.01)


def test_text_size_and_alignment(app):
    app.use("text")
    app.js("() => { app.drawingTools.startDrawing({ x: 200, y: 260 }, 'text'); app.drawingTools.stopDrawing(); }")
    app.page.wait_for_function("app.currentTool === 'select'")
    app.items("style-annotation")
    text = "app.getDrawingShapes()[0]"
    app.page.get_by_title("Increase font size").click()
    assert app.js(f"{text}.fontSize()") == 18
    app.page.get_by_title("Decrease font size").click()
    assert app.js(f"{text}.fontSize()") == 16
    for side in ("center", "right", "left"):
        app.page.get_by_title(f"Align {side.title()}").click()
        assert app.js(f"{text}.align()") == side


@pytest.mark.desktop
def test_text_with_several_lines(app):
    app.use("text")
    app.click(900, 200)
    app.page.wait_for_function("app.currentTool === 'select'")
    app.page.mouse.dblclick(*app.middle("text"))
    app.page.locator(".konva-textarea").fill("")
    app.page.keyboard.type("One")
    app.page.keyboard.press("Shift+Enter")
    app.page.keyboard.type("Two")
    app.page.keyboard.press("Enter")
    app.settle()
    assert app.js("app.getDrawingShapes()[0].text()") == "One\nTwo"


# --- Exported pictures ---

def read_picture(app, data):
    """Size, a background pixel just above the chart, and number of bright green pixels in a PNG."""
    return app.js("""async (source) => {
        // Pictures have double resolution and a 100 pixel margin
        const chart = app.contextMenu.getActiveChartTemplate().getChartGroup().getClientRect();
        const spot = [chart.x + chart.width / 2, chart.y - 10].map((n) => Math.round(n * 2 + 100));
        const image = new Image();
        image.src = 'data:image/png;base64,' + source;
        await image.decode();
        const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        const { data } = context.getImageData(0, 0, image.width, image.height);
        let marked = 0;
        for (let i = 0; i < data.length; i += 4) {
            if (data[i] < 30 && data[i + 1] > 220 && data[i + 2] < 30 && data[i + 3] > 220) marked += 1;
        }
        return { width: image.width, height: image.height, background: [...context.getImageData(...spot, 1, 1).data], marked };
    }""", base64.b64encode(data).decode())


@pytest.fixture
def export(app, tmp_path):
    """Export a chart holding one bright green Graha, and read the picture back."""
    def run(kind):
        app.create_chart(kind)
        app.place("Su", 1)
        app.js("""() => {
            const template = app.contextMenu.getActiveChartTemplate();
            Object.assign(template.getHouseData()[1].planets[0], { color: '#00ff00', label: 'MMMM' });
            template.updatePlanetsInHouse(1);
        }""")
        app.settle()
        path = tmp_path / "chart.png"
        app.download("#export-btn").save_as(path)
        return read_picture(app, path.read_bytes())
    return run


def test_full_picture_has_a_white_background(app, export):
    picture = export("south")
    size = app.js("[app.stage.width(), app.stage.height()]")
    assert [picture["width"], picture["height"]] == [size[0] * 2 + 200, size[1] * 2 + 200]
    assert picture["background"] == [255, 255, 255, 255]
    assert picture["marked"] > 50


def test_transparent_picture(app, export):
    app.page.locator("#toggle-transparency-btn").click()
    assert export("south")["background"][3] == 0


@pytest.mark.parametrize("kind", ["south", "north"])
def test_chart_only_picture_is_cropped_to_the_chart(app, export, kind):
    app.js("app.setSaveChartOnly(true)")
    picture = export(kind)
    size = app.js("[app.stage.width() * 2, app.stage.height() * 2]")
    assert picture["width"] <= size[0] and picture["height"] < size[1]
    assert picture["marked"] > 50

    # Exporting does not disturb the view
    app.page.locator("#zoom-lock").click()
    app.page.locator("#zoom-out").click()
    before = view(app)
    app.download("#export-btn")
    assert view(app) == pytest.approx(before)


@pytest.mark.parametrize("chart_only", [False, True])
def test_selection_is_never_in_the_picture(app, chart_only):
    """The same PNG whether nothing, a Graha, or any drawing is selected, and it stays selected."""
    app.create_chart("south")
    app.place("Su", 7)
    app.draw("arrow", *app.canvas_spot())
    app.draw("pen", *app.canvas_spot(down=60))
    app.use("select")
    app.js("(on) => app.setSaveChartOnly(on)", chart_only)

    def picture():
        app.settle()
        with open(app.download("#export-btn").path(), "rb") as file:
            data = file.read()
        app.page.wait_for_function("!app.isExporting")
        return data

    marks = "app.layer.find((n) => n.name() === 'selection-pill' && n.visible()).length"
    app.js("app.drawingTools.clearSelection()")
    # Selecting brings a drawing to the front, so both are put in the same order first
    app.js("app.getDrawingShapes().forEach((shape) => app.drawingTools.selectShape(shape))")
    app.js("app.drawingTools.clearSelection()")
    assert app.js(marks) == 0
    plain = picture()
    app.js("app.drawingTools.selectShape(app.getDrawingShapes().at(-1))")
    assert app.js(marks) == 1
    assert picture() == plain
    assert app.js(marks) == 1
    app.js("app.drawingTools.clearSelection()")
    app.click(*app.graha_point("Su"))
    assert app.js(marks) == 1
    assert picture() == plain
    assert app.js(marks) == 1
