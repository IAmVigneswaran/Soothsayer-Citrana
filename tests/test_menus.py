"""The context menu: right-click with a mouse, long-press by touch."""
import pytest

MENU = "#context-menu"


def right_click(app, point, action, extra=""):
    app.click(*point, button="right")
    app.page.locator(f'{MENU} [data-action="{action}"]{extra}').click()
    app.settle()


@pytest.mark.desktop
@pytest.mark.parametrize("kind", ["south", "north"])
def test_create_chart(app, kind):
    right_click(app, (900, 400), f"create-{kind}-indian")
    assert app.chart == f"{kind}-indian"
    assert not app.page.locator(MENU).is_visible()


@pytest.mark.desktop
def test_south_set_as_lagna(app):
    app.create_chart("south")
    right_click(app, app.bhava_point(6), "set-lagna")
    assert app.js("app.chartTemplates.getChartData().lagnaHouse") == 6


@pytest.mark.desktop
def test_north_set_as_first_bhava(app):
    app.create_chart("north")
    right_click(app, app.bhava_point(4), "set-first-house")
    assert app.js("app.chartTemplates.getChartData().lagnaHouse") == 4


@pytest.mark.desktop
def test_north_set_lagna_from_the_flyout(app):
    app.create_chart("north")
    app.click(1200, 400, button="right")
    app.page.locator(f'{MENU} [data-action="set-lagna-parent"]').hover()
    app.page.locator(f'{MENU} .context-submenu [data-house="9"]').click()
    app.settle()
    assert app.js("app.chartTemplates.getChartData().lagnaHouse") == 9


@pytest.mark.desktop
@pytest.mark.parametrize("kind", ["south", "north"])
def test_clear_bhava(app, kind):
    app.create_chart(kind)
    app.place("Su", 7)
    app.place("Mo", 4)
    b = app.bhava_point(7)
    # Click inside the Bhava, but beside the Graha
    right_click(app, (b[0] - 35, b[1] + (0 if kind == "north" else 30)), "clear-house")
    assert list(app.grahas()) == ["Mo"]
    app.undo()
    assert set(app.grahas()) == {"Su", "Mo"}


@pytest.mark.desktop
@pytest.mark.parametrize("kind", ["south", "north"])
def test_edit_and_delete_graha(app, kind):
    app.create_chart(kind)
    app.place("Su", 7)
    right_click(app, app.graha_point("Su"), "rename-planet")
    field = app.page.locator("#text-edit-input")
    app.page.wait_for_function("document.activeElement.id === 'text-edit-input'")
    field.fill("Ravi")
    app.page.keyboard.press("Enter")
    app.settle()
    assert app.grahas()["Su"]["label"] == "Ravi"

    right_click(app, app.graha_point("Su"), "delete-planet")
    assert app.grahas() == {}
    app.undo()
    assert app.grahas()["Su"]["label"] == "Ravi"


@pytest.mark.desktop
def test_cancelled_edit_changes_nothing(app):
    app.create_chart("south")
    app.place("Su", 7)
    right_click(app, app.graha_point("Su"), "rename-planet")
    app.page.wait_for_function("document.activeElement.id === 'text-edit-input'")
    app.page.locator("#text-edit-input").fill("Wrong")
    app.page.keyboard.press("Escape")
    app.settle()
    assert app.grahas()["Su"]["label"] == "Su"


@pytest.mark.desktop
def test_reset_and_clear_ask_first(app):
    app.create_chart("south")
    app.place("Su", 7)
    for action in ("reset-chart", "clear-chart"):
        right_click(app, (1200, 400), action)
        app.page.locator("#confirmation-no").click()
        assert app.chart == "south-indian"
        assert list(app.grahas()) == ["Su"]

    right_click(app, (1200, 400), "reset-chart")
    app.confirm()
    assert app.grahas() == {}


@pytest.mark.desktop
def test_no_menu_while_a_drawing_tool_is_active(app):
    app.use("arrow")
    app.click(900, 400, button="right")
    assert not app.page.locator(MENU).is_visible()


@pytest.mark.desktop
def test_switched_off_menu_stays_closed(app):
    app.items("toggle-context-menu")
    app.page.locator("#items-modal-close").click()
    app.click(900, 400, button="right")
    assert not app.page.locator(MENU).is_visible()


@pytest.mark.touch
def test_long_press(app):
    app.create_chart("south")
    point = app.bhava_point(6)

    # Off by default on touch devices
    app.touch("touchstart", *point)
    app.page.wait_for_timeout(650)
    app.touch("touchend", *point)
    assert not app.page.locator(MENU).is_visible()

    app.items("toggle-context-menu")
    app.page.locator("#items-modal-close").click()
    app.settle()
    app.touch("touchstart", *point)
    app.page.wait_for_timeout(650)
    assert "Set as Lagna" in app.page.locator(MENU).inner_text()


def panel(app, action, extra=""):
    return app.page.locator(f'#items-modal-body [data-action="{action}"]{extra}')


def is_open(app):
    return app.page.locator("#items-modal").is_visible()


@pytest.mark.parametrize("kind", ["south", "north"])
def test_canvas_items_stays_open_for_more_of_the_same(app, kind):
    app.create_chart(kind)
    for abbr, bhava in (("Su", 2), ("Mo", 5), ("Ma", 5), ("Ju", 9)):
        app.place(abbr, bhava)
    app.page.locator("#items-menu-btn").click()
    for left in (3, 2):
        panel(app, "delete-graha").first.click()
        assert is_open(app)
        assert len(app.grahas()) == left
        assert panel(app, "delete-graha").count() == left  # the list keeps up
    panel(app, "set-lagna" if kind == "south" else "set-first-house").nth(3).click()
    assert is_open(app)
    while panel(app, "delete-graha").count():
        panel(app, "delete-graha").first.click()
    assert is_open(app)
    assert app.grahas() == {}
    app.page.locator("#items-modal-close").click()
    app.undo()
    assert len(app.grahas()) == 1  # each one is its own step


def test_canvas_items_clears_bhavas_one_after_another(app):
    app.create_chart("south")
    app.place("Su", 2)
    app.place("Mo", 5)
    app.page.locator("#items-menu-btn").click()
    for bhava in (2, 5):
        panel(app, "clear-house", f'[data-house="{bhava}"]').click()
        assert is_open(app)
    assert app.grahas() == {}
    panel(app, "clear-selection").click()
    panel(app, "reset-graha-library-position").click()
    assert is_open(app)


def test_canvas_items_keeps_your_place(app):
    app.create_chart("south")
    for i, abbr in enumerate(("Su", "Mo", "Ma", "Me", "Ju", "Ve", "Sa")):
        app.place(abbr, i + 1)
    app.page.locator("#items-menu-btn").click()
    third = panel(app, "delete-graha").nth(2)
    third.scroll_into_view_if_needed()
    third.focus()
    before = app.js("document.getElementById('items-modal-body').scrollTop")
    names = [button.get_attribute("aria-label") or "" for button in panel(app, "delete-graha").all()]
    assert before > 0 and len(names) == 7
    app.page.keyboard.press("Enter")
    app.settle()
    assert app.js("document.getElementById('items-modal-body').scrollTop") == pytest.approx(before, abs=1)
    assert len(app.grahas()) == 6
    index = app.js("[...document.querySelectorAll('#items-modal-body [data-action=delete-graha]')].indexOf(document.activeElement)")
    assert index == 2


def test_canvas_items_closes_when_the_canvas_is_next(app):
    app.page.locator("#items-menu-btn").click()
    panel(app, "create-south-indian").click()
    assert not is_open(app)
    app.place("Su", 2)
    for action in ("select-bhava", "select-graha", "edit-graha", "toggle-presentation-view"):
        app.page.locator("#items-menu-btn").click()
        panel(app, action).first.click()
        assert not is_open(app), action
        app.settle()
        if action == "edit-graha":
            app.page.locator("#text-edit-cancel").click()
