#!/usr/bin/env python3
"""從「頻道工作台」（kx-cm-platform）抓最新的監測資料，併入 data/episodes.json。

頻道工作台每 15–30 分鐘更新一次，裡面有 12 個頻道主節目的：
標題（最初／現在）、開播與下播時間、流量判定（和頻道自己的基準比）、
YouTube Studio 讀數（曝光、點擊率、觀看）、換標題／縮圖／A/B 的時間線。
它只保留最近 21 天，所以這裡把每一集存進自己的 data/episodes.json，
超過 21 天的舊節目不會消失。

用法：
  python3 scripts/fetch_cm.py            # 從公開網址抓
  python3 scripts/fetch_cm.py <檔案>     # 用已經下載好的 data.json
"""
import json
import os
import sys
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = "https://clxecho-a11y.github.io/kx-cm-platform/data/data.json"
STORE = os.path.join(ROOT, "data", "episodes.json")
CHANNELS = os.path.join(ROOT, "data", "channels.json")
META = os.path.join(ROOT, "data", "cm_meta.json")

READ_KEYS = [("first", "first"), ("30m", "m30"), ("2h", "h2"), ("6h", "h6"), ("next_morning", "next")]


def load(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return default


def save(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, path)


def fetch():
    if len(sys.argv) > 1:
        with open(sys.argv[1], encoding="utf-8") as f:
            return json.load(f)
    req = urllib.request.Request(SRC + "?t=%d" % int(time.time()), headers={"User-Agent": "kx-topic-platform"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode("utf-8"))


def val(x):
    """Studio 讀數是 {"v": "24.9K", "unverified": true} 這種形狀。"""
    if not isinstance(x, dict) or x.get("v") in (None, ""):
        return None
    return x["v"]


def slim_read(p):
    if not isinstance(p, dict) or not p.get("read_et"):
        return None
    out = {"t": p["read_et"], "state": p.get("state")}
    for k_src, k_dst in (("impressions", "imp"), ("ctr", "ctr"), ("views", "views")):
        v = val(p.get(k_src))
        if v is not None:
            out[k_dst] = v
    if not any(k in out for k in ("imp", "ctr", "views")):
        return None
    return out


def slim(e):
    off = e.get("official") or {}
    pk = e.get("package") or {}
    pts = pk.get("points") or {}
    reads = {}
    for k_src, k_dst in READ_KEYS:
        r = slim_read(pts.get(k_src))
        if r:
            reads[k_dst] = r
    timeline = []
    for t in pk.get("timeline") or []:
        item = {"t": t.get("t"), "kind": t.get("kind"), "label": t.get("label")}
        if t.get("manual"):
            item["manual"] = True
        if t.get("inferred"):
            item["inferred"] = True
        if t.get("before") or t.get("after"):
            item["before"] = t.get("before")
            item["after"] = t.get("after")
        timeline.append(item)
    ab = pk.get("ab") or {}
    latest = e.get("latest") or {}
    out = {
        "id": e["video_id"],
        "date": e["date"],
        "ch": e["channel_key"],
        "series": e.get("series"),
        "main": bool(e.get("is_main")),
        "form": e.get("form"),
        "start": e.get("start_et"),
        "end": e.get("end_et"),
        "title": pk.get("title_now") or e.get("title"),
        "title_first": pk.get("title_first") or e.get("title"),
        "verdict": off.get("verdict"),
        "verdict_state": e.get("verdict_state"),
        "ratio": off.get("ratio"),
        "views": off.get("views"),
        "base": off.get("baseline_views"),
        "basis": off.get("basis"),
        "due": off.get("due_et"),
        "rule": e.get("rule"),
        "latest_views": latest.get("views"),
        "latest_at": latest.get("at_et"),
        "reads": reads,
        "timeline": timeline,
        "ab": ab.get("status"),
    }
    return out


def main():
    d = fetch()
    store = load(STORE, {})
    before = len(store)
    for e in d.get("episodes", []):
        if not e.get("video_id"):
            continue
        s = slim(e)
        old = store.get(s["id"])
        if old:
            # 換標題／縮圖的紀錄只會增加；來源偶爾少給時保留舊的
            if len(old.get("timeline") or []) > len(s["timeline"]):
                s["timeline"] = old["timeline"]
            for k, v in (old.get("reads") or {}).items():
                s["reads"].setdefault(k, v)
            if not s.get("title_first"):
                s["title_first"] = old.get("title_first")
        store[s["id"]] = s
    save(STORE, store)
    chans = [{"key": c["key"], "name": c["name"]} for c in d.get("channels", []) if c.get("monitored", True)]
    old_ch = {c["key"]: c for c in load(CHANNELS, [])}
    for c in chans:
        for k in ("handle", "channel_id"):
            if old_ch.get(c["key"], {}).get(k):
                c[k] = old_ch[c["key"]][k]
    save(CHANNELS, chans)
    save(META, {
        "generated_et": d.get("generated_et"),
        "traffic_last_et": ((d.get("status") or {}).get("traffic") or {}).get("last_success_et"),
        "title_log_last_et": ((d.get("status") or {}).get("title_log") or {}).get("last_round_et"),
        "rules": {k: (d.get("rules") or {}).get(k) for k in ("low_ratio", "timely_hours")},
    })
    dates = sorted({e["date"] for e in store.values()})
    print("頻道工作台資料時間：%s" % d.get("generated_et"))
    print("節目：這次 %d 集，累積 %d 集（原有 %d），%s ～ %s" % (len(d.get("episodes", [])), len(store), before, dates[0], dates[-1]))
    print("頻道：%d 個" % len(chans))


if __name__ == "__main__":
    main()
