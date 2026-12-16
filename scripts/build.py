#!/usr/bin/env python3
"""把選題、節目、流量、換標題縮圖的資料組成網頁要讀的 data/data.json。

讀：
  data/topics/<日期>.<來源>.json   每份選題文件整理出來的選題（見 docs/每日更新流程.md）
  data/episodes.json               各頻道主節目（scripts/fetch_cm.py 從頻道工作台抓）
  data/public.json、data/thumbs.json  YouTube 公開觀看數、縮圖存檔（scripts/yt_snapshot.py）
  data/reports/<種類>/*.json        四種報告（成效回顧、次日追蹤、競品拆解、流量簡報）
  data/matches/<日期>.json          逐天覆核過的「哪個節目用了哪個選題」（有的話以它為準）
  data/overrides.json              個別修正（add／remove）

寫：
  data/data.json

用法：
  python3 scripts/build.py           # 產生 data/data.json，印出摘要
  python3 scripts/build.py match 2026-12-10        # 印出那天每個節目對到的選題，檢查用
  python3 scripts/build.py match-input 2026-12-10  # 印出那天要覆核的材料（節目和選題清單）
"""
import glob
import json
import math
import os
import re
import sys
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone

try:
    from zoneinfo import ZoneInfo
    ET = ZoneInfo("America/New_York")
except Exception:  # pragma: no cover
    ET = timezone(timedelta(hours=-5))

try:
    import opencc
    _CC = opencc.OpenCC("s2t")
except Exception:  # 沒裝 opencc 也能跑，只是簡體字的標題比對會差一點
    _CC = None

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = lambda *p: os.path.join(ROOT, "data", *p)  # noqa: E731

KIND_LABEL = {"editor": "編輯選題", "ai_heat": "AI 全網熱度早報", "ai_news": "AI 新聞報告", "ai_brief": "AI 選題簡報"}
KIND_CODE = {"editor": "e", "ai_heat": "h", "ai_news": "n", "ai_brief": "b"}
KIND_ORDER = ["editor", "ai_heat", "ai_news", "ai_brief"]
REPORT_KINDS = [
    ("review", "每日選題成效回顧"),
    ("nextday", "第二天流量追蹤報告"),
    ("competitor", "競品內容與選題拆解"),
    ("brief", "每晚各頻道流量簡報"),
]
# 同一個人、同一家公司的不同寫法，比對前先統一
ALIASES = [
    ("特朗普", "川普"), ("英偉達", "輝達"), ("nvidia", "輝達"), ("普丁", "普京"), ("澤倫斯基", "澤連斯基"),
    ("馬姆達尼", "曼達尼"), ("梁杰財", "梁傑財"), ("梁潔才", "梁傑財"), ("梁杰才", "梁傑財"), ("梁傑才", "梁傑財"),
    ("台灣", "臺灣"), ("内", "內"),
]
# 太常見、單獨出現不能當成「用了這個選題」的詞
GENERIC = {"中共", "中國", "美國", "北京", "習近平", "川普", "大陸", "官方", "政府", "白宮", "國會", "經濟", "臺灣", "華人", "中美", "美中"}
WINDOW_DAYS = 1          # 節目可以對到當天和前幾天的選題
MIN_SCORE = 1.0
MAX_TOPICS_PER_EP = 4


def load(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return default


def norm(s):
    if not s:
        return ""
    if _CC:
        s = _CC.convert(s)
    s = s.lower()
    for a, b in ALIASES:
        s = s.replace(a, b)
    return re.sub(r"[\s\W_]+", "", s, flags=re.UNICODE)


def dshift(d, n):
    return (date.fromisoformat(d) + timedelta(days=n)).isoformat()


def tier_of(section):
    s = section or ""
    if "排除" in s:
        return "excluded"
    if any(k in s for k in ("備選", "附錄", "回顧", "模組C", "模組 C")):
        return "pool"
    return "main"


def num(s):
    """'24.9K' → 24900；'15.8%' → 15.8；讀不出來回 None。"""
    if s is None:
        return None
    if isinstance(s, (int, float)):
        return float(s)
    m = re.match(r"^\s*([\d.,]+)\s*([KkMm萬]?)\s*%?\s*$", str(s))
    if not m:
        return None
    try:
        v = float(m.group(1).replace(",", ""))
    except ValueError:
        return None
    return v * {"K": 1e3, "k": 1e3, "M": 1e6, "m": 1e6, "萬": 1e4}.get(m.group(2), 1)


# ---------- 選題 ----------

def load_topics():
    topics, docs = [], []
    for path in sorted(glob.glob(D("topics", "*.json"))):
        d = load(path, None)
        if not d:
            continue
        kind = d.get("kind") or os.path.basename(path).split(".")[1]
        docs.append({
            "date": d["date"], "kind": kind, "label": KIND_LABEL.get(kind, kind),
            "title": d.get("doc_title"), "n": len(d.get("topics") or []),
            "note": d.get("note"), "legend": d.get("legend"),
        })
        mmdd = d["date"][5:7] + d["date"][8:10]
        for t in d.get("topics") or []:
            kws = []
            for k in t.get("keywords") or []:
                nk = norm(k)
                if len(nk) >= 2 and nk not in kws:
                    kws.append(nk)
            topics.append({
                "id": "%s%s%02d" % (mmdd, KIND_CODE.get(kind, "x"), t.get("n") or 0),
                "date": d["date"], "src": kind, "section": t.get("section"), "tier": tier_of(t.get("section")),
                "form": t.get("kind"), "code": t.get("code"),
                "title": t.get("title"), "cat": t.get("category") or "其他",
                "summary": t.get("summary"), "angle": t.get("angle"),
                "ideas": [x for x in (t.get("title_ideas") or []) if x][:3],
                "suggest": t.get("suggest"), "score": t.get("score"), "heat": t.get("heat"), "risk": t.get("risk"),
                "links": [{"t": l.get("t"), "u": l.get("u")} for l in (t.get("links") or [])][:8],
                "kw": [k for k in (t.get("keywords") or []) if k][:10],
                "_kw": kws,
            })
    return topics, docs


# ---------- 比對：哪個節目用了哪個選題 ----------

def load_matches():
    """data/matches/<日期>.json：逐天覆核過的結果，{"episodes": {"影片ID": [{"id": "選題ID", "sure": true}]}}。"""
    out = {}
    for path in sorted(glob.glob(D("matches", "*.json"))):
        d = load(path, None) or {}
        for vid, lst in (d.get("episodes") or {}).items():
            out[vid] = lst or []
    return out


def load_segments():
    """選題成效回顧裡「各主節目對照」的題材比重：{(日期, 頻道): {"basis": "srt", "segs": [{"t","pct","open"}]}}。"""
    out = {}
    for path in sorted(glob.glob(D("reports", "review", "2*.json"))):
        r = load(path, None) or {}
        for pr in r.get("programs") or []:
            sg = [x for x in (pr.get("segments") or []) if x.get("t")]
            if sg:
                out[(r.get("date"), pr.get("ch"))] = {"basis": pr.get("basis") or "", "segs": sg}
    return out


AD_WORDS = ("廣告", "推銷", "業配", "贊助")


def match_input(d, topics, eps, channels):
    """印出某一天要覆核的材料：當天的節目，和當天、前一天的選題。"""
    names = {c["key"]: c["name"] for c in channels}
    segs = load_segments()
    lines = ["# %s 的節目" % d]
    for e in sorted([e for e in eps if e["date"] == d], key=lambda e: e.get("start") or ""):
        lines.append("- %s｜%s｜%s" % (e["id"], names.get(e["ch"], e["ch"]), e.get("title") or ""))
        if e.get("title_first") and e["title_first"] != e.get("title"):
            lines.append("    （最初的標題：%s）" % e["title_first"])
        sg = segs.get((d, e["ch"]))
        if sg and sg["segs"]:
            lines.append("    成效回顧裡這集的題材（%s）：%s" % (
                "用字幕核對" if sg["basis"] == "srt" else "只依標題",
                "　".join("[%d] %s%s%s" % (i, x["t"], " %s%%" % x["pct"] if x.get("pct") is not None else "",
                                          "（開場）" if x.get("open") else "") for i, x in enumerate(sg["segs"]))))
    for back in range(0, WINDOW_DAYS + 1):
        td = dshift(d, -back)
        ts = [t for t in topics if t["date"] == td]
        lines.append("")
        lines.append("# %s 的選題（%s，%d 個）" % (td, "當天" if back == 0 else "前 %d 天" % back, len(ts)))
        for t in ts:
            lines.append("- %s｜%s｜%s｜%s%s" % (t["id"], KIND_LABEL.get(t["src"], t["src"]), t["title"], (t.get("summary") or "")[:70],
                                              "｜【編輯建議排除】" if t["tier"] == "excluded" else ""))
    return "\n".join(lines)

def match(topics, eps, overrides):
    titles = {e["id"]: norm((e.get("title_first") or "") + " " + (e.get("title") or "")) for e in eps}
    # 同一天有很多個選題都帶的詞（例如峰會那週的「G20」）是當天的大背景，單靠它不算用了某個選題
    day_freq = defaultdict(Counter)
    for t in topics:
        for k in t["_kw"]:
            day_freq[t["date"]][k] += 1

    def weight(k, d):
        if k in GENERIC:
            return 0.2
        if day_freq[d][k] >= 4:
            return 0.5
        return 1.0 if len(k) >= 3 else 0.7

    by_date = defaultdict(list)
    for t in topics:
        by_date[t["date"]].append(t)
    forced = overrides.get("add", {})      # {"影片ID": ["選題ID", ...]}
    blocked = overrides.get("remove", {})  # {"影片ID": ["選題ID", ...]}
    tmap = {t["id"]: t for t in topics}

    reviewed = load_matches()
    for e in eps:
        if e["id"] in reviewed:
            # 人工（Claude 逐天覆核）看過的，以覆核結果為準
            e["topics"] = [dict({"id": m["id"], "s": 9, "hit": [], "sure": bool(m.get("sure", True)), "rev": True},
                                **({"segs": m["segs"]} if m.get("segs") else {}))
                           for m in reviewed[e["id"]] if m.get("id") in tmap][:MAX_TOPICS_PER_EP + 4]
            e["rev"] = True
            continue
        s = titles[e["id"]]
        cands = []
        for back in range(0, WINDOW_DAYS + 1):
            td = dshift(e["date"], -back)
            for t in by_date.get(td, []):
                hits = [(k, weight(k, td)) for k in t["_kw"] if k in s]
                if not hits:
                    continue
                # 長的關鍵詞包含短的（「黃仁勳聽證」和「黃仁勳」）只算一次
                hits.sort(key=lambda x: -len(x[0]))
                kept = []
                for k, w in hits:
                    if not any(k in k2 for k2, _ in kept):
                        kept.append((k, w))
                score = sum(w for _, w in kept)
                if score < MIN_SCORE or not any(w >= 0.7 for _, w in kept):
                    continue
                score -= 0.2 * back
                cands.append((score, t, [k for k, _ in kept]))
        cands.sort(key=lambda x: (-x[0], x[1]["tier"] != "main"))
        out, seen = [], set()
        for score, t, hit in cands:
            if t["id"] in blocked.get(e["id"], []) or t["id"] in seen:
                continue
            seen.add(t["id"])
            out.append({"id": t["id"], "s": round(score, 2), "hit": hit[:4], "sure": score >= 1.7})
        out = out[:MAX_TOPICS_PER_EP]
        for tid in forced.get(e["id"], []):
            if tid in tmap and tid not in {x["id"] for x in out}:
                out.insert(0, {"id": tid, "s": 9, "hit": [], "sure": True, "manual": True})
        e["topics"] = out


# ---------- 節目 ----------

def enrich_episodes(eps, public, thumbs):
    for e in eps:
        p = public.get(e["id"]) or {}
        reads = p.get("reads") or []
        if reads:
            e["pub"] = {"v": reads[-1]["v"], "t": reads[-1]["t"]}
            if len(reads) > 1:
                e["pub_hist"] = reads[-8:]
        th = thumbs.get(e["id"]) or []
        if len(th) > 1:
            e["thumbs"] = [{"f": x["f"], "t": x["t"]} for x in th]
        # 換標題縮圖前後的點擊率：取改動時間前後最近的兩次後台讀數
        rd = sorted([r for r in (e.get("reads") or {}).values() if r.get("t")], key=lambda r: r["t"])
        for ev in e.get("timeline") or []:
            if not ev.get("t"):
                continue
            before = [r for r in rd if r["t"] <= ev["t"] and r.get("ctr")]
            after = [r for r in rd if r["t"] > ev["t"] and r.get("ctr")]
            if before:
                ev["ctr_b"] = before[-1]["ctr"]
            if after:
                ev["ctr_a"] = after[0]["ctr"]
        e["changes"] = len(e.get("timeline") or [])
        e["title_changed"] = bool(e.get("title_first") and e.get("title") and e["title_first"] != e["title"])


def mean(xs):
    xs = [x for x in xs if isinstance(x, (int, float))]
    return round(sum(xs) / len(xs), 3) if xs else None


def verdict_counts(eps):
    c = Counter(e.get("verdict") or "未判定" for e in eps)
    return {"ok": c.get("正常", 0), "watch": c.get("待觀察", 0), "low": c.get("異常", 0), "na": c.get("未判定", 0)}


# ---------- 報告（四個資料夾） ----------

# 流量判定的用字全網站統一（主管 2026-12-15、12-16 決定）：流量正常／流量一般／流量偏低。
# 監測資料和報告原文寫的是 正常／待觀察／異常。整理報告時就該用統一的寫法；
# 這裡再換一次，漏掉的也不會出現在網頁上。換過的字再換一次不會變。
DAILY = {"brief", "nextday", "review"}      # 講流量判定的三種每日報告；競品報告的「正常」「異常」不是判定，不動
KEEP = {"title", "url", "src", "date", "kind", "ch", "data_time"}   # 片名、網址這些欄位不動
_TITLE = re.compile(r"(〈[^〉]*〉|《[^》]*》)")  # 文字裡引用的片名也不動
_OK = re.compile(r"(?<!流量)(?<!不)正常(?!化|運作|播出|更新|發片|開播|上片|發揮)")
_LOW = re.compile(r"(?<!重大)異常(?!高|低|多|少|值|亮相|動作)")


def reword_text(s, daily=True):
    s = s.replace("待觀察", "流量一般")
    if not daily:
        return s
    parts = _TITLE.split(s)
    for i in range(0, len(parts), 2):
        t = parts[i].replace("流量異常", "流量偏低")
        parts[i] = _LOW.sub("流量偏低", _OK.sub("流量正常", t))
    return "".join(parts)


def reword(o, daily=True, key=""):
    if isinstance(o, str):
        return o if key in KEEP else reword_text(o, daily)
    if isinstance(o, list):
        return [reword(x, daily, key) for x in o]
    if isinstance(o, dict):
        return {k: reword(v, daily, k) for k, v in o.items()}
    return o


def load_reports():
    out = {}
    for kind, label in REPORT_KINDS:
        items = []
        for path in sorted(glob.glob(D("reports", kind, "2*.json")), reverse=True):
            r = load(path, None)
            if r:
                items.append(reword(r, kind in DAILY))
        state = load(D("reports", kind, "_state.json"), None) or {}
        out[kind] = {"label": label, "state": state.get("state") or ("已接入" if items else "待接入"),
                     "note": state.get("note"), "items": items}
    return out


# ---------- 主程式 ----------

def build():
    topics, docs = load_topics()
    store = load(D("episodes.json"), {})
    eps = sorted(store.values(), key=lambda e: (e["date"], e.get("start") or ""), reverse=True)
    channels = load(D("channels.json"), [])
    public = load(D("public.json"), {})
    thumbs = load(D("thumbs.json"), {})
    overrides = load(D("overrides.json"), {})
    meta = load(D("cm_meta.json"), {})

    first_topic_date = min([t["date"] for t in topics], default=None)
    # 選題從哪天開始有，節目就從前一天開始放（更早的節目沒有選題可以對）
    if first_topic_date:
        eps = [e for e in eps if e["date"] >= first_topic_date]

    enrich_episodes(eps, public, thumbs)
    match(topics, eps, overrides)

    segs = load_segments()
    topic_days = {t["date"] for t in topics}
    for e in eps:
        sg = segs.get((e["date"], e["ch"]))
        if not sg:
            continue
        rows = [dict(x) for x in sg["segs"]]
        for x in rows:
            if any(w in x["t"] for w in AD_WORDS):
                x["ad"] = True
        for m in e["topics"]:
            for i in m.get("segs") or []:
                if isinstance(i, int) and 0 <= i < len(rows) and not rows[i].get("ad"):
                    if m.get("sure") and "tid" not in rows[i]:
                        rows[i]["tid"] = m["id"]
                    elif not m.get("sure") and "tid" not in rows[i]:
                        rows[i].setdefault("may", m["id"])
        e["segs"] = rows
        e["seg_basis"] = sg["basis"]
        # 當天和前一天都沒有選題文件的節目，沒有東西可以比，不算「0% 來自選題」
        if not any(dshift(e["date"], -k) in topic_days for k in range(0, WINDOW_DAYS + 1)):
            e["no_pool"] = True
        elif any(x.get("pct") is not None for x in rows):
            e["cov"] = sum(x.get("pct") or 0 for x in rows if x.get("tid"))

    emap = {e["id"]: e for e in eps}
    # 確定對上的（sure）才算「採用」；不太確定的另外記成「可能」
    used_by, maybe_by = defaultdict(list), defaultdict(list)
    for e in eps:
        for m in e["topics"]:
            (used_by if m.get("sure") else maybe_by)[m["id"]].append(e["id"])
        e["used"] = any(m.get("sure") for m in e["topics"])
    for t in topics:
        ids = used_by.get(t["id"], [])
        es = [emap[i] for i in ids]
        t["eps"] = ids
        t["maybe"] = maybe_by.get(t["id"], [])
        t["n_ch"] = len({e["ch"] for e in es})
        t["ratio"] = mean([e.get("ratio") for e in es])
        t["v"] = verdict_counts(es) if es else None
        best = max([e for e in es if e.get("ratio") is not None], key=lambda e: e["ratio"], default=None)
        t["best"] = best["id"] if best else None
        del t["_kw"]

    # 每一天的摘要
    all_dates = sorted({t["date"] for t in topics} | {e["date"] for e in eps})
    days = []
    for d in all_dates:
        ts = [t for t in topics if t["date"] == d]
        main = [t for t in ts if t["tier"] != "excluded"]
        es = [e for e in eps if e["date"] == d]
        matched = [e for e in es if e["used"]]
        days.append({
            "date": d,
            "topics": len(main), "used": sum(1 for t in main if t["eps"]),
            "excluded": sum(1 for t in ts if t["tier"] == "excluded"),
            "eps": len(es), "eps_matched": len(matched),
            "v": verdict_counts(es),
            "ratio": mean([e.get("ratio") for e in es]),
            "ratio_matched": mean([e.get("ratio") for e in matched]),
            "ratio_other": mean([e.get("ratio") for e in es if not e["used"]]),
            "changes": sum(e["changes"] for e in es),
            "docs": [x for x in docs if x["date"] == d],
        })

    # 題材類別（全部期間）
    cats = []
    for c, ts in sorted(Counter(t["cat"] for t in topics if t["tier"] != "excluded").items(), key=lambda x: -x[1]):
        tl = [t for t in topics if t["cat"] == c and t["tier"] != "excluded"]
        used = [t for t in tl if t["eps"]]
        ep_ids = {i for t in used for i in t["eps"]}
        cats.append({"cat": c, "topics": len(tl), "used": len(used),
                     "eps": len(ep_ids), "ratio": mean([emap[i].get("ratio") for i in ep_ids])})

    # 來源（編輯／AI 報告）
    srcs = []
    for k in KIND_ORDER:
        tl = [t for t in topics if t["src"] == k and t["tier"] != "excluded"]
        if not tl:
            continue
        used = [t for t in tl if t["eps"]]
        ep_ids = {i for t in used for i in t["eps"]}
        srcs.append({"src": k, "label": KIND_LABEL[k], "topics": len(tl), "used": len(used),
                     "days": len({t["date"] for t in tl}), "ratio": mean([emap[i].get("ratio") for i in ep_ids])})

    # 各頻道
    ch_stats = []
    for c in channels:
        es = [e for e in eps if e["ch"] == c["key"]]
        m = [e for e in es if e["used"]]
        ch_stats.append({"key": c["key"], "name": c["name"], "handle": c.get("handle"),
                         "eps": len(es), "matched": len(m), "v": verdict_counts(es),
                         "ratio": mean([e.get("ratio") for e in es]),
                         "ratio_matched": mean([e.get("ratio") for e in m]),
                         "changes": sum(e["changes"] for e in es)})

    now = datetime.now(ET)
    data = {
        "schema": 1,
        "generated_et": now.strftime("%Y-%m-%d %H:%M"),
        "today": now.strftime("%Y-%m-%d"),
        "sources": {
            "topics": {"label": "選題網盤", "last": max([x["date"] for x in docs], default=None), "docs": len(docs)},
            "monitor": {"label": "節目監測", "last": meta.get("generated_et")},
            "youtube": {"label": "YouTube 公開頁面", "last": max([r["reads"][-1]["t"] for r in public.values() if r.get("reads")], default=None)},
        },
        "rules": meta.get("rules") or {},
        "channels": ch_stats,
        "days": days,
        "topics": topics,
        "episodes": eps,
        "cats": cats,
        "srcs": srcs,
        "reports": load_reports(),
        "kind_label": KIND_LABEL,
    }
    return data


def main():
    if len(sys.argv) > 2 and sys.argv[1] == "match-input":
        topics, _ = load_topics()
        eps = list(load(D("episodes.json"), {}).values())
        print(match_input(sys.argv[2], topics, eps, load(D("channels.json"), [])))
        return
    data = build()
    if len(sys.argv) > 2 and sys.argv[1] == "match":
        tmap = {t["id"]: t for t in data["topics"]}
        for e in data["episodes"]:
            if e["date"] != sys.argv[2]:
                continue
            print("\n[%s] %s" % (e["ch"], e["title"][:70]))
            for m in e["topics"]:
                print("   %s %.2f %s ← %s (%s)" % ("●" if m["sure"] else "○", m["s"], tmap[m["id"]]["title"], "、".join(m["hit"]), m["id"]))
            if not e["topics"]:
                print("   （沒對到）")
        return
    out = D("data.json")
    with open(out + ".tmp", "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(out + ".tmp", out)
    t_main = [t for t in data["topics"] if t["tier"] != "excluded"]
    eps = data["episodes"]
    print("資料時間 %s ET" % data["generated_et"])
    print("選題 %d 個（另有建議排除 %d 個），%d 天；被節目用到 %d 個" % (
        len(t_main), len(data["topics"]) - len(t_main), len({t["date"] for t in data["topics"]}), sum(1 for t in t_main if t["eps"])))
    print("節目 %d 集；對到選題 %d 集；有換標題縮圖 %d 集" % (
        len(eps), sum(1 for e in eps if e["used"]), sum(1 for e in eps if e["changes"])))
    print("data.json %.0f KB" % (os.path.getsize(out) / 1024))


if __name__ == "__main__":
    main()
