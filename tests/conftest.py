"""Shared setup for the Citrana browser tests.

Each test gets a fresh page with an empty canvas. The test fails if the page throws an
error, even when every assertion passed. Requests to other websites are blocked, so the
tests never reach Google Analytics.

Set CITRANA_ROOT to test another copy of the site, such as the minified build.
"""
import functools
import http.server
import os
import threading
from pathlib import Path

import pytest

from citrana import Citrana

ROOT = Path(os.environ.get("CITRANA_ROOT", Path(__file__).resolve().parent.parent))


def pytest_addoption(parser):
    parser.addoption("--part", help="run one part of the tests, such as 1/3; GitHub runs all parts at the same time")


@pytest.hookimpl(trylast=True)
def pytest_collection_modifyitems(config, items):
    """Deal the tests out like cards, so that slow files are shared between the parts."""
    if not config.getoption("part"):
        return
    try:
        part, count = map(int, config.getoption("part").split("/"))
    except ValueError:
        part, count = 0, 0
    if not 1 <= part <= count:
        raise pytest.UsageError("--part needs a part and a total, such as 1/3")
    mine = items[part - 1::count]
    config.hook.pytest_deselected(items=[item for i, item in enumerate(items) if i % count != part - 1])
    items[:] = mine


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@pytest.fixture(scope="session")
def site_url():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}/"
    server.shutdown()


@pytest.fixture(scope="session")
def browser_context_args(browser_context_args):
    # Devices bring their own screen size; desktop gets a common laptop size.
    return {"viewport": {"width": 1280, "height": 800}, **browser_context_args}


@pytest.fixture(autouse=True)
def skip_unsupported_input(request, browser_context_args):
    has_touch = browser_context_args.get("has_touch", False)
    if request.node.get_closest_marker("desktop") and has_touch:
        pytest.skip("needs a mouse and keyboard")
    if request.node.get_closest_marker("touch") and not has_touch:
        pytest.skip("needs a touchscreen")


@pytest.fixture
def app(page, site_url):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(site_url) else route.abort())
    page.add_init_script("localStorage.setItem('citrana_welcome_seen', 'true'); localStorage.setItem('citrana_debug', '0')")
    page.goto(site_url)
    page.wait_for_function("window.app?.chartTemplates")

    yield Citrana(page)

    assert not errors, f"The page threw errors: {errors}"
