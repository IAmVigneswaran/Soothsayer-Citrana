import pytest

LIBRARY = "#graha-library"


def middle_of(app, selector):
    b = app.page.locator(selector).bounding_box()
    return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2


def shown(app):
    return app.js("[...document.querySelectorAll('.planet-item')].map((item) => item.dataset.planet)")


@pytest.mark.touch
@pytest.mark.parametrize("kind", ["south", "north"])
def test_drag_graha_from_library_by_touch(app, kind):
    app.create_chart(kind)
    item = '.planet-item[data-planet="Mo"]'
    app.touch_drag(middle_of(app, item), app.bhava_point(1), selector=item)
    assert app.grahas()["Mo"]["bhava"] == 1
    assert app.page.locator(".planet-drag-preview").count() == 0


@pytest.mark.touch
def test_touch_drop_outside_the_chart_places_nothing(app):
    app.create_chart("south")
    item = '.planet-item[data-planet="Mo"]'
    app.touch_drag(middle_of(app, item), (180, 90), selector=item)
    assert app.grahas() == {}
    assert app.page.locator(".planet-drag-preview").count() == 0


@pytest.mark.touch
def test_swipe_between_pages(app):
    dots = f"{LIBRARY} .page-dots"
    first = shown(app)
    x, y = middle_of(app, dots)
    app.touch_drag((x + 40, y), (x - 40, y), selector=dots)
    assert app.js("app.planetSystem.currentPage") == 2
    assert shown(app) != first
    app.touch_drag((x - 40, y), (x + 40, y), selector=dots)
    assert shown(app) == first
    # A small movement is not a swipe
    app.touch_drag((x, y), (x - 15, y), selector=dots)
    assert shown(app) == first


def test_pages_hold_sixty_different_grahas(app):
    everything = []
    for page in range(1, 6):
        app.page.locator(f"{LIBRARY} .page-dot").nth(page - 1).click()
        assert len(shown(app)) == 12
        everything += shown(app)
    assert len(set(everything)) == 60


@pytest.mark.desktop
def test_number_keys_switch_pages(app):
    for page in (3, 5, 1):
        app.page.keyboard.press(str(page))
        assert app.js("app.planetSystem.currentPage") == page


def test_all_sixty_grahas_survive_undo(app):
    app.create_chart("south")
    app.js("""() => {
        const library = app.planetSystem;
        const all = [1, 2, 3, 4, 5].flatMap((page) => Object.keys(library.pages[page - 1]));
        all.forEach((abbr, i) => library.placePlanetInHouse(abbr, (i % 12) + 1));
        app.recordHistory('Test');
    }""")
    before = app.grahas()
    assert len(before) == 60
    app.items("reset-chart")
    app.confirm()
    app.undo()
    assert app.grahas() == before


def test_same_graha_can_be_placed_twice(app):
    app.create_chart("south")
    app.place("Su", 1)
    app.place("Su", 5)
    assert app.js("Object.values(app.contextMenu.getActiveChartTemplate().getHouseData()).flatMap((h) => h.planets || []).length") == 2


@pytest.mark.desktop
def test_click_a_bhava_to_choose_the_next_drop(app):
    app.create_chart("south")
    app.click(*app.bhava_point(3))
    x, y = app.bhava_point(8)
    for abbr in ("Mo", "Ma"):
        app.page.drag_and_drop(f'.planet-item[data-planet="{abbr}"]', "#canvas-container", target_position={"x": x, "y": y})
        app.settle()
    # The first goes to the chosen Bhava, the next one to where it was dropped
    assert app.grahas()["Mo"]["bhava"] == 3
    assert app.grahas()["Ma"]["bhava"] == 8


def test_hide_library_and_remember_it(app):
    library = app.page.locator(LIBRARY)
    app.items("toggle-graha-library")
    app.page.locator("#items-modal-close").click()
    assert not library.is_visible()
    app.reload()
    assert not library.is_visible()
    app.items("toggle-graha-library")
    app.page.locator("#items-modal-close").click()
    assert library.is_visible()


@pytest.mark.desktop
def test_move_library_and_reset(app):
    library = app.page.locator(LIBRARY)
    before = library.bounding_box()
    x, y = middle_of(app, f"{LIBRARY} .planet-library-header")
    app.drag((x, y), (x + 200, y + 100))
    moved = library.bounding_box()
    assert moved["x"] == pytest.approx(before["x"] + 200, abs=2)
    assert moved["y"] == pytest.approx(before["y"] + 100, abs=2)

    # It cannot be lost off the edge of the screen
    x, y = middle_of(app, f"{LIBRARY} .planet-library-header")
    app.drag((x, y), (1279, 799))
    edge = library.bounding_box()
    assert edge["x"] + edge["width"] <= 1281 and edge["y"] + edge["height"] <= 801

    app.items("reset-graha-library-position")
    assert library.bounding_box() == before


def drag_sun_to(app, x, y):
    """With the mouse, or a finger on touch screens."""
    item = '.planet-item[data-planet="Su"]'
    if app.js("CitranaDevice.isTouchDevice()"):
        app.touch_drag(middle_of(app, item), (x, y), selector=item)
    else:
        app.page.drag_and_drop(item, "#canvas-container", target_position={"x": x, "y": y})
        app.settle()


def test_graha_on_an_empty_canvas_asks_for_a_chart(app):
    notice = app.page.locator("#confirmation-modal")
    x, y = app.canvas_spot()[0]
    drag_sun_to(app, x, y)
    text = notice.inner_text()
    assert "Create a Chart First" in text
    assert ("Canvas Items" if app.js("!CitranaDevice.hasFinePointer()") else "Right-click") in text
    assert app.page.locator(".planet-drag-preview").count() == 0
    app.page.locator("#confirmation-yes").click()
    assert not notice.is_visible()
    # With a chart, the same drag places it, or does nothing beside the chart, without a word
    app.create_chart("south")
    drag_sun_to(app, *app.bhava_point(1))
    assert app.grahas()["Su"]["bhava"] == 1
    assert not notice.is_visible()
    # And it asks again once the chart is gone
    app.js("app.clearChart()")
    drag_sun_to(app, x, y)
    assert "Create a Chart First" in notice.inner_text()


@pytest.mark.desktop
def test_empty_canvas_message_without_the_right_click_menu(app):
    app.js("app.contextMenu.toggleCanvasContextMenu()")
    drag_sun_to(app, *app.canvas_spot()[0])
    assert "Canvas Items" in app.page.locator("#confirmation-modal").inner_text()


@pytest.mark.touch
def test_letting_go_over_the_library_says_nothing(app):
    item = '.planet-item[data-planet="Su"]'
    x, y = middle_of(app, item)
    app.touch_drag((x, y), (x + 30, y + 10), selector=item)
    assert not app.page.locator("#confirmation-modal").is_visible()
