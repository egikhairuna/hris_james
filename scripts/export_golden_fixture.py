import json
import xlrd

wb = xlrd.open_workbook('reference/1_StandardReport.xls', formatting_info=False, ignore_workbook_corruption=True)
s_stat = wb.sheet_by_name('Stat. Absen')
s_log = wb.sheet_by_name('Lap. Log Absen')

data = []

# Map pins to row in Stat. Absen
expected = {}
for r in range(4, s_stat.nrows):
    pin = str(s_stat.cell_value(r, 0)).strip()
    if not pin:
        continue
    expected[pin] = {
        'pin': pin,
        'name': str(s_stat.cell_value(r, 1)).strip(),
        'department': str(s_stat.cell_value(r, 2)).strip(),
        'normal_work': str(s_stat.cell_value(r, 3)).strip(),
        'real_work': str(s_stat.cell_value(r, 4)).strip(),
        'late_count': int(s_stat.cell_value(r, 5)),
        'late_min': int(s_stat.cell_value(r, 6)),
        'early_count': int(s_stat.cell_value(r, 7)),
        'early_min': int(s_stat.cell_value(r, 8)),
        'overtime_workday': str(s_stat.cell_value(r, 9)).strip(),
        'overtime_holiday': str(s_stat.cell_value(r, 10)).strip(),
        'hari_absen': str(s_stat.cell_value(r, 11)).strip(),
        'keluar_hari': int(s_stat.cell_value(r, 12)),
        'absen_hari': int(s_stat.cell_value(r, 13)),
        'afl_hari': int(s_stat.cell_value(r, 14)),
    }

for r in range(4, s_log.nrows, 2):
    pin = str(s_log.cell_value(r, 2)).strip()
    if not pin or pin not in expected:
        continue
    
    days_punches = []
    for d in range(30):
        val = str(s_log.cell_value(r + 1, d)).strip()
        punches = [val[i:i+5] for i in range(0, len(val), 5)] if val else []
        days_punches.append(punches)
        
    data.append({
        'meta': expected[pin],
        'days': days_punches
    })

with open('tests/fixtures/adms/golden_reference.json', 'w', encoding='utf-8') as f:
    json.dump(data, f, indent=2)

print('Successfully exported golden_reference.json with', len(data), 'employees')
