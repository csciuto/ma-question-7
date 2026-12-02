#!/usr/bin/env python3
"""Build data.js from the two CSVs in data/.

    python3 scripts/build_data.py

data/ma_q7_towns.csv: one row per town (all 351). Q7 yes/no and governor votes (Healey, Minogue, others) from the
MA Secretary of the Commonwealth's 2026 results; occupied and owner-occupied households, population and median
household income from ACS 2020–24 five-year estimates; land area, and the straight-line distance from the town's
center to the State House, via Census Reporter.
data/ma_towns_age.csv: median age (B01002) and residents aged 25–34 (B01001), ACS 2020–24, via Census Reporter.
data/ma_towns_education.csv: adults 25 and over, and those with a bachelor's degree or higher (B15003), same source.

Values are copied unchanged; a blank cell becomes null.
"""
import csv
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent


def load(name):
    rows = []
    with open(ROOT / "data" / name, newline="", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            rows.append({k: (v if k == "town" else (None if v == "" else float(v) if "." in v else int(v))) for k, v in r.items()})
    return rows


def main():
    towns, ages, edu = load("ma_q7_towns.csv"), load("ma_towns_age.csv"), load("ma_towns_education.csv")
    names = {t["town"] for t in towns}
    assert len(towns) == 351 and names == {a["town"] for a in ages} == {e["town"] for e in edu}
    dump = lambda rows: "[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n]"
    (ROOT / "data.js").write_text(
        "// Made by scripts/build_data.py from data/*.csv; don't edit by hand.\n"
        f"const TOWNS = {dump(towns)};\n"
        f"const AGES = {dump(ages)};\n"
        f"const EDU = {dump(edu)};\n"
        "if (typeof module !== 'undefined') module.exports = { TOWNS, AGES, EDU };\n"
    )
    print(f"wrote data.js: {len(towns)} towns")


if __name__ == "__main__":
    main()
