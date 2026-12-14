# Builds lib/data/usda-foods.json from USDA FoodData Central SR Legacy (April 2018, public domain).
# Inputs: food.csv, food_category.csv, food_portion.csv and one nutrients/<fdc_id>.csv per food.
# Usage: python3 scripts/build-usda-foods.py <folder with the csv files> lib/data/usda-foods.json
import csv, json, os, sys, re
src = sys.argv[1]; out = sys.argv[2]
cats = {r['id']: r['description'] for r in csv.DictReader(open(f'{src}/cd_food_category.csv'))} if os.path.exists(f'{src}/cd_food_category.csv') else {}
foods = list(csv.DictReader(open(f'{src}/cd_food.csv')))
portions = {}
for r in csv.DictReader(open(f'{src}/cd_portion.csv')):
    portions.setdefault(r['fdc_id'], []).append(r)
WANT = {'1008':'k','1003':'p','1005':'cb','2000':'s','1004':'f','1258':'sf','1079':'fi','1093':'na'}
SKIP_CATS = {'3'}  # baby foods
rows = []; missing = 0
for f in foods:
    if f['food_category_id'] in SKIP_CATS: continue
    vals = {}
    for r in csv.DictReader(open(f"{src}/nut/{f['fdc_id']}.csv")):
        k = WANT.get(r['nutrient_id'])
        if k:
            try: vals[k] = float(r['amount'])
            except: pass
    if 'k' not in vals: missing += 1; continue
    def r1(x, dp=1): return round(x, dp) if x is not None else None
    pts = []
    for p in portions.get(f['fdc_id'], []):
        try: g = float(p['gram_weight']); a = float(p['amount'] or 1)
        except: continue
        if g <= 0: continue
        mod = re.sub(r'\s+', ' ', p['modifier'] or '').strip()
        if not mod: continue
        mod = mod.replace('NLEA serving', 'serving')
        label = (('1' if a == 1 else ('%g' % a)) + ' ' + mod)
        pts.append([label[:60], round(g, 1), ('%g' % a)])
    name = re.sub(r"\s*\(Includes foods for USDA's Food Distribution Program\)", '', f['description']).strip()
    if name.startswith('Egg, whole') or name.startswith('Egg, white') or name.startswith('Egg, yolk'):
        # UK sizes run one step smaller in name than US ones: a UK medium egg is about a US large.
        uk = {'large': 'medium (UK)', 'extra large': 'large (UK)', 'jumbo': 'very large (UK)', 'medium': 'small (UK)'}
        new = []
        for l, g, a in pts:
            m = l[2:] if l.startswith('1 ') else None
            if m in uk: new.append(['1 ' + uk[m], g, a])
            elif m == 'small': continue
            else: new.append([l, g, a])
        order = {'1 medium (UK)': 0, '1 large (UK)': 1, '1 very large (UK)': 2, '1 small (UK)': 3}
        pts = sorted(new, key=lambda x: order.get(x[0], 9))
    rows.append({
        'i': int(f['fdc_id']), 'n': name, 'c': int(f['food_category_id'] or 0),
        'k': round(vals['k']), 'p': r1(vals.get('p')), 'cb': r1(vals.get('cb')), 's': r1(vals.get('s')),
        'f': r1(vals.get('f')), 'sf': r1(vals.get('sf')), 'fi': r1(vals.get('fi')),
        'sa': round(vals['na'] * 2.5 / 1000, 2) if 'na' in vals else None,
        'pt': [[l, g] for l, g, a in pts][:8],
    })
json.dump(rows, open(out, 'w'), separators=(',', ':'))
print(len(rows), 'foods,', missing, 'without kcal')
