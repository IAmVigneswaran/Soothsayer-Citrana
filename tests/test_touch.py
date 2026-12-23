"""Touch on parts of the page that have their own handling."""
import pytest

pytestmark = pytest.mark.touch
LIBRARY = "#graha-library"


def middle_of(app, selector):
    b = app.page.locator(selector).first.bounding_box()
    return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2


def test_move_the_library(app):
    before = app.page.locator(LIBRARY).bounding_box()
    header = f"{LIBRARY} .planet-library-header"
    x, y = middle_of(app, header)
    app.touch_drag((x, y), (x, y - 150), selector=header)
    after = app.page.locator(LIBRARY).bounding_box()
    assert after["y"] == pytest.approx(before["y"] - 150, abs=3)
    assert (after["width"], after["height"]) == pytest.approx((before["width"], before["height"]), abs=2)
    app.items("reset-graha-library-position")
    assert app.page.locator(LIBRARY).bounding_box() == pytest.approx(before)


@pytest.mark.parametrize("handle", ["start", "end"])
def test_move_one_end_of_an_arrow(app, handle):
    app.draw("arrow", *app.canvas_spot())
    app.tap(*app.middle("arrow"))
    ends = """() => ['startPoint', 'endPoint'].map((end) => {
        const p = app.drawingTools.controlPoints[end].absolutePosition();
        return [p.x, p.y];
    })"""
    before = app.js(ends)
    i = 0 if handle == "start" else 1
    x, y = before[i]
    app.touch_drag((x, y), (x + 30, y + 40))
    after = app.js(ends)
    assert after[i] == pytest.approx([x + 30, y + 40], abs=8)
    assert after[1 - i] == pytest.approx(before[1 - i], abs=1)
    app.undo()
    assert app.drawings() == ["arrow"]


def test_context_menu_by_touch(app):
    app.create_chart("north")
    app.place("Su", 4)
    app.items("toggle-context-menu")
    app.page.locator("#items-modal-close").click()
    app.settle()

    def press(point):
        app.touch("touchstart", *point)
        app.page.wait_for_timeout(600)
        app.touch("touchend", *point)

    def choose(selector):
        app.touch("touchstart", *middle_of(app, selector), selector)
        app.touch("touchend", *middle_of(app, selector), selector)
        app.settle()

    # The Lagna list opens on the first tap and chooses on the second
    press((300, 90))
    choose('#context-menu [data-action="set-lagna-parent"]')
    choose('#context-menu .context-submenu [data-house="6"]')
    assert app.js("app.chartTemplates.getChartData().lagnaHouse") == 6
    app.page.wait_for_timeout(200)

    press(app.graha_point("Su"))
    choose('#context-menu [data-action="delete-planet"]')
    assert app.grahas() == {}


def test_moving_a_finger_cancels_the_long_press(app):
    app.create_chart("south")
    app.items("toggle-context-menu")
    app.page.locator("#items-modal-close").click()
    x, y = app.bhava_point(6)
    app.touch("touchstart", x, y)
    app.touch("touchmove", x + 20, y + 20)
    app.page.wait_for_timeout(650)
    app.touch("touchend", x + 20, y + 20)
    assert not app.page.locator("#context-menu").is_visible()


def test_toolbar_scrolls_to_hidden_tools(app):
    position = "document.getElementById('toolbar-scroll-viewport').scrollLeft"
    assert app.js(position) == 0
    app.page.locator("#toolbar-scroll-next").click()
    app.page.wait_for_function(f"{position} > 60")
    app.page.locator("#toolbar-scroll-prev").click()
    app.page.wait_for_function(f"{position} < 5")


def test_style_bar_scrolls_and_stays_open(app):
    app.use("text")
    app.tap(*app.canvas_spot()[0])
    app.items("style-annotation")
    position = "document.getElementById('edit-ui-scroll-viewport').scrollLeft"
    app.page.locator("#edit-ui-scroll-next").click()
    app.page.wait_for_function(f"{position} > 60")
    app.page.locator("#edit-ui-scroll-prev").click()
    app.page.wait_for_function(f"{position} < 5")

    # Tapping a control must not count as tapping outside
    app.page.get_by_title("Increase font size").tap()
    assert app.js("app.getDrawingShapes()[0].fontSize()") == 18
    assert app.page.locator("#edit-ui-container").is_visible()


def test_pen_stays_active_and_ignores_existing_drawings(app):
    app.draw("pen", *app.canvas_spot())
    app.draw("pen", *app.canvas_spot(down=120))
    assert app.tool == "pen"
    assert app.drawings() == ["pen", "pen"]


def test_pan_with_the_hand_tool(app):
    app.create_chart("south")
    app.use("hand")
    before = app.js("app.stage.x()")
    app.touch_drag((200, 420), (260, 420))
    app.touch("touchend", 260, 420)
    assert app.js("app.stage.draggable()") is False
    assert app.grahas() == {}
    assert app.js("app.stage.x()") == pytest.approx(before + 60, abs=20)


# The numbers and hyphens in these IDs could be taken for the number of a Bhava
IDS = [
    "3f2b8c1e-1234-4abc-9def-aabbccddeeff", "3f2b8c1e-ab12-4567-9def-aabbccddeeff", "3f2b8c1e-ab12-4abc-8123-aabbccddeeff",
    "12345678-1234-4123-8123-123456789012", "abcdefab-cdef-4abc-adef-abcdefabcdef", "mb1x2y3zab4cd",
]


@pytest.mark.parametrize("graha_id", IDS)
@pytest.mark.parametrize("kind", ["south", "north"])
def test_menu_finds_the_graha_whatever_its_id_is(app, kind, graha_id):
    app.create_chart(kind)
    app.js("(id) => app.chartTemplates.addPlanetToHouse('Su', 11, null, id)", graha_id)
    app.place("Mo", 4)
    app.items("toggle-context-menu")
    app.page.locator("#items-modal-close").click()
    app.settle()
    x, y = app.graha_point("Su")
    app.touch("touchstart", x, y)
    app.page.wait_for_function("!document.getElementById('context-menu').classList.contains('hidden')")
    app.touch("touchend", x, y)
    delete = '#context-menu [data-action="delete-planet"]'
    assert app.page.locator(delete).get_attribute("data-house") == "11"
    assert app.page.locator(delete).get_attribute("data-planetid") == graha_id
    app.touch("touchstart", *middle_of(app, delete), delete)
    app.touch("touchend", *middle_of(app, delete), delete)
    app.settle()
    assert list(app.grahas()) == ["Mo"]
