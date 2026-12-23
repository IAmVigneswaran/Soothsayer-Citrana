---
name: citrana-session
description: Make or check a Citrana session file (.citrana.json) — a South or North Indian Janma Kundali (Vedic chart) that opens in Citrana with its Grahas, Lagna, title, and Aspect Lines in place. Use when someone gives Graha positions and wants a chart for Citrana, wants a chart converted between North and South Indian, or wants the Grahas in Tamil or Hindi.
---

# Citrana session files

[Citrana](https://citrana.soothsayer.life) draws Vedic charts in the browser. A session file holds one chart. The person opens it with **Open Session** in the toolbar, and can then edit everything.

## Rules

1. **Never work out or guess positions.** Citrana does not calculate charts, and neither do you. From a birth date, time, and place alone you cannot make a chart: ask for the Rashi of the Lagna and of every Graha, from astrology software or an existing chart.
2. **Read back what you understood** before you make the file, when the positions come from a picture or from loose text: the Lagna, then each Graha with its Rashi.
3. **Report every "Please check" line** of the script to the person. Do not correct positions yourself.
4. In what you write, say **Bhava, Graha, Rashi**, not house, planet, sign.

## What to ask for

| Needed | Optional |
|--------|----------|
| Rashi of the Lagna | Title, such as a name and "D1" |
| Rashi of each Graha | North or South Indian (else make both) |
| | Degrees within the Rashi (0–29), and which Grahas are retrograde |
| | Language of the Grahas: English, Tamil, or Hindi |

If the person gives **Bhavas** instead of Rashis, count from the Lagna: Rashi = (Lagna + Bhava − 2) mod 12 + 1.

## Making a file

With Python 3.8 or later, from this folder:

```bash
python3 session.py make --chart both --lagna Cancer --title "Sri Ram\nD1" --name sri-ram \
  --grahas "Ju=Cancer, Mo=Cancer, Sa=Libra, Ra=Sagittarius, Ma=Capricorn, Su=Pisces, Ve=Pisces, Me=Aries, Ke=Gemini"
```

| Option | Meaning |
|--------|---------|
| `--chart` | `north`, `south`, or `both` |
| `--lagna` | A Rashi: 1–12, or a name (Cancer or Karka) |
| `--grahas` | `Graha=Rashi`, then the degree and `R` for retrograde: `Sa=Libra 12 R` |
| `--title` | Above a North chart, in the middle of a South chart. `\n` starts a new line; four lines at most |
| `--language` | `english`, `tamil`, or `hindi` |
| `--pin` | Grahas whose Aspect Lines stay up: `Ma,Ju` |
| `--aspect-lines` | Turns on **Show Aspect Lines** without pinning any |
| `--name`, `--out` | Start of the file name, and the folder. Existing files are kept unless you add `--force` |

It prints the chart Bhava by Bhava. **Compare that with what the person gave you.**

To check files, also ones you wrote or changed by hand:

```bash
python3 session.py check sri-ram-north-indian.citrana.json
```

## Grahas

| | English | Tamil | Hindi | Colour |
|---|---|---|---|---|
| Lagna | `Lg` | `ல` | `लग्न` | `#000000` |
| Sun | `Su` | `சூ` | `सूर्य` | `#e2792e` |
| Moon | `Mo` | `சந்` | `चंद्र` | `#868484` |
| Mercury | `Me` | `பு` | `बुद्ध` | `#08b130` |
| Venus | `Ve` | `சுக்` | `शुक्र` | `#eb539f` |
| Mars | `Ma` | `செவ்` | `मंगल` | `#da3b26` |
| Jupiter | `Ju` | `குரு` | `गुरु` | `#ffa200` |
| Saturn | `Sa` | `சனி` | `शनि` | `#3274b5` |
| Rahu | `Ra` | `ரா` | `राहु` | `#4c4b4b` |
| Ketu | `Ke` | `கே` | `केतु` | `#4c4b4b` |
| Maandi | `Md` | `மா` | `मांदी` | `#000000` |

In English only, all black: the Jaimini Karakas and Lagnas `AK AmK BK MK PK GK DK AL UL KL HL SL`, the Upagrahas `Dh Vy Pv Ic Uk Kl Mr Ap Yg`, and `Ur Ne Pl`. Capitals matter: `KL` is Karakamsa Lagna, `Kl` is Kala.

Placing `Lg` is optional. Citrana marks the Lagna by itself.

## Writing the file without Python

Start from the nearest file in `examples/`. A small North Indian chart:

```json
{
  "format": "citrana-session",
  "version": 1,
  "exportedAt": "2026-12-23T09:00:00.000Z",
  "chartData": {
    "chartType": "north-indian",
    "lagnaHouse": 4,
    "planetsByHouse": {
      "1": [{ "abbr": "Ju", "label": "Ju", "id": "a1", "color": "#ffa200", "retrograde": false, "rashiNumber": 4 }],
      "4": [{ "abbr": "Sa", "label": "Sa-12", "id": "a2", "color": "#3274b5", "retrograde": true, "rashiNumber": 7 }]
    }
  },
  "drawingData": [],
  "pinnedAspects": [],
  "options": { "northHideIndicators": false, "southHideIndicators": false, "saveChartOnly": false }
}
```

Rashis are numbered from Aries (Mesha) = 1 to Pisces (Meena) = 12. **The two charts count differently:**

| | North Indian | South Indian |
|---|---|---|
| `chartType` | `north-indian` | `south-indian` |
| `lagnaHouse` | Rashi of the Lagna | Rashi of the Lagna |
| Keys of `planetsByHouse` | The **Bhava**: (Rashi − Lagna) mod 12 + 1 | The **Rashi** |
| `rashiNumber` in each Graha | Yes | No |
| Title | A heading in `drawingData`; copy it from an example | `"centerLabel": "Sri Ram\nD1"` in `chartData` |

- `label` is what people see: at most 8 characters, such as `Su` or `Su-20`. `abbr` decides the aspects and must be one from the table.
- `id` is any text of letters, digits, `_`, and `-` that is used only once in the file.
- Retrograde is only `"retrograde": true`, which Citrana shows as an underline. Never add anything to the label for it.
- `pinnedAspects` lists the `id` of each pinned Graha. Then set `"showAspectLines": true` in `options`.
- South Indian files saved by Citrana also have an `origin`: where the chart stood on the canvas. Leave it out of new files, and keep it when you change one that has Annotations.
- The three options above are required. Opening a file also sets the person's Options to what is in it.
- The file name must end in `.citrana.json`.

**Leave arrows, notes, and other Annotations to the person.** They are quick to draw in Citrana, and hard to place well from here.

## Examples

| Files in `examples/` | Show |
|----------------------|------|
| `sri-ram-*` | One chart, North and South, in English, Tamil, and Hindi |
| `aspect-lines-*` | Two pinned Grahas that aspect the same Bhavas |
| `all-aspects-*` | All nine Grahas pinned |
| `pournami-yoga-*` | The Sun in the 7th from the Moon |
| `annotations-*` | An arrow, a line, a pen stroke, and notes |

Only `sri-ram` is a real chart. The other placements are made up: never present them as anyone's.

## When you hand over the file

Say which file is which, list the Grahas by Rashi so the person can compare, and tell them: open [Citrana](https://citrana.soothsayer.life), click **Open Session**, and choose the file.
