"""Editing what is already on the canvas: the edit bars, Canvas Items, and double-tap."""
import pytest

GRAHA_BAR = "#text-edit-controls"
STYLE_BAR = "#edit-ui-container"


@pytest.fixture
def graha_bar(app):
    """A chart with one Graha whose edit bar is open."""
    app.create_chart("south")
    app.place("Su", 6)
    app.items("edit-graha")
    app.page.wait_for_function("document.activeElement.id === 'text-edit-input'")
    return app.page.locator(GRAHA_BAR)


# --- Graha edit bar ---

def test_graha_bar_cancel(app, graha_bar):
    app.page.locator("#text-edit-input").fill("Wrong")
    app.page.locator("#text-edit-retrograde").click()
    app.page.locator("#text-edit-cancel").click()
    app.settle()
    assert not graha_bar.is_visible()
    assert (app.grahas()["Su"]["label"], app.grahas()["Su"]["retrograde"]) == ("Su", False)
    # The canvas shows the old text again too
    assert app.js("app.contextMenu.findPlanetTextNode(6, app.contextMenu.getActiveChartTemplate().getHouseData()[6].planets[0].id).text()") == "Su"


def test_graha_bar_delete(app, graha_bar):
    app.page.locator("#text-edit-delete").click()
    app.settle()
    assert not graha_bar.is_visible()
    assert app.grahas() == {}
    app.undo()
    assert list(app.grahas()) == ["Su"]


@pytest.mark.desktop
def test_graha_bar_saves_when_clicking_elsewhere(app, graha_bar):
    app.page.locator("#text-edit-input").fill("Su-12")
    app.click(1200, 400)
    assert not graha_bar.is_visible()
    assert app.grahas()["Su"]["label"] == "Su-12"


def test_graha_label_is_limited_to_eight_characters(app, graha_bar):
    field = app.page.locator("#text-edit-input")
    field.fill("")
    field.press_sequentially("123456789")
    assert field.input_value() == "12345678"


def test_empty_graha_label_is_not_saved(app, graha_bar):
    app.page.locator("#text-edit-input").fill("")
    app.page.locator("#text-edit-save").click()
    app.settle()
    assert app.grahas()["Su"]["label"] == "Su"


# --- Style bar ---

@pytest.mark.parametrize("tool", ["arrow", "line", "pen"])
def test_style_bar_thickness_and_delete(app, tool):
    app.draw(tool, *app.canvas_spot())
    app.items("edit-annotation")
    bar = app.page.locator(STYLE_BAR)
    thickness = """() => {
        const s = app.getDrawingShapes()[0];
        return s.getAttr('arrowStrokeWidth') ?? s.getAttr('penBaseWidth') ?? s.strokeWidth();
    }"""
    for _ in range(3):
        bar.get_by_title("Increase thickness").click()
    assert bar.locator(".edit-value").inner_text() == "7"
    assert app.js(thickness) == 7
    bar.get_by_title("Decrease thickness").click()
    assert bar.locator(".edit-value").inner_text() == "6"

    bar.get_by_title("Delete").click()
    app.settle()
    assert app.drawings() == []
    assert not bar.is_visible()
    app.undo()
    assert app.drawings() == [tool]


def test_one_styling_session_is_one_undo_step(app):
    app.draw("line", *app.canvas_spot())
    app.items("edit-annotation")
    for _ in range(4):
        app.page.get_by_title("Increase thickness").click()
    app.js("app.drawingTools.editUI.hide()")
    app.undo()
    assert app.js("app.getDrawingShapes()[0].strokeWidth()") == 4


# --- Canvas Items ---

def test_canvas_items_select_buttons(app):
    app.create_chart("south")
    app.place("Su", 6)
    app.draw("line", *app.canvas_spot())

    app.items("select-bhava", '[data-house="3"]')
    assert app.selected() == {"type": "bhava", "houseNumber": 3}
    app.items("select-graha")
    assert (app.selected()["type"], app.selected()["houseNumber"]) == ("graha", 6)
    app.items("clear-selection")
    assert app.selected() is None
    app.items("select-annotation")
    assert app.selected()["type"] == "annotation"


@pytest.mark.parametrize("tool,default", [("text", "Double-click to edit"), ("heading", "Rashi Chart 1\nD1")])
def test_canvas_items_edit_text(app, tool, default):
    add_text(app, tool)
    app.items("edit-annotation-text")
    editor = app.page.locator(".konva-textarea")
    editor.fill("New words")
    app.page.keyboard.press("Enter")
    app.settle()
    text = "app.getDrawingShapes()[0].text()"
    assert app.js(text) == "New words"
    app.undo()
    assert app.js(text) == default


def test_canvas_items_section_buttons(app):
    app.create_chart("north")
    app.page.locator("#items-menu-btn").click()
    app.page.locator('[data-items-section="annotations"]').click()
    app.page.wait_for_function("""() => {
        const list = document.getElementById('items-modal-body').getBoundingClientRect();
        const section = document.getElementById('items-section-annotations').getBoundingClientRect();
        return section.top >= list.top - 1 && section.top < list.bottom;
    }""")


@pytest.mark.parametrize("hold", [0, 300], ids=["quick", "slow"])
@pytest.mark.parametrize("tool", ["text", "heading"])
def test_adding_text_can_be_undone_however_long_the_press(app, tool, hold):
    app.create_chart("south")
    app.use(tool)
    (x, y), _ = app.canvas_spot()
    if app.js("'ontouchstart' in window"):
        app.touch("touchstart", x, y)
        app.page.wait_for_timeout(hold)
        app.touch("touchend", x, y)
    else:
        app.page.mouse.move(x, y)
        app.page.mouse.down()
        app.page.wait_for_timeout(hold)
        app.page.mouse.up()
    app.page.wait_for_function("app.currentTool === 'select'")
    app.settle()
    assert app.drawings() == [tool]
    app.undo()
    assert app.drawings() == []
    assert app.chart == "south-indian"
    app.redo()
    assert app.drawings() == [tool]


# --- Double-click and double-tap ---

def add_text(app, tool):
    app.use(tool)
    (x, y), _ = app.canvas_spot()
    if app.js("'ontouchstart' in window"):
        app.tap(x, y)
    else:
        app.click(x, y)
    app.page.wait_for_function("app.currentTool === 'select'")
    app.settle()


@pytest.mark.desktop
def test_double_click_opens_the_right_editor(app):
    app.create_chart("south")
    app.place("Su", 6)
    app.page.mouse.dblclick(*app.graha_point("Su"))
    app.page.locator(GRAHA_BAR).wait_for()
    app.page.locator("#text-edit-cancel").click()

    app.draw("pen", *app.canvas_spot())
    app.use("select")
    app.page.mouse.dblclick(*app.middle("pen"))
    app.page.locator(STYLE_BAR).wait_for()


@pytest.mark.touch
@pytest.mark.parametrize("tool", ["arrow", "line", "pen"])
def test_double_tap_a_drawing_opens_the_style_bar(app, tool):
    app.draw(tool, *app.canvas_spot())
    app.use("select")
    app.page.wait_for_timeout(600)
    app.tap(*app.middle(tool), times=2)
    app.page.locator(STYLE_BAR).wait_for()
    assert app.js("app.drawingTools.editUI.currentTool") == tool

    # Touching elsewhere closes it
    app.page.wait_for_timeout(150)
    app.tap(200, 520)
    assert not app.page.locator(STYLE_BAR).is_visible()


@pytest.mark.touch
def test_double_tap_a_graha_opens_the_graha_bar(app):
    app.create_chart("south")
    app.place("Su", 6)
    app.tap(*app.graha_point("Su"), times=2)
    app.page.locator(GRAHA_BAR).wait_for()


@pytest.mark.touch
@pytest.mark.parametrize("tool", ["text", "heading"])
def test_double_tap_text_to_edit_it(app, tool):
    add_text(app, tool)
    app.page.wait_for_timeout(600)
    app.tap(*app.middle(tool), times=2)
    editor = app.page.locator(".konva-textarea")
    editor.wait_for()
    app.page.wait_for_timeout(200)
    editor.fill("Tapped")
    app.page.keyboard.press("Enter")
    app.settle()
    assert app.js("app.getDrawingShapes()[0].text()") == "Tapped"
