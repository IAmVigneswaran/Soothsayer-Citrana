"""Text, headings, and the centre label look the same while they are edited as on the canvas."""
import base64

import pytest

# Where the ink is in a picture: its edges and how many dark pixels there are
INK = """async (picture) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + picture;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, image.width, image.height);
    let [left, right, top, bottom, dark] = [1e9, -1, 1e9, -1, 0];
    for (let i = 0; i < data.length; i += 4) {
        const ink = 1 - (data[i] + data[i + 1] + data[i + 2]) / 765;
        dark += ink;
        if (ink > 0.3) {
            const [x, y] = [(i / 4) % image.width, Math.floor(i / 4 / image.width)];
            left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
        }
    }
    const scale = window.devicePixelRatio;
    return { edges: [left, right, top, bottom].map((n) => n / scale), dark: dark / scale ** 2 };
}"""

NODE = {
    "text": "app.getDrawingShapes()[0]",
    "heading": "app.getDrawingShapes()[0]",
    "label": "app.layer.findOne((n) => n.name() === 'center-label-text')",
}


def ink(app):
    size = app.page.viewport_size
    # The canvas only, without the toolbar, library, and zoom bar around it
    clip = {"x": 0, "y": size["height"] * 0.2, "width": size["width"], "height": size["height"] * 0.5}
    return app.js(INK, base64.b64encode(app.page.screenshot(clip=clip)).decode())


def assert_same(before, now, about=""):
    for a, b in zip(before["edges"], now["edges"]):
        assert b == pytest.approx(a, abs=1.01), (before, now, about)
    assert now["dark"] == pytest.approx(before["dark"], rel=0.12), (before, now, about)


def prepare(app, tool, zoom, **style):
    """Only the text itself is on the screen."""
    if tool == "label":
        app.create_chart("south")
        app.js("app.layer.find('Rect,Line').forEach((n) => n.opacity(0))")
        app.js("app.layer.find('Text').filter((n) => n.name() !== 'center-label-text').forEach((n) => n.opacity(0))")
    else:
        app.use(tool)
        x, y = app.canvas_spot()[0]
        (app.tap if app.js("CitranaDevice.isTouchDevice()") else app.click)(x, y)
        app.settle()
    app.js("""([zoom, attrs, find]) => {
        document.querySelectorAll('.citrana-canvas-hints, .floating-planet-library').forEach((el) => { el.style.display = 'none'; });
        app.drawingTools.clearSelection();
        app.drawingTools.editUI?.hide();
        const node = eval(find);
        node.setAttrs(attrs);
        app.zoomLocked = false;
        app.stage.scale({ x: zoom, y: zoom });
        // Bring it to the middle of the part that is looked at
        const box = node.getClientRect();
        app.stage.position({
            x: app.stage.x() + app.stage.width() / 2 - box.x - box.width / 2,
            y: app.stage.y() + app.stage.height() * 0.45 - box.y - box.height / 2,
        });
        app.stage.draw();
    }""", [zoom, style, NODE[tool]])
    app.settle()


def start_editing(app, tool):
    app.js("""([tool, find]) => {
        const node = eval(find);
        if (tool === 'text') app.drawingTools.editText(node);
        else if (tool === 'heading') app.drawingTools.editHeading(node);
        else node.fire('dblclick');
        const box = document.querySelector('.konva-textarea');
        box.style.caretColor = 'transparent';
        box.setSelectionRange(0, 0);
    }""", [tool, NODE[tool]])
    app.settle()


STYLES = {
    "plain": {},
    "large": {"fontSize": 40},
    "bold": {"fontStyle": "bold"},
    "italic": {"fontStyle": "italic"},
    "two-lines": {"text": "First line\nThe second"},
    "centred": {"text": "First line\nTwo", "align": "center"},
    "right": {"text": "First line\nTwo", "align": "right"},
    "handwritten": {"fontFamily": '"Shantell Sans", cursive', "fontStyle": "bold"},
}


@pytest.mark.parametrize("tool", NODE)
@pytest.mark.parametrize("zoom", [0.5, 1, 1.7])
def test_same_size_and_place_at_every_zoom(app, tool, zoom):
    prepare(app, tool, zoom, **({"text": "Sample text"} if tool == "text" else {}))
    before = ink(app)
    assert before["dark"] > 20
    start_editing(app, tool)
    assert_same(before, ink(app))
    app.page.keyboard.press("Escape")
    app.settle()
    after = ink(app)
    assert after["edges"] == pytest.approx(before["edges"], abs=0.01)


@pytest.mark.parametrize("tool", ["text", "heading"])
@pytest.mark.parametrize("style", STYLES)
def test_same_look_in_every_style(app, tool, style):
    if style == "handwritten":
        app.js("CitranaAnnotationFonts.ensureLoaded()")
    prepare(app, tool, 1, **{"text": "Sample text", **STYLES[style]})
    before = ink(app)
    start_editing(app, tool)
    assert_same(before, ink(app), style)


@pytest.mark.parametrize("tool", NODE)
def test_looks_the_same_after_typing(app, tool):
    """What is typed is already where it will stay."""
    prepare(app, tool, 1.3)
    start_editing(app, tool)
    app.page.locator(".konva-textarea").fill("Something much longer\nand 2 lines")
    app.js("document.querySelector('.konva-textarea').setSelectionRange(0, 0)")
    app.settle()
    while_typing = ink(app)
    app.page.keyboard.press("Enter")
    app.settle()
    app.js("app.drawingTools.clearSelection()")
    app.settle()
    assert_same(ink(app), while_typing)


@pytest.mark.parametrize("tool", NODE)
def test_follows_the_canvas(app, tool):
    prepare(app, tool, 1, **({"text": "Sample text"} if tool == "text" else {}))
    start_editing(app, tool)
    app.js("() => { app.stage.scale({ x: 1.3, y: 1.3 }); app.stage.position({ x: app.stage.x() - 60, y: app.stage.y() - 90 }); }")
    app.settle()
    moved = ink(app)
    app.page.keyboard.press("Escape")
    app.settle()
    assert_same(ink(app), moved)


@pytest.mark.touch
@pytest.mark.parametrize("tool", NODE)
def test_iphones_do_not_zoom_in(app, tool):
    """They zoom the page when the text box itself is set in less than 16 px."""
    prepare(app, tool, 0.5)
    start_editing(app, tool)
    size = app.js("parseFloat(getComputedStyle(document.querySelector('.konva-textarea')).fontSize)")
    assert size >= 16


@pytest.mark.parametrize("tool", NODE)
def test_nothing_is_left_behind(app, tool):
    prepare(app, tool, 1)
    for key in ("Escape", "Enter"):
        start_editing(app, tool)
        app.page.keyboard.press(key)
        app.settle()
        assert app.page.locator(".konva-textarea").count() == 0
        assert app.js(f"{NODE[tool]}.visible()") is True


def test_text_can_still_be_long(app):
    prepare(app, "text", 1)
    start_editing(app, "text")
    app.page.locator(".konva-textarea").fill("word " * 100)
    app.page.keyboard.press("Enter")
    assert len(app.js(f"{NODE['text']}.text()")) > 400
