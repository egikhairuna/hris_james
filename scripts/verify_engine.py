import xlrd

wb = xlrd.open_workbook('reference/1_StandardReport.xls', formatting_info=False, ignore_workbook_corruption=True)
s_stat = wb.sheet_by_name('Stat. Absen')
s_log = wb.sheet_by_name('Lap. Log Absen')

expected = {}
for r in range(4, s_stat.nrows):
    pin = str(s_stat.cell_value(r, 0)).strip()
    if not pin:
        continue
    expected[pin] = {
        'name': str(s_stat.cell_value(r, 1)).strip(),
        'real_work': str(s_stat.cell_value(r, 4)).strip(),
        'late_count': int(s_stat.cell_value(r, 5)),
        'late_min': int(s_stat.cell_value(r, 6)),
        'early_count': int(s_stat.cell_value(r, 7)),
        'early_min': int(s_stat.cell_value(r, 8)),
        'hari_absen': str(s_stat.cell_value(r, 11)).strip()
    }

mismatches = []
for r in range(4, s_log.nrows, 2):
    pin = str(s_log.cell_value(r, 2)).strip()
    if not pin or pin not in expected:
        continue
    
    tot_late_count = 0
    tot_late_min = 0
    tot_early_count = 0
    tot_early_min = 0
    tot_exception_min = 0
    present_days = 0
    
    for d in range(30):
        val = str(s_log.cell_value(r + 1, d)).strip()
        punches = [val[i:i+5] for i in range(0, len(val), 5)] if val else []
        
        if not punches:
            # 0 punches on scheduled day -> absent 540 min
            tot_exception_min += 540
            continue
            
        present_days += 1
        
        if len(punches) == 1:
            p = punches[0]
            ph, pm = map(int, p.split(':'))
            p_min = ph * 60 + pm
            if p_min < 810:  # < 13:30 (before midpoint) -> Masuk without Keluar
                l = max(0, p_min - 540)
                if l > 0:
                    tot_late_count += 1
                    tot_late_min += l
                tot_exception_min += 540  # late + absent = 540
            else:  # >= 13:30 -> Keluar without Masuk
                e = max(0, 1080 - p_min)
                if e > 0:
                    tot_early_count += 1
                    tot_early_min += e
                tot_exception_min += 540  # early + absent = 540
        else:
            first_p = punches[0]
            last_p = punches[-1]
            fh, fm = map(int, first_p.split(':'))
            lh, lm = map(int, last_p.split(':'))
            f_min = fh * 60 + fm
            l_min = lh * 60 + lm
            
            l = max(0, f_min - 540)
            if l > 0:
                tot_late_count += 1
                tot_late_min += l
                
            e = max(0, 1080 - l_min)
            if e > 0:
                tot_early_count += 1
                tot_early_min += e
                
            tot_exception_min += (l + e)

    tot_real_work_min = max(0, 16200 - tot_exception_min)
    h = tot_real_work_min // 60
    m = tot_real_work_min % 60
    calc_work = f"{h}:{m:02d}"
    calc_absen = f"30/{present_days}"
    
    exp = expected[pin]
    diff = []
    if exp['late_count'] != tot_late_count:
        diff.append(f"late_count: exp {exp['late_count']} != got {tot_late_count}")
    if exp['late_min'] != tot_late_min:
        diff.append(f"late_min: exp {exp['late_min']} != got {tot_late_min}")
    if exp['early_count'] != tot_early_count:
        diff.append(f"early_count: exp {exp['early_count']} != got {tot_early_count}")
    if exp['early_min'] != tot_early_min:
        diff.append(f"early_min: exp {exp['early_min']} != got {tot_early_min}")
    if exp['real_work'] != calc_work:
        diff.append(f"real_work: exp {exp['real_work']} != got {calc_work}")
    if exp['hari_absen'] != calc_absen:
        diff.append(f"hari_absen: exp {exp['hari_absen']} != got {calc_absen}")
    
    if diff:
        mismatches.append((pin, exp['name'], diff))
    else:
        print(f"PERFECT MATCH: {pin} {exp['name']}: late={tot_late_count} ({tot_late_min}m), early={tot_early_count} ({tot_early_min}m), work={calc_work}, absen={calc_absen}")

print(f"\n==========================================")
print(f"Total Employees Evaluated: {len(expected)}")
print(f"Total Mismatches: {len(mismatches)}")
print(f"==========================================")
for m in mismatches:
    print('MISMATCH:', m)
