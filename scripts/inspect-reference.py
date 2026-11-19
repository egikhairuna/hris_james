import os
import xlrd
import json

file_path = os.path.join("reference", "1_StandardReport.xls")
if not os.path.exists(file_path):
    # Try alternative name
    file_path = os.path.join("reference", "StandardReport.xls")

print(f"Reading file: {file_path}")
try:
    wb = xlrd.open_workbook(file_path, formatting_info=False, ignore_workbook_corruption=True)
except Exception as e:
    print(f"Error without formatting: {e}")
    wb = None

print(f"Number of sheets: {wb.nsheets}")
print(f"Sheet names: {wb.sheet_names()}")

for sheet_idx, sheet_name in enumerate(wb.sheet_names()):
    sheet = wb.sheet_by_index(sheet_idx)
    print(f"\n==========================================")
    print(f"Sheet {sheet_idx}: '{sheet_name}' (Rows: {sheet.nrows}, Cols: {sheet.ncols})")
    print(f"Merged cells count: {len(sheet.merged_cells)}")
    
    # Print first 10 rows
    print("--- Sample First 10 Rows ---")
    for r in range(min(15, sheet.nrows)):
        row_vals = [str(sheet.cell_value(r, c)).strip() for c in range(min(15, sheet.ncols))]
        # Clean up empty trailing cells for display
        while row_vals and not row_vals[-1]:
            row_vals.pop()
        print(f"Row {r:02d}: {row_vals}")

    # Check some column widths
    col_widths = {c: sheet.colinfo_map.get(c).width if c in sheet.colinfo_map else sheet.defcolwidth for c in range(min(10, sheet.ncols))}
    print(f"Col widths (first 10): {col_widths}")
    print(f"Merged cells sample: {sheet.merged_cells[:10]}")
