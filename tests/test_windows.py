"""Dialogs: file names, confirmations, errors, and every way of closing them."""
import json

import pytest

from test_sessions import ALERT, session

DIALOG = "#confirmation-modal"
NAME = "#confirmation-filename-input"
PROBLEM = "#confirmation-filename-error"


def open_save_dialog(app, button):
    app.page.locator(button).click()
    app.settle()  # the dialog selects the suggested name just after opening


@pytest.mark.parametrize("button,ending", [("#save-session-btn", ".citrana.json"), ("#export-btn", ".png")])
@pytest.mark.parametrize("typed,saved", [
    ("My chart", "My chart"),
    ("My chart.txt", "My chart"),
    ("Ravi 12.05.1990", "Ravi 12.05.1990"),
    ("Ravi 12/05/1990 10:30", "Ravi 12-05-1990 10-30"),
    ("..hidden", "hidden"),
    ("தமிழ் ஜாதகம்", "தமிழ் ஜாதகம்"),
    ('a<b>"c"?*', "abc"),
    ("x" * 300, "x" * 80),
    ("த" * 300, "த" * 80),
])
def test_file_names(app, button, ending, typed, saved):
    app.create_chart("south")
    open_save_dialog(app, button)
    app.page.locator(NAME).fill(typed)
    # The name Citrana asks for, before the browser makes its own changes
    app.js("""() => {
        const click = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function () { window.askedName = this.download; click.call(this); };
    }""")
    with app.page.expect_download() as download:
        app.page.locator(NAME).press("Enter")
    assert app.js("window.askedName") == saved + ending
    # Safari's engine on Linux, used by GitHub, saves spaces as underscores
    assert download.value.suggested_filename.replace("_", " ") == saved + ending
    app.page.wait_for_function("!app.isExporting && !app.isSessionBusy")


@pytest.mark.parametrize("button", ["#save-session-btn", "#export-btn"])
@pytest.mark.parametrize("typed", ["", "   ", ".citrana.json", ".png", "...", "///"])
def test_empty_file_name_is_refused(app, button, typed):
    app.create_chart("south")
    open_save_dialog(app, button)
    app.page.locator(NAME).fill(typed)
    app.page.locator("#confirmation-yes").click()
    assert app.page.locator(PROBLEM).is_visible()
    assert app.page.locator(DIALOG).is_visible()
    app.page.locator("#confirmation-no").click()
    assert not app.page.locator(DIALOG).is_visible()
    # The message is gone next time
    app.page.locator(button).click()
    assert not app.page.locator(PROBLEM).is_visible()


@pytest.mark.parametrize("opener,window", [
    ("#help-btn", "help"), ("#about-btn", "about"), ("#options-btn", "options"), ("#items-menu-btn", "items"),
])
def test_click_outside_closes(app, opener, window):
    app.page.locator(opener).click()
    dialog = app.page.locator(f"#{window}-modal")
    dialog.wait_for()
    app.page.mouse.click(4, 4)
    assert not dialog.is_visible()


def test_click_outside_closes_welcome(app):
    app.js("app.openModal(document.getElementById('welcome-modal'))")
    app.page.locator("#welcome-modal.active").wait_for()
    app.page.mouse.click(4, 4)
    app.page.wait_for_function("!document.querySelector('#welcome-modal').classList.contains('active')")


@pytest.mark.parametrize("how", ["#confirmation-no", "#confirmation-modal-close", "outside", "Escape"])
def test_cancelling_never_does_the_action(app, how):
    app.create_chart("south")
    app.items("clear-chart")
    if how == "outside":
        app.page.mouse.click(4, 4)
    elif how == "Escape":
        app.page.keyboard.press("Escape")
    else:
        app.page.locator(how).click()
    assert not app.page.locator(DIALOG).is_visible()
    assert app.chart == "south-indian"

    # Nor does it linger for the next dialog
    app.open_session({"name": "bad.txt", "mimeType": "text/plain", "buffer": b"x"})
    app.page.locator(ALERT).wait_for()
    app.page.locator("#confirmation-yes").click()
    assert app.chart == "south-indian"


def test_open_session_button_asks_for_a_file(app):
    app.page.locator("#open-session-btn").click()
    with app.page.expect_file_chooser():
        app.page.locator("#confirmation-yes").click()


def broken(**changes):
    return {**session(), **changes}


OPTIONS = session()["options"]


@pytest.mark.parametrize("content", [
    pytest.param(b"", id="empty"),
    pytest.param(b"not json", id="not-json"),
    pytest.param(b"[]", id="list"),
    pytest.param(b"null", id="null"),
    pytest.param(json.dumps(broken(version=99)).encode(), id="newer-version"),
    pytest.param(json.dumps(broken(chartData=None)).encode(), id="no-chart"),
    pytest.param(json.dumps(broken(options=None)).encode(), id="no-options"),
    pytest.param(json.dumps(broken(options={**OPTIONS, "zoomStep": "huge"})).encode(), id="bad-zoom-step"),
    pytest.param(json.dumps(broken(options={**OPTIONS, "saveChartOnly": "yes"})).encode(), id="bad-option"),
    pytest.param(json.dumps(broken(options={**OPTIONS, "maandiAspects": "7"})).encode(), id="bad-aspects"),
    pytest.param(json.dumps(broken(drawingData={})).encode(), id="drawings-not-a-list"),
    pytest.param(json.dumps(session(lagnaHouse=13)).encode(), id="lagna-13"),
    pytest.param(json.dumps(session(lagnaHouse="4")).encode(), id="lagna-text"),
    pytest.param(json.dumps(session(centerLabel=5)).encode(), id="label-number"),
    pytest.param(json.dumps(session(planetsByHouse=[])).encode(), id="grahas-list"),
    pytest.param(json.dumps(session(planetsByHouse={"13": []})).encode(), id="bhava-13"),
    pytest.param(json.dumps(session(planetsByHouse={"1": [{"abbr": "Su", "rashiNumber": 0}]})).encode(), id="rashi-0"),
])
def test_unreadable_sessions(app, content):
    app.create_chart("north")
    app.place("Su", 3)
    before = app.grahas()
    app.open_session({"name": "test.citrana.json", "mimeType": "application/json", "buffer": content})
    app.page.locator(ALERT).wait_for()
    assert app.page.locator("#confirmation-message").inner_text()
    app.page.locator("#confirmation-yes").click()
    assert app.grahas() == before


def test_damaged_drawings_do_not_break_the_app(app):
    """Right shape on the outside, nonsense inside: it may be refused, but nothing may be stuck."""
    drawings = [{"className": kind, "attrs": {"name": f"drawing-{tool}", "points": points}}
                for kind, tool in (("Line", "line"), ("Line", "arrow"), ("Arrow", "arrow"), ("Shape", "pen"), ("Text", "text"))
                for points in ([], [1], "x", None)]
    for drawing in drawings:
        data = {**session(), "drawingData": [drawing]}
        app.open_session({"name": "t.citrana.json", "mimeType": "application/json", "buffer": json.dumps(data).encode()})
        app.page.wait_for_timeout(120)
        if app.page.locator(f"{DIALOG}.active").is_visible():
            app.page.locator("#confirmation-yes").click()
        app.page.wait_for_function("!app.isSessionBusy")
        app.settle()
    app.js("app.clearChart()")
    app.create_chart("south")
    app.draw("line", *app.canvas_spot())
    assert "line" in app.drawings()


def test_failed_export_recovers(app):
    app.create_chart("south")
    app.js("""() => {
        window.realToDataURL = app.stage.toDataURL;
        app.stage.toDataURL = () => { throw new Error('No memory'); };
    }""")
    app.page.locator("#export-btn").click()
    app.page.locator("#confirmation-yes").click()
    app.page.wait_for_function("document.getElementById('export-progress-text').textContent.includes('failed')")
    app.page.wait_for_function("!app.isExporting")
    app.js("() => { app.stage.toDataURL = window.realToDataURL; }")
    assert app.download("#export-btn").suggested_filename.endswith(".png")


def test_failed_save_recovers(app):
    app.create_chart("south")
    app.js("() => { window.real = CitranaSession.capture; CitranaSession.capture = () => { throw new Error('Broken'); }; }")
    app.page.locator("#save-session-btn").click()
    app.page.locator("#confirmation-yes").click()
    app.page.wait_for_function("document.getElementById('export-progress-text').textContent.includes('Broken')")
    app.page.wait_for_function("!app.isSessionBusy")
    app.js("() => { CitranaSession.capture = window.real; }")
    assert app.download("#save-session-btn").suggested_filename.endswith(".citrana.json")


@pytest.mark.desktop
def test_shift_tab_goes_backwards(app):
    app.page.locator("#options-btn").focus()
    app.page.keyboard.press("Enter")
    app.page.wait_for_function("document.activeElement.id === 'options-modal-close'")
    app.page.keyboard.press("Shift+Tab")
    assert app.js("document.activeElement.id") == "save-chart-only-toggle"
    app.page.keyboard.press("Tab")
    assert app.js("document.activeElement.id") == "options-modal-close"


def test_deleting_the_selected_name_is_refused(app):
    """The dialog selects the name but not its ending, so deleting it leaves only the ending."""
    app.create_chart("south")
    open_save_dialog(app, "#save-session-btn")
    app.page.keyboard.press("Backspace")
    assert app.page.locator(NAME).input_value() == ".citrana.json"
    app.page.keyboard.press("Enter")
    assert app.page.locator(PROBLEM).is_visible()
    app.page.locator(NAME).fill("Works")
    with app.page.expect_download() as download:
        app.page.keyboard.press("Enter")
    assert download.value.suggested_filename == "Works.citrana.json"
