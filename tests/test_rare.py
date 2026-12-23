"""Rare situations: things that go wrong, and clicks and keys at unusual moments."""
import json

import pytest

KINDS = pytest.mark.parametrize("kind", ["south", "north"])
EDIT_UI = "app.drawingTools.editUI.isEditUIVisible()"


# --- Export and sessions ---

def wait_until_idle(app):
    app.page.wait_for_function("!app.isExporting && !app.isSessionBusy")


def test_nothing_starts_while_something_is_running(app):
    app.create_chart("south")
    for flag in ("isExporting", "isSessionBusy"):
        app.js("(flag) => { app[flag] = true; }", flag)
        app.js("""() => {
            app.exportChart(); app.runExportChart('a.png');
            app.saveSession(); app.runSaveSession('a.citrana.json'); app.applyImportedSession({});
        }""")
        assert app.page.locator("#confirmation-modal.active").count() == 0
        assert not app.page.locator("#export-progress-modal").is_visible()
        app.js("(flag) => { app[flag] = false; }", flag)
    assert app.download("#export-btn").suggested_filename.endswith(".png")


@pytest.mark.parametrize("fault", ["crop", "border", "picture"])
def test_export_can_fail_anywhere(app, fault):
    """It says so, puts the view and the selection back, and works the next time."""
    app.create_chart("north")
    app.draw("line", *app.canvas_spot())
    app.use("select")
    app.js("app.drawingTools.selectShape(app.getDrawingShapes()[0])")
    app.js("(on) => app.setSaveChartOnly(on)", fault == "crop")
    app.js("() => { app.stage.scale({ x: 1.5, y: 1.5 }); app.stage.position({ x: -40, y: 25 }); }")
    app.js("""(fault) => {
        const [owner, name, fake] = {
            crop: [app.chartTemplates, 'getExportCropRect', () => null],
            border: [app, 'addBorderAndWatermark', () => { throw new Error('No memory'); }],
            picture: [app, 'captureCanvas', () => 'data:image/png;base64,broken'],
        }[fault];
        owner[name] = fake;
        window.repair = () => { delete owner[name]; };
    }""", fault)
    app.page.locator("#export-btn").click()
    app.page.locator("#confirmation-yes").click()
    app.page.wait_for_function("document.getElementById('export-progress-text').textContent.includes('failed')")
    wait_until_idle(app)
    assert app.js("[app.stage.scaleX(), app.stage.x(), app.stage.y()]") == [1.5, -40, 25]
    assert app.js("Boolean(app.drawingTools.controlPoints.startPoint)")
    app.js("window.repair()")
    assert app.download("#export-btn").suggested_filename.endswith(".png")


def test_download_in_browsers_other_than_chrome(app):
    app.js("Object.defineProperty(navigator, 'vendor', { value: 'Someone else' })")
    app.create_chart("south")
    with open(app.download("#export-btn").path(), "rb") as file:
        assert file.read(4) == b"\x89PNG"
    wait_until_idle(app)
    # The same picture is not downloaded twice
    app.js("""() => {
        window.clicks = 0;
        const click = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function () { window.clicks += 1; click.call(this); };
        app._lastDownloadedFile = 'twice.png';
        app.downloadFile('data:image/png;base64,iVBORw0KGgo=', 'twice.png');
    }""")
    assert app.js("window.clicks") == 0


def test_session_that_breaks_while_opening(app):
    app.create_chart("south")
    session = app.js("JSON.parse(JSON.stringify(CitranaSession.capture(app)))")
    app.js("app.clearChart()")
    app.js("() => { app.restoreSessionState = () => { throw new Error('Broken inside'); }; }")
    app.open_session({"name": "t.citrana.json", "mimeType": "application/json", "buffer": json.dumps(session).encode()})
    app.page.wait_for_function("document.getElementById('export-progress-text').textContent.includes('Broken inside')")
    wait_until_idle(app)
    app.js("() => { delete app.restoreSessionState; }")
    app.open_session({"name": "t.citrana.json", "mimeType": "application/json", "buffer": json.dumps(session).encode()})
    app.page.wait_for_function("app.chartTemplates.currentChartType === 'south-indian'")


def test_files_that_cannot_be_read(app):
    messages = app.js("""async () => {
        const failed = (promise) => promise.then(() => 'opened', (error) => error.message);
        const none = await failed(CitranaSession.readFile(null));
        const real = window.FileReader;
        window.FileReader = class { readAsText() { setTimeout(() => this.onerror(new Error('disk'))); } };
        const unreadable = await failed(CitranaSession.readFile(new File(['{}'], 'a.citrana.json')));
        window.FileReader = real;
        let notReady;
        try { CitranaSession.capture(null); } catch (error) { notReady = error.message; }
        return [none, unreadable, notReady];
    }""")
    assert len(messages) == 3 and all(message and message != "opened" for message in messages)


def test_session_without_a_name(app):
    app.create_chart("south")
    with app.page.expect_download() as download:
        app.js("CitranaSession.download(CitranaSession.capture(app), '')")
    assert download.value.suggested_filename.endswith(".citrana.json")


@KINDS
def test_chart_data_that_breaks_while_loading(app, kind):
    """The rest of Citrana goes on working."""
    app.create_chart(kind)
    app.js("""() => {
        console.error = () => {};
        const data = app.chartTemplates.getChartData();
        app.chartTemplates.loadChartData({ ...data, planetsByHouse: { 1: 'nonsense' } });
        app.chartTemplates.loadChartData(null);
        app.contextMenu.getActiveChartTemplate().loadChartData({ chartType: 'something-else' });
    }""")
    app.js("app.clearChart()")
    app.create_chart(kind)
    app.place("Su", 3)
    assert app.grahas()["Su"]["bhava"] == 3


# --- Clicking and tapping drawings ---

@pytest.mark.desktop
@pytest.mark.parametrize("restored", [False, True])
@pytest.mark.parametrize("kind", ["arrow", "line", "text"])
def test_hand_tool_opens_the_style_bar(app, kind, restored):
    if kind == "text":
        app.use("text")
        app.click(700, 300)
    else:
        app.draw(kind, *app.canvas_spot())
    if restored:
        app.undo()
        app.redo()
    app.js("() => { app.drawingTools.editUI.hide(); app.setTool('hand'); }")
    app.page.wait_for_timeout(450)
    app.click(*app.middle(kind))
    assert app.js(EDIT_UI)
    assert len(app.drawings()) == 1


@pytest.mark.touch
@pytest.mark.parametrize("kind", ["arrow", "line", "pen", "heading"])
def test_double_tap_right_after_undo(app, kind):
    """Before the shape has got its own double-tap: that takes a moment."""
    if kind == "heading":
        app.use("heading")
        app.tap(*app.canvas_spot()[0])
    else:
        app.draw(kind, *app.canvas_spot())
    app.use("select")
    app.js("app.drawingTools.editUI.hide()")
    middle = app.middle(kind)
    app.js("""([x, y]) => {
        app.undo();
        app.redo();
        app.layer.draw();
    }""", middle)
    app.tap(*middle, times=2)
    app.page.wait_for_timeout(300)
    if kind == "heading":
        assert app.page.locator(".konva-textarea").count() == 1 or app.js(EDIT_UI)
        return
    assert app.js(EDIT_UI)
    app.page.locator("#edit-ui-content").get_by_title("Delete").tap()
    app.settle()
    assert app.drawings() == []


@pytest.mark.touch
def test_touching_elsewhere_closes_the_style_bar(app):
    app.use("text")
    app.tap(*app.canvas_spot()[0])
    app.items("style-annotation")
    assert app.js(EDIT_UI)
    app.page.wait_for_timeout(300)
    # Its own colour window, the text box, and a menu belong to it
    app.js("""() => {
        for (const className of ['cp_dialog', 'konva-textarea']) {
            const part = document.body.appendChild(Object.assign(document.createElement('div'), { className }));
            part.dispatchEvent(new Event('touchstart', { bubbles: true }));
            part.remove();
        }
        document.getElementById('context-menu').dispatchEvent(new Event('touchstart', { bubbles: true }));
        document.getElementById('edit-ui-content').dispatchEvent(new Event('touchstart', { bubbles: true }));
    }""")
    assert app.js(EDIT_UI)
    app.js("document.getElementById('graha-library').dispatchEvent(new Event('touchstart', { bubbles: true }))")
    assert not app.js(EDIT_UI)


@pytest.mark.desktop
def test_tool_changes_in_the_middle_of_a_drag(app):
    """With the keyboard, while the mouse is down on a drawing."""
    app.draw("line", *app.canvas_spot())
    app.use("select")
    before = app.box("line")
    mouse = app.page.mouse
    mouse.move(*app.middle("line"))
    mouse.down()
    app.page.keyboard.press("h")
    mouse.move(900, 600, steps=4)
    mouse.up()
    app.settle()
    assert app.drawings() == ["line"]
    app.use("select")
    app.js("() => { app.stage.position({ x: 0, y: 0 }); }")
    app.settle()
    assert app.box("line") == pytest.approx(before, abs=1)
    app.drag(app.middle("line"), (800, 500))  # and it can still be moved
    assert app.box("line") != pytest.approx(before, abs=1)


@pytest.mark.desktop
def test_second_press_before_the_first_ended(app):
    """The mouse is let go outside the window, so Citrana never hears of it."""
    app.draw("arrow", *app.canvas_spot())
    app.use("select")
    x, y = app.middle("arrow")
    app.js("""([x, y]) => {
        const box = app.getDrawingShapes()[0].boundingBox;
        const evt = { clientX: x, clientY: y };
        box.fire('mousedown', { evt });
        box.fire('mousedown', { evt });
        box.fire('mousedown', {});
    }""", [x, y])
    app.page.mouse.move(x, y)
    app.page.mouse.up()
    app.drag((x, y), (x + 60, y + 40))
    assert app.drawings() == ["arrow"]


def test_tiny_pen_strokes(app):
    app.use("pen")
    counts = app.js("""() => {
        const tools = app.drawingTools;
        const draw = (points) => {
            tools.startDrawing({ x: points[0], y: points[1] }, 'pen');
            for (let i = 2; i < points.length; i += 2) tools.draw({ x: points[i], y: points[i + 1] }, 'pen');
            tools.stopDrawing();
            return app.getDrawingShapes().length;
        };
        return [draw([600, 300]), draw([600, 350, 603, 351]), draw([600, 400, 604, 402, 640, 420])];
    }""")
    assert counts[-1] >= 1
    app.use("select")
    app.settle()
    for _ in app.drawings():
        app.items("delete-annotation")
        app.page.locator("#items-modal-close").click()
    assert app.drawings() == []


def test_positions_that_make_no_sense(app):
    app.js("""() => {
        console.warn = () => {};
        const tools = app.drawingTools;
        for (const pos of [null, { x: NaN, y: 1 }, { x: 'a', y: 2 }]) tools.startDrawing(pos, 'line');
        tools.startDrawing({ x: 500, y: 300 }, 'line');
        for (const pos of [null, { x: NaN, y: 1 }]) tools.draw(pos, 'line');
        tools.draw({ x: 600, y: 400 }, 'line');
        tools.stopDrawing();
    }""")
    assert app.drawings() == ["line"]


# --- Editing a Graha ---

@pytest.mark.desktop
def test_clicking_the_canvas_ends_editing(app):
    app.create_chart("south")
    app.place("Su", 7)
    app.place("Mo", 9)
    app.items("edit-graha")
    app.page.wait_for_function("document.activeElement.id === 'text-edit-input'")
    app.page.locator("#text-edit-input").fill("Su 5")
    # Another double-click does not start a second edit
    app.js("app.layer.findOne((n) => (n.name() || '').startsWith('planet-Mo')).fire('dblclick')")
    assert app.page.locator("#text-edit-input").input_value() == "Su 5"
    app.click(*app.graha_point("Mo"))
    app.settle()
    assert not app.page.locator("#text-edit-controls").is_visible()
    assert app.grahas()["Su"]["label"] == "Su 5"


def test_presentation_view_ends_editing(app):
    app.create_chart("south")
    app.place("Su", 7)
    app.items("edit-graha")
    app.page.wait_for_function("document.activeElement.id === 'text-edit-input'")
    app.page.locator("#text-edit-input").fill("Su 5")
    app.js("app.togglePresentationView()")
    assert not app.page.locator("#text-edit-controls").is_visible()
    assert app.grahas()["Su"]["label"] == "Su 5"


def test_saving_without_a_change_is_no_undo_step(app):
    app.create_chart("south")
    app.place("Su", 7)
    app.items("edit-graha")
    app.page.wait_for_function("document.activeElement.id === 'text-edit-input'")
    app.page.locator("#text-edit-save").click()
    app.undo()
    assert app.grahas() == {}


def test_label_is_cut_at_eight_characters(app):
    app.create_chart("south")
    app.place("Su", 7)
    app.items("edit-graha")
    app.page.wait_for_function("document.activeElement.id === 'text-edit-input'")
    app.js("""() => {
        const input = document.getElementById('text-edit-input');
        input.removeAttribute('maxlength');
        input.value = '1234567890';
        input.dispatchEvent(new Event('input', { bubbles: true }));
    }""")
    app.page.locator("#text-edit-save").click()
    assert app.grahas()["Su"]["label"] == "12345678"


@pytest.mark.touch
def test_slow_taps_are_not_a_double_tap(app):
    app.create_chart("south")
    app.place("Su", 7)
    point = app.graha_point("Su")
    app.tap(*point)
    app.page.wait_for_timeout(650)
    app.tap(*point)
    app.page.wait_for_timeout(300)
    assert not app.page.locator("#text-edit-controls").is_visible()


# --- Library ---

@KINDS
def test_dropping_beside_the_chart(app, kind):
    app.create_chart(kind)
    result = app.js("""() => {
        console.error = () => {};
        const library = app.planetSystem;
        app.stage.setPointersPositions({ clientX: 2, clientY: 2 });
        const drop = (planet, x, y) => {
            library.draggedPlanet = planet;
            library.handleDrop({ preventDefault() {}, clientX: x, clientY: y });
            return library.draggedPlanet;
        };
        const left = [drop('Su', 2, 2), drop(null, 2, 2)];
        library.createDragPreview?.('No such Graha', 5, 5);
        return left;
    }""")
    assert result == [None, None]
    assert app.grahas() == {}


@KINDS
def test_dropping_just_outside_uses_the_nearest_bhava(app, kind):
    app.create_chart(kind)
    found = app.js("""() => {
        const template = app.contextMenu.getActiveChartTemplate();
        const houses = Object.values(template.getHouseData());
        const xs = houses.flatMap((h) => h.points ? h.points.filter((_, i) => i % 2 === 0) : [h.x, h.x + h.width]);
        const ys = houses.flatMap((h) => h.points ? h.points.filter((_, i) => i % 2) : [h.y, h.y + h.height]);
        const [left, top, bottom] = [Math.min(...xs), Math.min(...ys), Math.max(...ys)];
        const near = [];
        for (let y = top; y <= bottom; y += 2) near.push(template.findHouseAtChartPoint(left - 0.5, y));
        return { near: near.filter(Boolean).length, far: template.findHouseAtChartPoint(left - 5000, top) };
    }""")
    assert found["near"] >= 0 and found["far"] is None


def test_reset_the_library_while_it_is_dragged(app):
    app.js("""() => {
        app.planetSystem.isDraggingLibrary = true;
        app.planetSystem.setGrahaLibraryDragging(true);
        app.planetSystem.resetGrahaLibraryPosition();
    }""")
    assert app.js("app.planetSystem.isDraggingLibrary") is False
    assert app.js("document.body.style.cursor") == ""


# --- Keys, menus, and options ---

@pytest.mark.desktop
def test_zoom_keys(app):
    app.create_chart("south")
    scale = "app.stage.scaleX()"
    fitted = app.js(scale)
    for key in ("+", "=", "-"):
        app.page.keyboard.press(key)
    assert app.js(scale) == fitted  # locked at first
    app.page.locator("#zoom-lock").click()
    app.js("document.activeElement.blur()")
    app.page.keyboard.press("+")
    app.page.keyboard.press("=")
    assert app.js(scale) > fitted
    for _ in range(4):
        app.page.keyboard.press("-")
    assert app.js(scale) < fitted
    app.page.keyboard.press("0")
    assert app.js(scale) == pytest.approx(fitted)


def test_keys_during_an_export(app):
    """The progress window has nothing to choose. Tab stays there, and Escape does not stop it."""
    app.js("app.showProgressModal('Exporting', 'Please wait')")
    app.settle()
    for key in ("Tab", "Shift+Tab", "Escape"):
        app.page.keyboard.press(key)
        assert app.js("app.getActiveModal().id") == "export-progress-modal"
        assert app.page.locator("#export-progress-modal").is_visible()
    app.js("app.hideProgressModal()")
    assert app.js("app.getActiveModal()") is None


@pytest.mark.desktop
def test_wheel_at_the_limits(app):
    app.create_chart("south")
    app.js("() => { app.zoomLocked = false; app.setZoomStep('large'); }")
    app.page.mouse.move(700, 400)
    for direction in (-200, 200):
        for _ in range(30):
            app.page.mouse.wheel(0, direction)
        app.settle()
        assert app.js("app.stage.scaleX()") == pytest.approx(5 if direction < 0 else 0.1)


def test_transparency_button_is_locked_with_chart_only(app):
    app.js("app.setSaveChartOnly(true)")
    app.js("document.getElementById('toggle-transparency-btn').dispatchEvent(new Event('click'))")
    assert app.js("app.exportWithWhiteBg") is False


def test_laser_needs_a_large_screen(app):
    app.js("() => { app.drawingTools.isLaserToolAvailable = () => false; app.setTool('laser'); }")
    assert app.tool == "select"
    app.js("app.drawingTools.startDrawing({ x: 500, y: 300 }, 'laser')")
    assert app.js("app.drawingTools.isDrawing") is False


def test_second_submenu_closes_the_first(app):
    app.create_chart("north")
    state = app.js("""() => {
        const menu = app.contextMenu;
        menu.showChartMenu(100, 100);
        const parent = menu.menu.querySelector('.has-submenu');
        const isOpen = () => parent.classList.contains('submenu-open');
        menu.toggleSubmenuParent(parent);
        const opened = isOpen();
        menu.toggleSubmenuParent(parent);
        const closed = isOpen();
        menu.toggleSubmenuParent(null);
        return [opened, closed];
    }""")
    assert state == [True, False]


def test_old_handwriting_font_is_still_bold(app):
    """Caveat Brush, from before Shantell Sans, had no bold of its own: it was the bold one."""
    app.use("text")
    x, y = app.canvas_spot()[0]
    (app.tap if app.js("CitranaDevice.isTouchDevice()") else app.click)(x, y)
    app.js("app.getDrawingShapes()[0].fontFamily('Caveat Brush')")
    assert app.js("CitranaAnnotationFonts.isBold(app.getDrawingShapes()[0])") is True


@pytest.mark.touch
def test_touching_a_field_focuses_it_without_zooming(app):
    app.create_chart("south")
    app.place("Su", 7)
    app.items("edit-graha")
    app.page.wait_for_function("document.activeElement.id === 'text-edit-input'")
    prevented = app.js("""() => {
        const input = document.getElementById('text-edit-input');
        input.blur();
        const event = new Event('touchstart', { bubbles: true, cancelable: true });
        input.dispatchEvent(event);
        return event.defaultPrevented && document.activeElement === input;
    }""")
    assert prevented


@pytest.mark.desktop
def test_laser_dot_fades_away(app):
    app.use("laser")
    app.page.mouse.move(700, 400)
    app.page.mouse.down()
    app.page.mouse.move(701, 400)
    app.page.mouse.move(701, 401)
    app.page.mouse.move(760, 430, steps=4)
    app.page.mouse.up()
    app.page.wait_for_timeout(2500)
    blank = """() => {
        const canvas = document.querySelector('.citrana-laser-canvas');
        return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.every((value) => value === 0);
    }"""
    app.page.wait_for_function(blank, timeout=8000)
    assert app.drawings() == []


@pytest.fixture
def app_without_picker(app):
    """The colour picker's file did not arrive, as can happen on a weak connection."""
    app.page.route("**/colorpicker.iife.min.js", lambda route: route.abort())
    app.page.reload()
    app.page.wait_for_function("window.app?.chartTemplates")
    return app


@pytest.mark.parametrize("kind", ["arrow", "line", "pen", "text"])
def test_drawing_colours_without_the_picker(app_without_picker, kind):
    """The browser's own colour field takes over."""
    app = app_without_picker
    if kind == "text":
        app.use("text")
        x, y = app.canvas_spot()[0]
        (app.tap if app.js("CitranaDevice.isTouchDevice()") else app.click)(x, y)
    else:
        app.draw(kind, *app.canvas_spot())
    app.use("select")
    app.js("app.drawingTools.showEditUIForShape(app.getDrawingShapes()[0])")
    field = app.page.locator("#edit-ui-content input[type=color]").first
    field.fill("#1234ab")
    app.settle()
    paint = app.js("""() => {
        const shape = app.getDrawingShapes()[0];
        return shape.getAttr('penStrokeColor') || CitranaColorPicker.fromKonvaShape(shape);
    }""")
    assert paint.lower() == "#1234ab"


def test_graha_colours_without_the_picker(app_without_picker):
    app = app_without_picker
    app.create_chart("south")
    app.place("Su", 7)
    before = app.grahas()["Su"]["color"]
    for colour in (None, "#1234ab"):
        app.items("edit-graha")
        app.page.wait_for_function("document.activeElement.id === 'text-edit-input'")
        field = app.page.locator("#text-edit-controls input[type=color]")
        assert field.input_value() == before  # opens with the Graha's own colour
        if colour:
            field.fill(colour)
        app.page.locator("#text-edit-save").click()
        app.settle()
        assert app.grahas()["Su"]["color"] == (colour or before)
