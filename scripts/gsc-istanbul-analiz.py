"""GSC İstanbul ilçe/mahalle analizi (TR + 13 dil).
Girdi: Search Console 'Karşılaştır' dışa aktarımı (Sayfalar/Pages.csv veya .xlsx'ten CSV),
ya da Admin pages-export CSV'leri (page;clicks;impressions;ctr;position) iki dosya: --cur X --prev Y.
Kullanım:
  python3 -I gsc_analyze.py --compare Pages.csv
  python3 -I gsc_analyze.py --cur son.csv --prev onceki.csv
"""
import csv, sys, re, io, argparse, collections, urllib.parse

import os
SOZLUK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs', 'global-istanbul-url-gecis', 'istanbul-global-url-sozlugu.csv')
LOCALES = ['en','ru','de','fr','nl','it','es','pt','az','ar','zh','ja','ko']
RU_PRE, RU_SUF = 'dostavka-tsvetov-', '-stambul'

def num(s):
    s = (s or '').strip().replace('%','').replace(' ','')
    if not s: return 0.0
    if ',' in s and '.' in s: s = s.replace('.','').replace(',','.')
    elif ',' in s: s = s.replace(',','.')
    try: return float(s)
    except ValueError: return 0.0

def read_rows(path):
    raw = open(path, 'rb').read().decode('utf-8-sig')
    dialect = csv.Sniffer().sniff(raw.splitlines()[0], delimiters=',;\t')
    return list(csv.reader(io.StringIO(raw), dialect))

def norm_path(u):
    p = urllib.parse.urlsplit(u.strip()).path if '://' in u else u.strip().split('?')[0]
    p = urllib.parse.unquote(p)
    return p.rstrip('/') or '/'

def build_index():
    idx = {}  # path -> (locale, key, kind)
    keys = set()
    for r in csv.DictReader(open(SOZLUK, encoding='utf-8')):
        k = r['location_key']; keys.add(k)
        for col, kind in (('current_url','eski'), ('proposed_url','yeni')):
            p = r[col].strip()
            if p: idx.setdefault(p, (r['locale'], k, kind if r['current_url'] != r['proposed_url'] else 'tek'))
        if r['tr_url']: idx.setdefault(r['tr_url'].strip(), ('tr', k, 'tr'))
    # RU canlıda ticari adrese taşındı (sözlükte "değişmez" yazıyor)
    for k in keys:
        parts = k.split('/')
        slug = RU_PRE + '-'.join(reversed(parts[1:])) + RU_SUF if len(parts) > 1 else 'dostavka-tsvetov-stambul'
        idx.setdefault(f'/ru/{slug}', ('ru', k, 'yeni'))
        idx[f'/ru/{"/".join(parts)}'] = ('ru', k, 'eski')
    return idx

def load_compare(path):
    rows = read_rows(path); h = [c.lower() for c in rows[0]]
    def cols(words):
        return [i for i, c in enumerate(h) if any(w in c for w in words)]
    ck, im, po = cols(['click','tıkla','tikla']), cols(['impression','gösterim','gosterim']), cols(['position','pozisyon','konum','sıralama'])
    assert len(ck) >= 2 and len(im) >= 2, f'karşılaştırma sütunları bulunamadı: {rows[0]}'
    out = {}
    for r in rows[1:]:
        if not r or not r[0].strip(): continue
        out[norm_path(r[0])] = {'c1': num(r[ck[0]]), 'c0': num(r[ck[1]]), 'i1': num(r[im[0]]), 'i0': num(r[im[1]]),
                                'p1': num(r[po[0]]) if po else 0, 'p0': num(r[po[1]]) if len(po) > 1 else 0}
    return out

def load_single(path):
    rows = read_rows(path); h = [c.lower() for c in rows[0]]
    gi = lambda *w: next(i for i, c in enumerate(h) if any(x in c for x in w))
    pc, ci, ii, pi = gi('page','sayfa'), gi('click','tıkla'), gi('impression','gösterim'), gi('position','pozisyon','konum')
    return {norm_path(r[pc]): (num(r[ci]), num(r[ii]), num(r[pi])) for r in rows[1:] if r and r[pc].strip()}

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--compare'); ap.add_argument('--cur'); ap.add_argument('--prev'); ap.add_argument('--out', default='gsc-istanbul-rapor.md')
    a = ap.parse_args()
    if a.compare: data = load_compare(a.compare)
    else:
        cur, prev = load_single(a.cur), load_single(a.prev)
        data = {}
        for p in set(cur) | set(prev):
            c, i, po = cur.get(p, (0, 0, 0)); c0, i0, po0 = prev.get(p, (0, 0, 0))
            data[p] = {'c1': c, 'c0': c0, 'i1': i, 'i0': i0, 'p1': po, 'p0': po0}
    idx = build_index()
    fam = collections.defaultdict(lambda: collections.Counter())   # (locale, ilçe-key) -> metrikler
    pos = collections.defaultdict(list)
    unmatched = collections.Counter()
    for p, m in data.items():
        hit = idx.get(p)
        if not hit:
            seg = p.split('/')[1] if p.count('/') else ''
            unmatched['dil' if seg in LOCALES else 'tr'] += m['i1'] + m['i0']
            continue
        loc, key, kind = hit
        parts = key.split('/'); fkey = '/'.join(parts[:2])  # ilçe ailesi (mahalleler ilçeye toplanır)
        f = fam[(loc, fkey)]
        for k in ('c1','c0','i1','i0'): f[k] += m[k]
        f['eski_i1'] += m['i1'] if kind == 'eski' else 0
        f['eski_i0'] += m['i0'] if kind == 'eski' else 0
        f['mah_i1'] += m['i1'] if len(parts) == 3 else 0
        if m['p1'] and m['i1']: pos[(loc, fkey)].append((m['p1'], m['i1']))
    def pct(a, b): return '—' if not b else f'{(a - b) / b * 100:+.0f}%'
    L = ['# İstanbul Search Console analizi — ilçe aileleri (mahalleler ilçeye dahil)', '',
         'Dönem: dosyadaki "son" ve "önceki" dönem. Eski adres (/xx/istanbul/…) + yeni ticari adres aynı ailede toplanır.', '']
    # dil özeti
    by_loc = collections.defaultdict(collections.Counter)
    for (loc, _), f in fam.items(): by_loc[loc].update(f)
    L += ['## Dil özeti', '', '| Dil | Tıklama (son) | Tıklama (önceki) | Δ | Gösterim (son) | Gösterim (önceki) | Δ | Eski adreste kalan gösterim (son) |', '|---|---|---|---|---|---|---|---|']
    for loc in ['tr'] + LOCALES:
        f = by_loc.get(loc)
        if not f: L.append(f'| {loc} | 0 | 0 | — | 0 | 0 | — | — |'); continue
        L.append(f"| {loc} | {f['c1']:.0f} | {f['c0']:.0f} | {pct(f['c1'], f['c0'])} | {f['i1']:.0f} | {f['i0']:.0f} | {pct(f['i1'], f['i0'])} | {f['eski_i1']:.0f} |")
    # ilçe tablosu (EN, RU, DE, TR öncelikli)
    for loc in ['en', 'ru', 'de', 'tr'] + [l for l in LOCALES if l not in ('en', 'ru', 'de')]:
        rows = sorted(((k, f) for (l, k), f in fam.items() if l == loc and k != 'istanbul'), key=lambda x: -(x[1]['i1'] + x[1]['i0']))
        if not rows: continue
        L += ['', f'## {loc.upper()} — ilçeler', '', '| İlçe | Tık son | Tık önceki | Δ tık | Gös son | Gös önceki | Δ gös | Ort. poz. (son) | Durum |', '|---|---|---|---|---|---|---|---|---|']
        for k, f in rows:
            pp = pos.get((loc, k)); ap_ = sum(p * w for p, w in pp) / sum(w for _, w in pp) if pp else 0
            d = (f['i1'] - f['i0']) / f['i0'] if f['i0'] else (1 if f['i1'] else 0)
            durum = '🔴 düşüş' if d <= -0.2 else ('🟢 çıkış' if d >= 0.2 else '🟡 yatay')
            L.append(f"| {k.split('/')[-1]} | {f['c1']:.0f} | {f['c0']:.0f} | {pct(f['c1'], f['c0'])} | {f['i1']:.0f} | {f['i0']:.0f} | {pct(f['i1'], f['i0'])} | {ap_:.1f} | {durum} |")
        istanbul = fam.get((loc, 'istanbul'))
        if istanbul: L.append(f"\nİl sayfası (İstanbul): tık {istanbul['c1']:.0f} / {istanbul['c0']:.0f} ({pct(istanbul['c1'], istanbul['c0'])}), gösterim {istanbul['i1']:.0f} / {istanbul['i0']:.0f} ({pct(istanbul['i1'], istanbul['i0'])})")
    L += ['', f"Eşleşmeyen gösterim (İstanbul dışı sayfalar): TR {unmatched['tr']:.0f}, diller {unmatched['dil']:.0f}"]
    open(a.out, 'w').write('\n'.join(L) + '\n'); print('\n'.join(L[:40])); print('...', a.out)

if __name__ == '__main__':
    main()
