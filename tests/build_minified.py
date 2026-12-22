"""Build a minified copy of the site the same way the live deploy does.

Runs the minify steps found in .github/workflows/static.yml, so the tests check exactly
what gets deployed. Used by the Tests workflow; needs terser, clean-css-cli, and GNU sed.

Usage: python tests/build_minified.py <output folder>
"""
import re
import shutil
import subprocess
import sys
import textwrap
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STEPS = ["Minify CSS", "Minify local JavaScript files", "Update HTML to use minified local files only"]


def read_step(workflow, name):
    match = re.search(rf"- name: {re.escape(name)}\n +run: \|\n((?: {{10}}.*\n|\s*\n)+)", workflow)
    if not match:
        sys.exit(f"Step '{name}' was not found in static.yml. Update STEPS in {Path(__file__).name}.")
    return textwrap.dedent(match[1])


def main():
    output = Path(sys.argv[1])
    workflow = (ROOT / ".github/workflows/static.yml").read_text()
    shutil.copytree(ROOT / "assets", output / "assets")
    for name in ("index.html", "sitemap.xml"):
        shutil.copy(ROOT / name, output / name)

    for name in STEPS:
        subprocess.run(["bash", "-euo", "pipefail", "-c", read_step(workflow, name)], cwd=output, check=True)

    html = (output / "index.html").read_text()
    leftover = re.findall(r'(?:src|href)="(assets/(?:js|css)/(?![^"]*\.min\.)[^"]+)"', html)
    if leftover:
        sys.exit(f"Not minified by static.yml: {', '.join(leftover)}")

    # Remove the sources, so a page that still needs one fails its tests
    for source in [*output.glob("assets/js/*.js"), *output.glob("assets/css/*.css")]:
        if ".min." not in source.name:
            source.unlink()


main()
