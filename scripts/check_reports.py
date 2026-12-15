#!/usr/bin/env python3
"""檢查 data/reports/ 底下的報告 JSON 格式，並確認要公開的資料裡沒有不該公開的東西。

用法：
  python3 scripts/check_reports.py            # 全部檢查（報告格式＋其他公開資料）
  python3 scripts/check_reports.py review     # 只檢查一種報告
  python3 scripts/check_reports.py --src <網盤文件網址>   # 算出要寫進 src／doc_src 的指紋
  python3 scripts/check_reports.py --hash <名字>          # 算出要加進 STAFF_HASH 的指紋
"""
import hashlib, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CH = {"fangwei", "tianliang", "xinwen", "jingyuan", "zhentalk", "zaoan", "chaguan",
      "zhenguandian", "dayu", "pengguan", "weiyu", "fangfei"}
TONES = {"good", "bad", "watch", "info"}
KINDS = {"review", "nextday", "brief", "competitor"}
# 這個程式庫和網頁都是公開的：同事的名字、電郵、公司網盤的連結都不能出現在資料裡。
# 名字不直接寫在這裡（寫了等於公開），只放比對用的指紋；要加人時執行：
#   python3 scripts/check_reports.py --hash 名字
STAFF_HASH = {"0706a932ea64413c", "092c79e8f80e559e", "1d3be47532e45748", "b9dd960c1753459a", "d1b50949dd70f017"}
EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
GDOC = re.compile(r"(?:docs|drive)\.google\.com", re.I)


def _h(word):
    return hashlib.sha256(word.lower().encode()).hexdigest()[:16]


def private_hits(text, names=True):
    """回傳文字裡不該公開的東西：同事名字、電郵、網盤連結。"""
    out = []
    if names:
        out += ["同事名字 " + w for w in set(re.findall(r"[A-Za-z]{3,}", text)) if _h(w) in STAFF_HASH]
    out += ["電郵 " + m[:3] + "…" for m in set(EMAIL.findall(text))]
    if GDOC.search(text):
        out.append("公司網盤的連結")
    return out


def check(p, kind):
    errs = []
    try:
        d = json.loads(p.read_text(encoding="utf-8"))
    except Exception as e:
        return [f"不是合法的 JSON：{e}"]
    if d.get("kind") != kind:
        errs.append(f"kind 應該是 {kind}")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", d.get("date", "")):
        errs.append("date 格式不對")
    elif p.stem != d["date"]:
        errs.append(f"檔名 {p.stem} 和 date {d['date']} 不一樣")
    if d.get("url"):
        errs.append("不要存 url（公開頁面不放網盤連結），改存 src：python3 scripts/check_reports.py --src <文件網址>")
    if not re.fullmatch(r"[0-9a-f]{12}", str(d.get("src", ""))):
        errs.append("缺 src（原文件的指紋，12 個字元）")
    if not d.get("title"):
        errs.append("缺 title")
    pts = d.get("points")
    if not isinstance(pts, list) or not pts:
        errs.append("points 是空的")
    else:
        for x in pts:
            if not isinstance(x, dict) or x.get("tone") not in TONES or not x.get("text"):
                errs.append("points 每條要有 tone 和 text")
                break
    for pr in d.get("programs", []) or []:
        if pr.get("ch") not in CH:
            errs.append(f"programs 的 ch 不認得：{pr.get('ch')}")
        if "tone" in pr and pr["tone"] not in TONES:
            errs.append(f"programs 的 tone 不對：{pr.get('tone')}")
        for k in ("ratio", "ratio28"):
            if pr.get(k) is not None and not isinstance(pr[k], (int, float)):
                errs.append(f"{pr.get('ch')} 的 {k} 要是數字或 null")
        for s in pr.get("segments", []) or []:
            if not s.get("t"):
                errs.append(f"{pr.get('ch')} 有 segment 沒有 t")
            if s.get("pct") is not None and not isinstance(s["pct"], (int, float)):
                errs.append(f"{pr.get('ch')} 的 pct 要是數字或 null")
    for a in d.get("advice", []) or []:
        if isinstance(a, dict) and a.get("ch") and a["ch"] not in CH:
            errs.append(f"advice 的 ch 不認得：{a.get('ch')}")
    for r in d.get("rereads", []) or []:
        if r.get("ch") not in CH:
            errs.append(f"rereads 的 ch 不認得：{r.get('ch')}")
    if kind == "competitor":
        for h in d.get("hits", []) or []:
            for c in h.get("for", []) or []:
                if c not in CH:
                    errs.append(f"hits 的 for 不認得：{c}")
            if h.get("url") and not str(h["url"]).startswith("https://"):
                errs.append("hits 的 url 要是 https 開頭")
        for c in d.get("no_hits", []) or []:
            if c not in CH:
                errs.append(f"no_hits 不認得：{c}")
        for i in d.get("ideas", []) or []:
            for c in i.get("fit", []) or []:
                if c not in CH:
                    errs.append(f"ideas 的 fit 不認得：{c}")
        # 逐頻道對照（網頁「競品拆解」按我方頻道分段用的）
        chans = d.get("channels", []) or []
        hit_for = {c for h in d.get("hits", []) or [] for c in h.get("for", []) or []}
        seen = set()
        for c in chans:
            k = c.get("ch") if isinstance(c, dict) else None
            if k not in CH:
                errs.append(f"channels 的 ch 不認得：{k}")
                continue
            if k in seen:
                errs.append(f"channels 裡 {k} 重複了")
            seen.add(k)
            if c.get("status") not in ("hit", "none", "no_rival"):
                errs.append(f"channels 的 status 不對（{k}）：{c.get('status')}")
            elif (c["status"] == "hit") != (k in hit_for):
                errs.append(f"channels 的 {k} 是 {c['status']}，但 hits 的 for {'有' if k in hit_for else '沒有'}這個頻道")
        if chans:
            for k in sorted(hit_for - seen):
                errs.append(f"hits 的 for 有 {k}，channels 卻沒有這個頻道")
        for i in d.get("library", []) or []:
            if not isinstance(i, dict) or not i.get("formula"):
                errs.append("library 每筆要有 formula")
                continue
            for c in i.get("fit", []) or []:
                if c not in CH:
                    errs.append(f"library 的 fit 不認得：{c}")
        for i in d.get("thumb_design", []) or []:
            if not isinstance(i, dict) or not i.get("who") or not i.get("text"):
                errs.append("thumb_design 每筆要有 who 和 text")
        for k in ("formulas", "thumb_text", "weak", "caveats"):
            if any(not isinstance(x, str) or not x.strip() for x in d.get(k, []) or []):
                errs.append(f"{k} 每條要是一句文字")
    if kind in ("review", "nextday", "brief") and not d.get("programs"):
        errs.append("programs 是空的（報告裡應該有各頻道的表）")
    errs += ["出現" + x for x in private_hits(json.dumps(d, ensure_ascii=False))]
    return errs


def src_of(url):
    """把網盤文件的網址變成 12 個字元的指紋（認得出是不是同一份，但還原不回網址）。"""
    m = re.search(r"/d/([\w-]{20,})", url) or re.search(r"[?&]id=([\w-]{20,})", url) or re.search(r"/folders/([\w-]{20,})", url)
    return hashlib.sha1((m.group(1) if m else url).encode()).hexdigest()[:12]


def scan_public():
    """報告以外會公開的資料（選題、比對、節目、網頁資料）也掃一遍。"""
    bad = 0
    data = ROOT / "data"
    for p in sorted(list(data.glob("*.json")) + list(data.glob("topics/*.json")) + list(data.glob("matches/*.json"))):
        text = p.read_text(encoding="utf-8")
        strict = p.parent.name == "topics"
        hits = private_hits(text, names=strict)
        if hits:
            print("✗", p.relative_to(ROOT), "；".join("出現" + x for x in hits))
            bad += 1
    print("✓ 其他公開資料沒有同事名字、電郵、網盤連結" if not bad else "")
    return bad


def main():
    if len(sys.argv) > 2 and sys.argv[1] == "--hash":
        print(_h(sys.argv[2]))
        return
    if len(sys.argv) > 2 and sys.argv[1] == "--src":
        print(src_of(sys.argv[2]))
        return
    only = sys.argv[1] if len(sys.argv) > 1 else None
    bad = 0
    for kind in sorted(KINDS):
        if only and kind != only:
            continue
        files = sorted((ROOT / "data" / "reports" / kind).glob("2*.json"))
        for p in files:
            errs = check(p, kind)
            print(("✗" if errs else "✓"), f"{kind}/{p.name}", "；".join(errs))
            bad += bool(errs)
        if not files:
            print("–", kind, "還沒有檔案")
    if not only:
        bad += scan_public()
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
