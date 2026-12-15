#!/usr/bin/env python3
"""讀 YouTube 公開頁面：各頻道節目目前的標題、公開觀看數、縮圖。

只讀公開頁面，不登入、不用 API 金鑰。
- 頻道的「影片」「直播」分頁：每支影片目前的標題、觀看數（大數字是約數，例如 6.5萬）、縮圖版本。
- 縮圖：下載目前的縮圖，和上次存的比對，不一樣就另存一張（thumbs/<影片ID>/），
  之後就看得到換縮圖前後的圖。公開頁面看不到「以前」的縮圖，所以只能從開始存的那天算起。

結果：
  data/public.json   每支影片每次讀到的觀看數、標題
  data/thumbs.json   每支影片存過的縮圖
  thumbs/<id>/<n>.jpg

用法：
  python3 scripts/yt_snapshot.py            # 全部頻道
  python3 scripts/yt_snapshot.py handles    # 只補頻道的 YouTube 帳號（第一次用）
"""
import hashlib
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

try:
    from zoneinfo import ZoneInfo
    ET = ZoneInfo("America/New_York")
except Exception:  # pragma: no cover
    ET = timezone(timedelta(hours=-5))

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHANNELS = os.path.join(ROOT, "data", "channels.json")
EPISODES = os.path.join(ROOT, "data", "episodes.json")
PUBLIC = os.path.join(ROOT, "data", "public.json")
THUMBS = os.path.join(ROOT, "data", "thumbs.json")
THUMB_DIR = os.path.join(ROOT, "thumbs")
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
THUMB_DAYS = 10      # 只追最近幾天節目的縮圖
KEEP_READS = 12      # 每支影片最多留幾次觀看數讀數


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


def get(url, binary=False, timeout=40):
    req = urllib.request.Request(url, headers={
        "User-Agent": UA, "Accept-Language": "zh-TW,zh;q=0.9", "Cookie": "SOCS=CAI; CONSENT=YES+1"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        b = r.read()
    return b if binary else b.decode("utf-8", "replace")


def now_et():
    return datetime.now(ET).strftime("%Y-%m-%d %H:%M")


def parse_count(s):
    """'8055' → 8055；'6.5萬' → 65000；'1.2億' → 120000000；'觀看次數：1,234次' → 1234。"""
    if not s:
        return None
    s = s.replace(",", "").replace("觀看次數：", "").replace("次", "").strip()
    m = re.match(r"^([\d.]+)\s*([萬億KkMm]?)", s)
    if not m:
        return None
    n = float(m.group(1))
    mult = {"萬": 1e4, "億": 1e8, "K": 1e3, "k": 1e3, "M": 1e6, "m": 1e6}.get(m.group(2), 1)
    return int(round(n * mult))


def find_handles():
    """用每個頻道最近一集的影片 ID 問 YouTube oEmbed，拿到頻道的帳號（@handle）。"""
    chans = load(CHANNELS, [])
    eps = load(EPISODES, {})
    latest = {}
    for e in sorted(eps.values(), key=lambda x: x.get("start") or ""):
        latest[e["ch"]] = e["id"]
    for c in chans:
        if c.get("handle") or c["key"] not in latest:
            continue
        u = "https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(
            "https://www.youtube.com/watch?v=" + latest[c["key"]], safe="")
        try:
            d = json.loads(get(u))
            m = re.search(r"youtube\.com/(@[^/?]+)", d.get("author_url", ""))
            if m:
                c["handle"] = urllib.parse.unquote(m.group(1))
                print("  %s → %s" % (c["name"], c["handle"]))
        except Exception as ex:  # noqa
            print("  %s：讀不到（%s）" % (c["name"], ex))
        time.sleep(0.4)
    save(CHANNELS, chans)
    return chans


def lockups(html):
    m = re.search(r"var ytInitialData\s*=\s*(\{.*?\});</script>", html, re.S)
    if not m:
        return []
    data = json.loads(m.group(1))
    out = []

    def texts(o, acc):
        if isinstance(o, dict):
            for k, x in o.items():
                if k == "content" and isinstance(x, str):
                    acc.append(x)
                else:
                    texts(x, acc)
        elif isinstance(o, list):
            for x in o:
                texts(x, acc)
        return acc

    def walk(o):
        if isinstance(o, dict):
            lv = o.get("lockupViewModel")
            if isinstance(lv, dict) and lv.get("contentType") == "LOCKUP_CONTENT_TYPE_VIDEO":
                tx = texts(lv.get("metadata"), [])
                img = ""
                try:
                    img = lv["contentImage"]["thumbnailViewModel"]["image"]["sources"][0]["url"]
                except Exception:  # noqa
                    pass
                ver = re.search(r"/vi/[\w-]{11}/([\w]+)\.jpg", img)
                out.append({
                    "id": lv.get("contentId"),
                    "title": tx[0] if tx else None,
                    "views": parse_count(tx[1]) if len(tx) > 1 else None,
                    "views_text": tx[1] if len(tx) > 1 else None,
                    "age": tx[2] if len(tx) > 2 else None,
                    "thumb_ver": ver.group(1) if ver else None,
                })
            for x in o.values():
                walk(x)
        elif isinstance(o, list):
            for x in o:
                walk(x)

    walk(data)
    return out


def snapshot_channels(chans):
    public = load(PUBLIC, {})
    t = now_et()
    ok = 0
    for c in chans:
        if not c.get("handle"):
            continue
        seen = {}
        for tab in ("streams", "videos"):
            try:
                html = get("https://www.youtube.com/%s/%s" % (urllib.parse.quote(c["handle"]), tab))
                for v in lockups(html):
                    if v["id"] and v["id"] not in seen:
                        seen[v["id"]] = v
            except Exception as ex:  # noqa
                print("  %s/%s：讀不到（%s）" % (c["name"], tab, str(ex)[:60]))
            time.sleep(0.6)
        if seen:
            ok += 1
        for vid, v in seen.items():
            rec = public.setdefault(vid, {"ch": c["key"], "reads": []})
            rec["ch"] = c["key"]
            rec["title"] = v["title"]
            rec["thumb_ver"] = v["thumb_ver"]
            if v["views"] is not None:
                rec["reads"].append({"t": t, "v": v["views"]})
                rec["reads"] = rec["reads"][-KEEP_READS:]
        print("  %s：%d 支" % (c["name"], len(seen)))
    save(PUBLIC, public)
    return public, ok


def snapshot_thumbs():
    eps = load(EPISODES, {})
    thumbs = load(THUMBS, {})
    cutoff = (datetime.now(ET) - timedelta(days=THUMB_DAYS)).strftime("%Y-%m-%d")
    t = now_et()
    new = changed = 0
    for e in eps.values():
        if e["date"] < cutoff:
            continue
        vid = e["id"]
        try:
            b = get("https://i.ytimg.com/vi/%s/mqdefault.jpg" % vid, binary=True, timeout=25)
        except Exception:  # noqa
            continue
        h = hashlib.sha1(b).hexdigest()[:12]
        lst = thumbs.setdefault(vid, [])
        if lst and lst[-1]["h"] == h:
            lst[-1]["last"] = t
            continue
        n = len(lst) + 1
        d = os.path.join(THUMB_DIR, vid)
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, "%d.jpg" % n), "wb") as f:
            f.write(b)
        lst.append({"n": n, "h": h, "t": t, "last": t, "f": "thumbs/%s/%d.jpg" % (vid, n)})
        if n == 1:
            new += 1
        else:
            changed += 1
        time.sleep(0.15)
    save(THUMBS, thumbs)
    return new, changed


def main():
    chans = find_handles()
    if len(sys.argv) > 1 and sys.argv[1] == "handles":
        return
    print("讀各頻道公開頁面（%s ET）" % now_et())
    public, ok = snapshot_channels(chans)
    print("頻道讀到 %d／%d，累積 %d 支影片的公開觀看數" % (ok, len(chans), len(public)))
    new, changed = snapshot_thumbs()
    print("縮圖：第一次存 %d 張，發現換圖 %d 張" % (new, changed))


if __name__ == "__main__":
    main()
