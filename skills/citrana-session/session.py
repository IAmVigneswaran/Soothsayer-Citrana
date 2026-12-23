#!/usr/bin/env python3
"""Make and check Citrana session files (.citrana.json). Needs only Python 3.8 or later.

  python3 session.py make --chart both --lagna Cancer --title "Sri Ram\\nD1" --name sri-ram \\
      --grahas "Ju=Cancer, Mo=Cancer, Sa=Libra R, Ma=Capricorn 28, Ra=Sagittarius, Ke=Gemini"
  python3 session.py check my-chart.citrana.json

A Graha is written as ABBREVIATION=RASHI, then its degree and R for retrograde, if known.
Citrana does not calculate charts, and neither does this script: every position must be given.
"""
import argparse
import datetime
import json
import re
import sys
import uuid
from pathlib import Path

EXTENSION = ".citrana.json"
RASHIS = [
    ("Aries", "Mesha"), ("Taurus", "Vrishabha"), ("Gemini", "Mithuna"), ("Cancer", "Karka"),
    ("Leo", "Simha"), ("Virgo", "Kanya"), ("Libra", "Tula"), ("Scorpio", "Vrishchika"),
    ("Sagittarius", "Dhanu"), ("Capricorn", "Makara"), ("Aquarius", "Kumbha"), ("Pisces", "Meena"),
]
# English, Tamil, Hindi, colour — as in assets/js/citrana-graha-data.js
GRAHAS = {
    "Lg": ("ல", "लग्न", "#000000"), "Su": ("சூ", "सूर्य", "#e2792e"), "Mo": ("சந்", "चंद्र", "#868484"),
    "Me": ("பு", "बुद्ध", "#08b130"), "Ve": ("சுக்", "शुक्र", "#eb539f"), "Ma": ("செவ்", "मंगल", "#da3b26"),
    "Ju": ("குரு", "गुरु", "#ffa200"), "Sa": ("சனி", "शनि", "#3274b5"), "Ra": ("ரா", "राहु", "#4c4b4b"),
    "Ke": ("கே", "केतु", "#4c4b4b"), "Md": ("மா", "मांदी", "#000000"),
}
# In English only, all black
OTHERS = ("AK AmK BK MK PK GK DK AL UL KL HL SL Dh Vy Pv Ic Uk Kl Mr Ap Yg Ur Ne Pl").split()
LANGUAGES = {"english": None, "tamil": 0, "hindi": 1}
WITH_ASPECTS = [abbr for abbr in GRAHAS if abbr != "Lg"]
MAX_LABEL = 8
ZOOM_STEPS = ("fine", "small", "medium", "large")
CHOICES = {"rahuKetuAspects": (3, 5, 7, 9, 11, 12), "maandiAspects": (2, 7, 12)}


class Problem(Exception):
    """Something the person has to correct."""


def read_rashi(text):
    text = text.strip()
    if text.isdigit() and 1 <= int(text) <= 12:
        return int(text)
    for number, names in enumerate(RASHIS, 1):
        if text.lower() in (name.lower() for name in names):
            return number
    raise Problem(f"Unknown Rashi: {text!r}. Use 1 to 12, or a name such as Cancer or Karka.")


def read_grahas(text):
    """'Sa=Libra 12 R' becomes {'abbr': 'Sa', 'rashi': 7, 'degree': 12, 'retrograde': True}."""
    known = [*GRAHAS, *OTHERS]

    def find(name):
        # KL (Karakamsa Lagna) and Kl (Kala) differ only in capitals
        matches = [name] if name in known else [abbr for abbr in known if abbr.lower() == name.lower()]
        if len(matches) != 1:
            hint = f"Write {' or '.join(matches)}." if matches else f"Known: {' '.join(known)}"
            raise Problem(f"Unknown Graha: {name!r}. {hint}")
        return matches[0]

    grahas = []
    for part in filter(None, (part.strip() for part in text.split(","))):
        match = re.fullmatch(r"(\w+)\s*=\s*(\w+)(?:\s+(\d{1,2}))?(?:\s+([Rr]))?", part)
        if not match:
            raise Problem(f"Cannot read {part!r}. Write it like Sa=Libra, Sa=Libra 12, or Sa=Libra 12 R.")
        abbr = find(match[1])
        degree = int(match[3]) if match[3] else None
        if degree is not None and degree > 29:
            raise Problem(f"{part!r}: a degree within a Rashi is 0 to 29.")
        grahas.append({"abbr": abbr, "rashi": read_rashi(match[2]), "degree": degree, "retrograde": bool(match[4])})
    if not grahas:
        raise Problem("No Grahas given.")
    return grahas


def get_bhava(rashi, lagna):
    return (rashi - lagna) % 12 + 1


def get_title_width(line):
    """How wide Citrana draws a line of the title (18 px Arial Black). An estimate, to centre it."""
    widths = {**dict.fromkeys("ijl .,':;!|", 333), **dict.fromkeys("rtf-()I", 444), **dict.fromkeys("mMwW", 1000)}
    return sum(widths.get(char, 778 if char.isupper() else 667) for char in line) * 0.018


def make_heading(title):
    lines = title.split("\n")
    width = max(map(get_title_width, lines)) + 8
    return {
        "attrs": {
            "x": 239.28571 - width / 2, "y": 1.19048 - 8 - (18 * len(lines) + 8), "text": title,
            "fontSize": 18, "fontFamily": "Arial Black, Arial, sans-serif", "fontWeight": "bold",
            "fill": "#000000", "draggable": True, "name": "drawing-heading",
            "align": "center", "verticalAlign": "middle", "padding": 4,
        },
        "className": "Text",
    }


def make(chart, lagna, grahas, title="", language="english", pins=(), aspect_lines=False):
    is_north = chart == "north"
    by_house, pinned = {}, []
    for graha in grahas:
        abbr, color = graha["abbr"], "#000000"
        if abbr in GRAHAS:
            color = GRAHAS[abbr][2]
            if LANGUAGES[language] is not None:
                abbr = GRAHAS[abbr][LANGUAGES[language]]
        label = abbr if graha["degree"] is None else f"{abbr}-{graha['degree']}"
        if len(label) > MAX_LABEL:
            raise Problem(f"{label!r} is longer than {MAX_LABEL} characters. Leave the degree out.")
        saved = {"abbr": abbr, "label": label, "id": str(uuid.uuid4()), "color": color, "retrograde": graha["retrograde"]}
        if is_north:
            saved["rashiNumber"] = graha["rashi"]
        # North: the Bhava. South: the cell of the grid, which is the Rashi
        house = get_bhava(graha["rashi"], lagna) if is_north else graha["rashi"]
        by_house.setdefault(house, []).append(saved)
        if graha["abbr"] in pins:
            pinned.append(saved["id"])

    chart_data = {
        "chartType": f"{chart}-indian",
        "lagnaHouse": lagna,
        "planetsByHouse": {str(house): by_house[house] for house in sorted(by_house)},
    }
    if not is_north:
        chart_data["centerLabel"] = title or "Rashi Chart"
    now = datetime.datetime.now(datetime.timezone.utc)
    return {
        "format": "citrana-session",
        "version": 1,
        "exportedAt": now.strftime("%Y-%m-%dT%H:%M:%S.000Z"),
        "chartData": chart_data,
        "drawingData": [make_heading(title)] if is_north and title else [],
        "pinnedAspects": pinned,
        "options": {
            "northHideIndicators": False, "southHideIndicators": False, "saveChartOnly": False,
            "showAspectLines": bool(aspect_lines or pinned), "animateAspectLines": True, "linkRahuKetu": True,
            "rahuKetuAspects": [3, 11], "maandiAspects": [], "zoomStep": "fine",
        },
    }


def find_errors(session):
    """What Citrana would refuse, in words. The same rules as validate() in citrana-session.js."""
    if not isinstance(session, dict) or session.get("format") != "citrana-session":
        return ['Not a Citrana session: "format" must be "citrana-session".']
    errors = []
    if session.get("version") != 1:
        errors.append('"version" must be 1.')

    chart = session.get("chartData")
    if not isinstance(chart, dict):
        errors.append('"chartData" is missing.')
        chart = {}
    elif chart.get("chartType") not in (None, "north-indian", "south-indian"):
        errors.append('"chartType" must be "north-indian" or "south-indian".')
    lagna = chart.get("lagnaHouse")
    if chart.get("chartType") and (not isinstance(lagna, (int, float)) or not 1 <= lagna <= 12):
        errors.append('"lagnaHouse" must be a number from 1 to 12.')
    if not isinstance(chart.get("centerLabel"), (str, type(None))):
        errors.append('"centerLabel" must be text.')
    origin = chart.get("origin")
    if origin is not None and not (
            isinstance(origin, dict) and all(type(origin.get(key)) in (int, float) for key in ("x", "y"))):
        errors.append('"origin" must hold the numbers "x" and "y".')

    ids, houses = set(), chart.get("planetsByHouse") or {}
    if not isinstance(houses, dict):
        errors.append('"planetsByHouse" must be an object.')
        houses = {}
    for house, grahas in houses.items():
        if not re.fullmatch(r"[1-9]|1[0-2]", house) or not isinstance(grahas, list):
            errors.append(f'"planetsByHouse" has a wrong entry: {house!r}. Keys are "1" to "12", each with a list.')
            continue
        for graha in grahas:
            if not isinstance(graha, dict) or not isinstance(graha.get("abbr"), str) or not graha["abbr"]:
                errors.append(f"Bhava {house}: a Graha has no abbreviation.")
                continue
            where = f"{graha['abbr']} in {house}"
            for key in ("label", "color", "id"):
                if key in graha and not isinstance(graha[key], str):
                    errors.append(f'{where}: "{key}" must be text.')
            if isinstance(graha.get("label"), str) and len(graha["label"]) > MAX_LABEL:
                errors.append(f"{where}: the label is longer than {MAX_LABEL} characters.")
            if isinstance(graha.get("id"), str):
                if not re.fullmatch(r"[\w-]+", graha["id"], re.ASCII):
                    errors.append(f'{where}: "id" may only hold letters, digits, _ and -.')
                if graha["id"] in ids:
                    errors.append(f'{where}: "id" is used twice.')
                ids.add(graha["id"])
            rashi = graha.get("rashiNumber")
            if rashi is not None and (type(rashi) is not int or not 1 <= rashi <= 12):
                errors.append(f'{where}: "rashiNumber" must be 1 to 12.')
            elif chart.get("chartType") == "north-indian" and not errors:
                if rashi is None or get_bhava(rashi, lagna) != int(house):
                    errors.append(f'{where}: with Lagna {lagna}, "rashiNumber" {rashi} does not belong in Bhava {house}.')

    drawings = session.get("drawingData") or []
    if not isinstance(drawings, list):
        errors.append('"drawingData" must be a list.')
        drawings = []
    for drawing in drawings:
        attrs = drawing.get("attrs") if isinstance(drawing, dict) else None
        if (not isinstance(attrs, dict) or drawing.get("className") not in ("Arrow", "Line", "Shape", "Text")
                or not str(attrs.get("name", "")).startswith("drawing-")):
            errors.append('"drawingData" has an entry that is not an Annotation.')

    pins = session.get("pinnedAspects") or []
    if not isinstance(pins, list) or any(pin not in ids for pin in pins):
        errors.append('"pinnedAspects" must be a list of Graha IDs in this file.')

    options = session.get("options")
    if not isinstance(options, dict):
        return errors + ['"options" is missing.']
    for key in ("northHideIndicators", "southHideIndicators", "saveChartOnly"):
        if not isinstance(options.get(key), bool):
            errors.append(f'Option "{key}" must be true or false.')
    for key in ("showAspectLines", "animateAspectLines", "linkRahuKetu"):
        if key in options and not isinstance(options[key], bool):
            errors.append(f'Option "{key}" must be true or false.')
    for key, allowed in CHOICES.items():
        if key in options and (not isinstance(options[key], list) or any(value not in allowed for value in options[key])):
            errors.append(f'Option "{key}" may hold {", ".join(map(str, allowed))}.')
    if "zoomStep" in options and options["zoomStep"] not in ZOOM_STEPS:
        errors.append(f'Option "zoomStep" must be one of {", ".join(ZOOM_STEPS)}.')
    return errors


def find_doubts(grahas):
    """Allowed, but probably a mistake. Worth asking about."""
    places = {}
    for graha in grahas:
        places.setdefault(graha["abbr"], []).append(graha["rashi"])
    doubts = [f"{abbr} is there {len(rashis)} times." for abbr, rashis in places.items() if len(rashis) > 1]
    if len(places.get("Ra", [])) == len(places.get("Ke", [])) == 1 and (places["Ra"][0] - places["Ke"][0]) % 12 != 6:
        doubts.append("Rahu and Ketu are not opposite each other.")
    missing = [abbr for abbr in ("Su", "Mo", "Ma", "Me", "Ju", "Ve", "Sa", "Ra", "Ke") if abbr not in places]
    if missing:
        doubts.append(f"Not given: {' '.join(missing)}.")
    return doubts


def describe(session):
    chart = session["chartData"]
    lagna = chart.get("lagnaHouse")
    is_north = chart["chartType"] == "north-indian"
    print(f"  {chart['chartType']}, Lagna {RASHIS[int(lagna) - 1][0]}")
    for house, grahas in chart.get("planetsByHouse", {}).items():
        rashi = grahas[0].get("rashiNumber") if is_north and grahas else int(house)
        if grahas:
            names = ", ".join(graha.get("label", graha["abbr"]) + (" (R)" if graha.get("retrograde") else "") for graha in grahas)
            print(f"  Bhava {get_bhava(rashi, lagna):>2}  {RASHIS[rashi - 1][0]:<12} {names}")


def run_make(args):
    lagna, grahas = read_rashi(args.lagna), read_grahas(args.grahas)
    title = args.title.replace("\\n", "\n")
    if title.count("\n") > 3:
        raise Problem("A title has at most four lines.")
    pins = [pin.strip().capitalize() for pin in args.pin.split(",") if pin.strip()]
    placed = {graha["abbr"] for graha in grahas}
    for pin in pins:
        if pin not in WITH_ASPECTS or pin not in placed:
            raise Problem(f"Cannot pin {pin!r}: it needs to be on the chart, and one of {' '.join(WITH_ASPECTS)}.")
    if not re.fullmatch(r"[\w-]+", args.name):
        raise Problem("--name may only hold letters, digits, _ and -.")

    for doubt in find_doubts(grahas):
        print(f"Please check: {doubt}")
    for chart in ("north", "south") if args.chart == "both" else (args.chart,):
        path = Path(args.out) / f"{args.name}-{chart}-indian{EXTENSION}"
        if path.exists() and not args.force:
            raise Problem(f"{path} exists already. Use another --name, or --force to replace it.")
        session = make(chart, lagna, grahas, title, args.language, pins, args.aspect_lines)
        errors = find_errors(session)
        if errors:
            raise Problem(" ".join(errors))
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(session, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"Made {path}")
        describe(session)


def run_check(args):
    has_failed = False
    for name in args.files:
        try:
            session = json.loads(Path(name).read_text(encoding="utf-8"))
            errors = find_errors(session)
        except (OSError, ValueError) as error:
            session, errors = None, [f"Cannot be read: {error}"]
        if not name.lower().endswith(EXTENSION):
            errors.append(f"The name must end in {EXTENSION}.")
        has_failed = has_failed or bool(errors)
        print(f"{'WRONG' if errors else 'OK'}  {name}")
        for error in errors:
            print(f"  {error}")
        if not errors and session["chartData"].get("chartType"):
            describe(session)
    return 1 if has_failed else 0


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    new = commands.add_parser("make", help="make a session file")
    new.add_argument("--chart", choices=("north", "south", "both"), required=True)
    new.add_argument("--lagna", required=True, help="Rashi of the Lagna")
    new.add_argument("--grahas", required=True, help='such as "Ju=Cancer, Sa=Libra 12 R"')
    new.add_argument("--title", default="", help=r"\n starts a new line")
    new.add_argument("--language", choices=LANGUAGES, default="english", help="of the Grahas")
    new.add_argument("--pin", default="", help="Grahas whose aspect lines stay up, such as Ma,Ju")
    new.add_argument("--aspect-lines", action="store_true", help="turn on Show Aspect Lines")
    new.add_argument("--name", default="chart", help="start of the file name")
    new.add_argument("--out", default=".", help="folder")
    new.add_argument("--force", action="store_true", help="replace a file that exists")
    old = commands.add_parser("check", help="check session files")
    old.add_argument("files", nargs="+")
    args = parser.parse_args()
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8")  # Tamil and Hindi, also on Windows
    try:
        return run_make(args) if args.command == "make" else run_check(args)
    except Problem as problem:
        print(f"Error: {problem}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
