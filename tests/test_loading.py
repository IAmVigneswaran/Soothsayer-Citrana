"""The loading bar on the first visit: it counts real files, and says so when one is missing."""
import re

import pytest

BAR = """() => ({
    text: document.querySelector('.welcome-loading-text').textContent,
    width: parseFloat(document.querySelector('.welcome-loading-fill').style.width) || 0,
    said: Number(document.querySelector('.welcome-loading-bar').getAttribute('aria-valuenow')),
})"""


class Visit:
    """A first visit, where the test decides when each file arrives."""

    def __init__(self, page, site_url):
        self.page, self.url = page, site_url
        self.held, self.broken, self.waiting = None, None, []
        page.route("**/*", self.answer)

    def answer(self, route):
        url = route.request.url
        if not url.startswith(self.url) or (self.broken and re.search(self.broken, url)):
            route.abort()
        elif self.held and re.search(self.held, url):
            self.waiting.append(route)
        else:
            route.continue_()

    def open(self):
        self.page.goto(self.url, wait_until="commit")
        self.page.locator("#welcome-modal.active").wait_for()

    def release(self, count=None):
        self.held = None if count is None else self.held
        now, self.waiting = self.waiting[:count], self.waiting[len(self.waiting[:count]):]
        for route in now:
            route.continue_()

    def bar(self):
        return self.page.evaluate(BAR)

    def wait_for(self, text):
        self.page.wait_for_function("(text) => document.querySelector('.welcome-loading-text').textContent.includes(text)", arg=text)


@pytest.fixture
def visit(browser, browser_context_args, site_url):
    context = browser.new_context(**browser_context_args)
    yield Visit(context.new_page(), site_url)
    context.close()


def test_ready_means_everything_has_loaded(visit):
    visit.open()
    visit.wait_for("Ready!")
    assert visit.bar() == {"text": "Ready!", "width": 100, "said": 100}
    left = visit.page.evaluate("""() => ({
        app: !window.app,
        fonts: [...document.fonts].filter((font) => font.status !== 'loaded').length,
        images: [...document.images].filter((image) => !image.complete || !image.naturalWidth).length,
    })""")
    assert left == {"app": False, "fonts": 0, "images": 0}


def test_waits_for_the_program_files(visit):
    """Welcome is there at once. The bar moves only when files arrive, in any order."""
    visit.held = r"/assets/(js|vendor)/(?!citrana-loading).*\.js"
    visit.open()
    visit.page.wait_for_function("document.readyState !== 'loading'")
    total = visit.page.locator("script[defer][src]").count()
    visit.page.wait_for_timeout(200)
    assert visit.bar() == {"text": "Loading Citrana...", "width": 0, "said": 0}
    while len(visit.waiting) < min(total, 6):  # some browsers ask for six at a time
        visit.page.wait_for_timeout(50)

    # Not the first in line, so it cannot run yet, but it has arrived
    visit.waiting.append(visit.waiting.pop(0))
    visit.release(3)
    visit.page.wait_for_function("parseFloat(document.querySelector('.welcome-loading-fill').style.width) > 0")
    visit.page.wait_for_timeout(200)
    some = visit.bar()
    assert some["text"] == "Loading Citrana..."
    assert some["width"] <= 3 / total * 70 + 0.01
    visit.page.wait_for_timeout(300)
    assert visit.bar() == some  # nothing arrived, so nothing moved

    visit.release()
    visit.wait_for("Ready!")


def test_waits_for_fonts(visit):
    visit.held = r"\.ttf"
    visit.open()
    visit.wait_for("Loading fonts and images...")
    visit.page.wait_for_timeout(300)
    assert 70 <= visit.bar()["width"] < 100
    assert visit.page.evaluate("Boolean(window.app)")  # Citrana can be used by now
    visit.release()
    visit.wait_for("Ready!")


def test_never_goes_backwards(visit):
    visit.page.add_init_script("""
        window.widths = [];
        new MutationObserver(() => {
            const fill = document.querySelector('.welcome-loading-fill');
            if (fill) window.widths.push(parseFloat(fill.style.width) || 0);
        }).observe(document, { subtree: true, attributes: true, attributeFilter: ['style'], childList: true });
    """)
    visit.open()
    visit.wait_for("Ready!")
    widths = visit.page.evaluate("window.widths")
    assert widths == sorted(widths) and widths[-1] == 100


@pytest.mark.parametrize("missing", [r"citrana-app\.(min\.)?js", r"konva", r"citrana-zoom"])
def test_says_so_when_citrana_cannot_start(visit, missing):
    visit.broken = missing
    visit.open()
    visit.wait_for("refresh the page")
    visit.page.wait_for_timeout(500)
    bar = visit.bar()
    assert "refresh the page" in bar["text"] and bar["width"] < 100


@pytest.mark.parametrize("missing", [r"\.ttf", r"hint-.*\.png"])
def test_ready_without_a_font_or_picture(visit, missing):
    """Citrana works without them, so they must not hold it up."""
    visit.broken = missing
    visit.open()
    visit.wait_for("Ready!")
    assert visit.page.evaluate("Boolean(window.app)")


@pytest.mark.parametrize("how", ["button", "Escape"])
def test_close_before_it_has_loaded(visit, how):
    visit.held = r"citrana-app\.(min\.)?js"
    visit.open()
    if how == "button":
        visit.page.locator("#welcome-modal-close").click()
    else:
        visit.page.keyboard.press("Escape")
    assert visit.page.locator("#welcome-modal.active").count() == 0
    visit.release()
    visit.page.wait_for_function("window.app?.chartTemplates")
    visit.page.wait_for_timeout(200)
    assert visit.page.locator("#welcome-modal.active").count() == 0
    assert not visit.page.evaluate("document.body.classList.contains('welcome-modal-open')")


def test_keyboard_focus_moves_into_welcome(visit):
    visit.open()
    visit.wait_for("Ready!")
    visit.page.wait_for_function("document.getElementById('welcome-modal').contains(document.activeElement)")
    visit.page.keyboard.press("Escape")
    assert visit.page.locator("#welcome-modal.active").count() == 0


def test_no_welcome_on_the_next_visit(visit):
    visit.open()
    visit.wait_for("Ready!")
    visit.page.locator("#welcome-modal-close").click()
    visit.page.add_init_script("""
        window.shown = false;
        new MutationObserver(() => {
            window.shown ||= Boolean(document.querySelector('#welcome-modal.active'));
        }).observe(document, { subtree: true, attributes: true, childList: true });
    """)
    visit.page.reload()
    visit.page.wait_for_function("window.app?.chartTemplates")
    assert visit.page.evaluate("window.shown") is False  # not even for a moment
