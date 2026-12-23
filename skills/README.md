# Skills

Instructions that teach an AI assistant to work with Citrana. Tell it which Graha is in which Rashi, and it makes a chart that you can open in [Citrana](https://citrana.soothsayer.life).

| Skill | What the AI can do with it |
|-------|----------------------------|
| [citrana-session](citrana-session/SKILL.md) | Make South and North Indian charts as session files, with Grahas in English, Tamil, or Hindi, a title, and Aspect Lines |

## How to use it

**1. Get the files.** On [GitHub](https://github.com/IAmVigneswaran/Soothsayer-Citrana), choose **Code** → **Download ZIP** and unpack it, or clone the repository.

**2. Give the skill to your AI.**

| You use | Do this |
|---------|---------|
| An assistant that can open folders, such as Claude Code, Cursor, or Codex | Open the Citrana folder and say: *Read skills/citrana-session/SKILL.md and use it* |
| Claude Code, in every project | Copy the `citrana-session` folder into `~/.claude/skills/` |
| Claude in the browser or app | Zip the `citrana-session` folder, and upload it as a skill in the settings |
| Any other chat | Attach `SKILL.md` and one file from `examples/`, and ask it to follow the instructions |

**3. Ask for a chart.** For example:

> Make a North and a South Indian chart called "Sri Ram D1". Lagna in Cancer. Jupiter and Moon in Cancer, Saturn in Libra, Rahu in Sagittarius, Mars in Capricorn, Sun and Venus in Pisces, Mercury in Aries, Ketu in Gemini.

> The same chart in Tamil, with the Aspect Lines of Mars and Saturn showing.

> Saturn is retrograde at 12 degrees.

**4. Open it.** In Citrana, click **Open Session** and choose the `.citrana.json` file. Everything can be edited as usual.

## Good to know

- **You give the positions.** Citrana does not calculate charts, and an AI that works them out from a birth date can easily be wrong. Take them from your astrology software.
- **Compare the result** with your source before you rely on it. An AI can misread a picture or a list.
- **Opening a file also sets your Options** to what is saved in it.
- **Ready-made charts** are in [citrana-session/examples](citrana-session/examples). Open them in Citrana to see Aspect Lines, Pournami Yoga, and Annotations. Only "Sri Ram" is a real chart.

## Without an AI

The script works by itself, with Python 3.8 or later:

```bash
cd skills/citrana-session
python3 session.py make --chart both --lagna Cancer --title "My Chart" --name my-chart --grahas "Ju=Cancer, Sa=Libra 12 R"
python3 session.py check my-chart-north-indian.citrana.json
```
