# 選題追蹤平台

把每天的選題、各頻道實際做的節目、標題和縮圖、流量、第二天的追蹤、選題成效放在一起看的網頁。

網頁：https://clxecho-a11y.github.io/kx-topic-platform/

- 純靜態網頁（`index.html`、`style.css`、`app.js`），資料在 `data/data.json`。
- 資料每天更新兩次（美東時間晚上 11 點、上午 11 點半），做法見 `docs/每日更新流程.md`。
- 這個程式庫和網頁都是公開的，不放任何人的姓名、電郵、公司內部文件的連結。

在本機看：

```bash
python3 -m http.server 8765
```

然後打開 http://localhost:8765/
