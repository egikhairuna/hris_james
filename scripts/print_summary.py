import json

with open("scripts/report_structure.json", "r", encoding="utf-8") as f:
    data = json.load(f)

for name, s in data.items():
    print(f"\n==================== SHEET: {name} ({s['nrows']} rows, {s['ncols']} cols) ====================")
    for i, r in enumerate(s["rows"][:12]):
        non_empty = [(col_idx, val) for col_idx, val in enumerate(r) if val]
        print(f"Row {i:02d}: {non_empty[:15]}")
