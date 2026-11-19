import os
import xlrd

file_path = os.path.join("reference", "1_StandardReport.xls")

# Let's inspect the sheets and their exact column names and structures
wb = xlrd.open_workbook(file_path, formatting_info=False)

output = {}

for idx, name in enumerate(wb.sheet_names()):
    sh = wb.sheet_by_index(idx)
    sheet_data = {
        "name": name,
        "nrows": sh.nrows,
        "ncols": sh.ncols,
        "rows": []
    }
    for r in range(min(sh.nrows, 45)):
        row = [sh.cell_value(r, c) for c in range(sh.ncols)]
        # format numbers/floats nicely
        row_str = []
        for cell in row:
            if isinstance(cell, float):
                if cell.is_integer():
                    row_str.append(str(int(cell)))
                else:
                    row_str.append(str(cell))
            else:
                row_str.append(str(cell).strip())
        sheet_data["rows"].append(row_str)
    output[name] = sheet_data

import json
with open("scripts/report_structure.json", "w", encoding="utf-8") as f:
    json.dump(output, f, indent=2, ensure_ascii=False)

print("Saved report structure to scripts/report_structure.json")
