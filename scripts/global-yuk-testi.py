"""Global (13 dil) eşzamanlı yük testi — Googlebot benzeri 8 paralel istek.
Kullanım:
  python scripts/global-yuk-testi.py                 # EN + RU İstanbul sitemap'inden 60'ar sayfa
  python scripts/global-yuk-testi.py --langs en,ru,de --n 60 --workers 8
Çıktı: dil başına 200 / hata sayısı, medyan ve p90 süre, >10 sn sayfa sayısı.
Not: canlı siteye gerçek istek atar; yoğun saatlerde çalıştırma.
"""
import argparse, random, re, statistics as st, time, urllib.request, urllib.error, concurrent.futures as cf

SITE = 'https://www.cicekyolla.com.tr'
UA = 'Mozilla/5.0 (compatible; cicekyolla-yuk-testi)'

def get(url, timeout=45):
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=timeout) as r:
            r.read(); return r.status, time.time() - t
    except urllib.error.HTTPError as e:
        return e.code, time.time() - t
    except Exception:
        return 'ERR', time.time() - t

def istanbul_urls(lang):
    xml = urllib.request.urlopen(urllib.request.Request(f'{SITE}/sitemaps/locale-{lang}.xml', headers={'User-Agent': UA}), timeout=60).read().decode()
    us = re.findall(r'<loc>([^<]+)</loc>', xml)
    return [u for u in us if re.search(r'istanbul|stambul|estambul|istambul', u) and '/blog' not in u]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--langs', default='en,ru'); ap.add_argument('--n', type=int, default=60); ap.add_argument('--workers', type=int, default=8)
    a = ap.parse_args(); random.seed(7)
    for lang in a.langs.split(','):
        us = istanbul_urls(lang); us.sort(key=len)
        sample = us[:45] + random.sample(us[45:], min(a.n - 45, len(us) - 45))
        with cf.ThreadPoolExecutor(a.workers) as ex:
            res = list(ex.map(get, sample))
        ts = sorted(t for _, t in res)
        ok = sum(1 for c, _ in res if c == 200)
        print(f'{lang}: n={len(res)} 200={ok} hata={len(res) - ok} medyan={st.median(ts):.1f}s p90={ts[int(len(ts) * .9)]:.1f}s >10s={sum(t > 10 for t in ts)}')

if __name__ == '__main__':
    main()
