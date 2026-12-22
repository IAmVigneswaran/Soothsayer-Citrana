import pytest


@pytest.mark.parametrize("kind", ["south", "north"])
def test_create_and_clear_chart(app, kind):
    app.create_chart(kind)
    assert app.chart == f"{kind}-indian"

    app.items("clear-chart")
    assert "cannot be undone" not in app.page.locator("#confirmation-message").inner_text()
    app.confirm()
    assert app.chart is None

    app.undo()
    assert app.chart == f"{kind}-indian"


@pytest.mark.desktop
def test_drag_graha_from_library(app):
    app.create_chart("south")
    x, y = app.bhava_point(7)
    app.page.drag_and_drop('.planet-item[data-planet="Mo"]', "#canvas-container", target_position={"x": x, "y": y})
    app.settle()
    assert app.grahas()["Mo"]["bhava"] == 7


@pytest.mark.parametrize("kind", ["south", "north"])
def test_drag_graha_to_another_bhava(app, kind):
    app.create_chart(kind)
    app.place("Su", 1)
    app.swipe(app.graha_point("Su"), app.bhava_point(7))
    assert app.grahas()["Su"]["bhava"] == 7

    app.undo()
    assert app.grahas()["Su"]["bhava"] == 1
    app.redo()
    assert app.grahas()["Su"]["bhava"] == 7


def test_north_dragged_graha_takes_the_rashi_of_its_bhava(app):
    app.create_chart("north")
    app.place("Su", 1)
    app.swipe(app.graha_point("Su"), app.bhava_point(4))
    assert app.grahas()["Su"]["rashi"] == 4

    # Lagna in Rashi 4 brings that Rashi, and the Graha in it, to the first Bhava
    app.items("set-lagna", '[data-house="4"]')
    assert app.grahas()["Su"]["bhava"] == 1


def test_south_grahas_stay_in_place_when_lagna_changes(app):
    app.create_chart("south")
    app.place("Su", 2)
    app.items("set-lagna", '[data-house="5"]')
    assert app.grahas()["Su"]["bhava"] == 2
    assert app.js("app.chartTemplates.southIndianTemplate.getBhavaNumberForHouse(5)") == 1


@pytest.mark.parametrize("kind", ["south", "north"])
def test_edited_graha_survives_undo_and_redo(app, kind):
    app.create_chart(kind)
    app.place("Su", 3)
    app.items("edit-graha")
    # The app moves the cursor into the field shortly after opening the bar
    app.page.wait_for_function("document.activeElement.id === 'text-edit-input'")
    app.page.locator("#text-edit-input").fill("Su-20")
    app.page.locator("#text-edit-retrograde").click()
    app.js("CitranaColorPicker.setValue(document.getElementById('text-edit-color'), '#123456', true)")
    app.page.locator("#text-edit-save").click()
    app.settle()

    edited = app.grahas()["Su"]
    assert (edited["label"], edited["retrograde"]) == ("Su-20", True)
    assert edited["color"].lower() == "#123456"

    app.place("Mo", 5)
    app.undo()
    assert app.grahas() == {"Su": edited}


@pytest.mark.desktop
@pytest.mark.parametrize("kind", ["south", "north"])
def test_nothing_is_left_behind_where_a_graha_was(app, kind):
    app.create_chart(kind)
    app.place("Su", 1)
    old_spot = app.graha_point("Su")
    app.drag(old_spot, app.bhava_point(7))

    app.click(*old_spot, button="right")
    menu = app.page.locator("#context-menu")
    assert "Bhava" in menu.inner_text()
    assert "Graha" not in menu.inner_text()


@pytest.mark.desktop
@pytest.mark.parametrize("kind", ["south", "north"])
def test_select_and_delete_graha(app, kind):
    app.create_chart(kind)
    app.place("Su", 1)
    app.click(*app.graha_point("Su"))
    assert app.selected()["type"] == "graha"

    # Placing another Graha in the same Bhava redraws it — the selection must survive
    app.place("Mo", 1)
    assert app.selected()["type"] == "graha"
    outlines = "app.layer.find((n) => n.name() === 'selection-pill').length"
    assert app.js(outlines) == 1
    app.js("app.clearCanvasSelection()")
    assert app.js(outlines) == 0
    app.click(*app.graha_point("Su"))

    app.page.keyboard.press("Delete")
    app.settle()
    assert list(app.grahas()) == ["Mo"]


def test_clear_bhava_and_reset_chart(app):
    app.create_chart("south")
    app.place("Su", 1)
    app.place("Mo", 2)
    app.items("clear-house", '[data-house="1"]')
    assert list(app.grahas()) == ["Mo"]

    app.items("reset-chart")
    app.confirm()
    assert app.grahas() == {}
    assert app.chart == "south-indian"


@pytest.mark.desktop
def test_centre_label_can_be_emptied(app):
    app.create_chart("south")
    label = "app.layer.findOne((n) => n.name() === 'center-label-text')"
    p = app.js(f"(() => {{ const r = {label}.getClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }})()")
    app.page.mouse.dblclick(*p)
    app.page.locator(".konva-textarea").fill("")
    app.page.keyboard.press("Enter")
    app.place("Su", 1)

    app.undo()
    assert app.js(f"{label}.text()") == ""
    # One edit is one undo step
    app.undo()
    assert app.js(f"{label}.text()") == "Rashi Chart 1\nD1"
