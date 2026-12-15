/* 選題追蹤平台 — 讀 data/data.json，畫出七個分頁。沒有用任何外部套件。 */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => (/^https?:\/\//i.test(u || '') ? u : null);
const WK = ['日', '一', '二', '三', '四', '五', '六'];
const dt = d => new Date(d + 'T12:00:00Z');
const md = d => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '');
const wk = d => '週' + WK[dt(d).getUTCDay()];
const hm = t => (t ? t.slice(11, 16) : '');
const mdhm = (t, base) => (!t ? '' : (base && t.slice(0, 10) === base ? hm(t) : `${md(t.slice(0, 10))} ${hm(t)}`));
const fmtN = n => {
  if (n == null || isNaN(n)) return '—';
  if (n >= 1e8) return (n / 1e8).toFixed(1).replace(/\.0$/, '') + ' 億';
  if (n >= 1e4) return (n / 1e4).toFixed(1).replace(/\.0$/, '') + ' 萬';
  return Math.round(n).toLocaleString('en-US');
};
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const thumb = id => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg`;
const yt = id => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
const ICON = {
  ok: '<svg viewBox="0 0 16 16"><path d="m3.500 8.500 3 3 6-7"/></svg>',
  watch: '<svg viewBox="0 0 16 16"><path d="M8 3.500v5.500M8 12v.500"/></svg>',
  low: '<svg viewBox="0 0 16 16"><path d="M8 3v9.500M4 9l4 4 4-4"/></svg>',
  na: '<svg viewBox="0 0 16 16"><path d="M4 8h8"/></svg>',
  ext: '<svg viewBox="0 0 16 16"><path d="M6.500 3.500H3.500v9h9V9.500M9.500 3.500h3v3M12.500 3.500 7.500 8.500"/></svg>',
  arrow: '<svg viewBox="0 0 16 16"><path d="M3 8h10M9 4l4 4-4 4"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  layers: '<svg viewBox="0 0 24 24"><path d="M12 3.500 3.500 8 12 12.500 20.500 8z"/><path d="M3.500 12 12 16.500 20.500 12"/><path d="M3.500 16 12 20.500 20.500 16"/></svg>',
  play: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="13" rx="3"/><path d="m10.500 9 4 2.500-4 2.500z"/></svg>',
  image: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m6.500 15.500 3.500-3.500 3 3 2-2 2.500 2.500"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/></svg>',
  tri: '<svg viewBox="0 0 24 24"><path d="M9 6.500v11l9-5.500z"/></svg>',
};
/* 到 YouTube 看原節目：每個出現具體節目的地方都要有。帶 data-yt 的連結開新分頁，不會打開節目視窗 */
const ytAttr = id => `data-yt href="${yt(id)}" target="_blank" rel="noopener noreferrer"`;
const ytLink = (id, label = 'YouTube') => `<a class="yl" ${ytAttr(id)} title="到 YouTube 看這集節目">${esc(label)}${ICON.ext}</a>`;
const ytThumb = (id, title, inner = '', tag = true) => `<a class="thumb" ${ytAttr(id)} title="到 YouTube 看這集節目" aria-label="到 YouTube 看這集節目${title ? '：' + esc(title) : ''}">${img(id, '')}<span class="play" aria-hidden="true">${ICON.tri}</span>${inner}${tag ? `<span class="br"><span class="tag">YouTube${ICON.ext}</span></span>` : ''}</a>`;
const VLAB = { ok: '流量正常', watch: '待觀察', low: '流量偏低', na: '未判定' };
const VKEY = { '正常': 'ok', '待觀察': 'watch', '異常': 'low' };
const SRC = {
  editor: { s: '編輯', tile: 'butter', long: '編輯選題' },
  ai_heat: { s: 'AI 熱度', tile: 'lav', long: 'AI 全網熱度早報' },
  ai_news: { s: 'AI 新聞', tile: 'sky', long: 'AI 新聞報告' },
  ai_brief: { s: 'AI 簡報', tile: 'mint', long: 'AI 選題簡報' },
};
const TABS = {
  overview: { t: '總覽', dated: true },
  topics: { t: '每日選題', dated: true },
  programs: { t: '頻道節目', dated: true },
  nextday: { t: '次日追蹤', dated: true },
  performance: { t: '選題成效', dated: true },
  packaging: { t: '換標題縮圖', dated: true },
  reports: { t: '分析報告', dated: false },
};
const DEF = { tab: 'overview', d: '', ch: '', src: '', st: '', q: '', range: '14', sort: 'ch', nd: 'next', o: '', cd: '', more: '' };
let DATA, T = {}, E = {}, C = {}, DAY = {}, S = { ...DEF }, prevKey = '', charts = [];

/* ---------- 狀態（放在網址 # 後面，方便分享連結） ---------- */
function readHash() {
  const p = new URLSearchParams(location.hash.replace(/^#/, ''));
  const s = { ...DEF };
  for (const k of Object.keys(DEF)) if (p.has(k)) s[k] = p.get(k);
  if (!TABS[s.tab]) s.tab = 'overview';
  return s;
}
function hashOf(s) {
  const p = new URLSearchParams();
  for (const k of Object.keys(DEF)) if (s[k] && s[k] !== DEF[k]) p.set(k, s[k]);
  return '#' + (p.toString() || 'tab=overview');
}
function go(patch, replace) {
  const s = { ...S, ...patch };
  if (patch.tab && patch.tab !== S.tab) { s.q = ''; s.o = ''; }
  const h = hashOf(s);
  if (h === location.hash) return;
  if (replace) { history.replaceState(null, '', h); onHash(); } else location.hash = h;
}
const parseGo = str => Object.fromEntries(new URLSearchParams(str));

/* ---------- 小零件 ---------- */
const vkey = e => VKEY[e.verdict] || 'na';
const rkey = r => (r == null ? 'na' : r >= 0.9 ? 'ok' : r >= 0.7 ? 'watch' : 'low');
const stPill = k => `<span class="st ${k}">${ICON[k]}${VLAB[k]}</span>`;
const ratio = r => `<span class="ratio ${rkey(r)}" title="判定時的觀看數 ÷ 這個頻道自己的基準">${r == null ? '—' : r.toFixed(2)}</span>`;
const chName = k => (C[k] ? C[k].name : k);
const ava = k => `<span class="ava" title="${esc(chName(k))}">${esc(chName(k).slice(0, 1))}</span>`;
function avas(keys, max = 4) {
  const u = [...new Set(keys)];
  const more = u.length > max ? `<span class="ava more">+${u.length - max + 1}</span>` : '';
  return `<span class="avas">${u.slice(0, more ? max - 1 : max).map(ava).join('')}${more}</span>`;
}
const img = (id, alt = '') => `<img loading="lazy" decoding="async" src="${thumb(id)}" alt="${esc(alt)}" data-fade>`;
const inCh = e => !S.ch || e.ch === S.ch;
const epsOn = d => DATA.episodes.filter(e => e.date === d && inCh(e)).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
const topicsOn = d => DATA.topics.filter(t => t.date === d);
const epOf = (d, ch) => DATA.episodes.find(x => x.date === d && x.ch === ch);
/* 報告用文字寫的節目（例如「方偉、茶館」）對回那天的主節目；寫明不是主節目的不對 */
function epsIn(d, text) {
  const out = [];
  for (let part of String(text || '').split(/[、，,／/]/)) {
    if (/非主節目|精華/.test(part)) continue;
    part = part.replace(/（.*?）|\(.*?\)/g, '').replace(/直播|錄播|首播|主節目/g, '').replace(/[\w-]{11}/g, '').trim();
    if (part.length < 2) continue;
    const m = DATA.channels.filter(c => c.name.includes(part) || part.includes(c.name));
    const e = m.length === 1 && epOf(d, m[0].key);
    if (e && !out.includes(e)) out.push(e);
  }
  return out;
}
const uses = t => t.eps.map(i => E[i]).filter(e => e && inCh(e));
const maybes = t => (t.maybe || []).map(i => E[i]).filter(e => e && inCh(e));
const mean = a => { a = a.filter(x => x != null); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null; };
const scoreNum = s => { const m = /([\d.]+)\s*[\/／]\s*([\d.]+)/.exec(s || ''); if (m) return (+m[1] / +m[2]) * 10; const n = /([\d.]+)/.exec(s || ''); return n ? +n[1] : null; };
function vbar(v) {
  const tot = v.ok + v.watch + v.low + v.na;
  if (!tot) return '';
  return `<span class="vbar" title="正常 ${v.ok}・待觀察 ${v.watch}・偏低 ${v.low}${v.na ? '・未判定 ' + v.na : ''}">${['ok', 'watch', 'low', 'na'].map(k => (v[k] ? `<i class="${k}" style="flex:${v[k]}"></i>` : '')).join('')}</span>`;
}
const countV = es => es.reduce((v, e) => (v[vkey(e)]++, v), { ok: 0, watch: 0, low: 0, na: 0 });
function seg(key, cur, opts) {
  return `<div class="seg" role="tablist"><i class="ind"></i>${opts.map(([v, l, n]) => `<button type="button" role="tab" aria-selected="${cur === v}" class="${cur === v ? 'on' : ''}" data-go="${key}=${esc(v)}" data-soft>${esc(l)}${n != null ? `<span class="n">${n}</span>` : ''}</button>`).join('')}</div>`;
}
function diffHtml(a, b) {
  const A = [...(a || '')], B = [...(b || '')];
  let p = 0; while (p < A.length && p < B.length && A[p] === B[p]) p++;
  let s = 0; while (s < A.length - p && s < B.length - p && A[A.length - 1 - s] === B[B.length - 1 - s]) s++;
  const cut = (X, tag) => esc(X.slice(0, p).join('')) + (X.length - s - p > 0 ? `<${tag}>${esc(X.slice(p, X.length - s).join(''))}</${tag}>` : '') + esc(X.slice(X.length - s).join(''));
  return `<div class="diff"><div class="b">${cut(A, 'del')}</div><div class="a">${cut(B, 'ins')}</div></div>`;
}
const srcChip = t => `<span class="chip ${SRC[t.src]?.tile || ''}">${esc(SRC[t.src]?.s || t.src)}</span>`;
function topicChip(m) {
  const t = T[m.id]; if (!t) return '';
  return `<button type="button" class="chip ${m.sure ? 'sky' : 'dash'}" data-topic="${esc(t.id)}" title="${m.sure ? '' : '可能相關（不確定）：'}${esc(t.title)}"><span class="tx">${m.sure ? '' : '可能・'}${esc(t.title)}</span></button>`;
}

/* ---------- 卡片 ---------- */
function topicCard(t, i) {
  const u = uses(t), mb = maybes(t), ex = t.tier === 'excluded';
  const r = mean(u.map(e => e.ratio));
  const foot = u.length
    ? `${avas(u.map(e => e.ch))}<span><b>${new Set(u.map(e => e.ch)).size} 個頻道</b>採用</span><span class="sp"></span>${r != null ? `<span>平均比值</span>${ratio(r)}` : ''}`
    : mb.length ? `<span>可能相關 ${mb.length} 集（不確定）</span>` : `<span>${ex ? '編輯建議排除' : '還沒有節目採用'}</span>`;
  return `<button type="button" class="tcard ${u.length ? 'used' : ''} ${ex ? 'ex' : ''}" data-topic="${esc(t.id)}" style="--i:${Math.min(i, 14)}">
    <span class="meta">${srcChip(t)}<span class="chip line">${esc(t.cat)}</span>${t.score ? `<span class="chip line num">${esc(t.score)}</span>` : ''}${t.tier === 'pool' ? '<span class="chip dash">備選</span>' : ''}${ex ? '<span class="chip dash">建議排除</span>' : ''}</span>
    <h3>${esc(t.title)}</h3>${t.summary ? `<p>${esc(t.summary)}</p>` : ''}
    <span class="foot">${foot}</span></button>`;
}
function epCard(e, i) {
  const k = vkey(e), sure = e.topics.filter(m => m.sure), may = e.topics.filter(m => !m.sure);
  const next = e.reads.next, last = next || e.reads.h6 || e.reads.h2;
  return `<article class="ep" role="button" tabindex="0" data-ep="${esc(e.id)}" style="--i:${Math.min(i, 12)}" aria-label="${esc(chName(e.ch))}：${esc(e.title)}">
    ${ytThumb(e.id, e.title, `<span class="tl"><span class="tag w">${esc(e.form || '')}・${hm(e.start)}</span></span>${e.changes ? `<span class="tr"><span class="tag">改動 ${e.changes} 次</span></span>` : ''}<span class="bl">${stPill(k)}</span>`)}
    <div class="body">
      <div class="who">${ava(e.ch)}<b>${esc(chName(e.ch))}</b><span>${esc(e.series || '')}</span></div>
      <h3>${esc(e.title)}</h3>
      ${e.title_changed ? `<div class="was">最初標題：${esc(e.title_first)}</div>` : ''}
      ${segBar(e)}
      <div class="tp">${sure.slice(0, 3).map(topicChip).join('') || (may.length ? may.slice(0, 2).map(topicChip).join('') : '<span class="chip dash">沒對到選題</span>')}</div>
      <div class="kv">
        <div><small>比值</small><b>${ratio(e.ratio)}</b></div>
        <div><small>判定時觀看</small><b>${fmtN(e.views)}</b></div>
        <div><small>${next ? '次日早上' : last ? '最近讀數' : '最新觀看'}</small><b>${last ? esc(last.views || '—') : fmtN(e.latest_views)}</b></div>
      </div>
    </div></article>`;
}
function miniEp(e) {
  return `<div class="mini-ep" data-ep="${esc(e.id)}">${ytThumb(e.id, e.title, '', false)}
    <span class="mm"><button type="button" class="mb">${esc(e.title)}</button><small><span>${esc(chName(e.ch))}・${md(e.date)} ${hm(e.start)}・${esc(e.form || '')}</span>${ytLink(e.id)}</small></span>
    <span class="rt">${stPill(vkey(e))}<span class="small muted">比值 ${ratio(e.ratio)}</span></span></div>`;
}
const empty = (b, p, btn = '') => `<div class="empty"><b>${b}</b>${p}${btn}</div>`;
function nearest(d, pred) {
  const ds = DATA.days.map(x => x.date), i = ds.indexOf(d);
  for (let k = 1; k < ds.length; k++) for (const j of [i - k, i + k]) if (ds[j] && pred(DAY[ds[j]])) return ds[j];
  return null;
}
const jump = (d, label) => (d ? `<div><button type="button" class="btn ghost" data-go="d=${d}">${label} ${md(d)}（${wk(d)}）${ICON.arrow}</button></div>` : '');

/* ---------- 分頁：總覽 ---------- */
function vOverview() {
  const d = S.d, day = DAY[d], es = epsOn(d);
  const ts = topicsOn(d).filter(t => t.tier !== 'excluded');
  const used = ts.filter(t => uses(t).length);
  const v = countV(es), chg = es.reduce((n, e) => n + e.changes, 0);
  const nEd = ts.filter(t => t.src === 'editor').length;
  const rows = [...ts].sort((a, b) => new Set(uses(b).map(e => e.ch)).size - new Set(uses(a).map(e => e.ch)).size || (a.tier === 'main' ? -1 : 1));
  const top = used.length ? rows[0] : null;
  const topU = top ? uses(top) : [];
  const hero = ts.length
    ? `<div class="val"><span data-count="${used.length}">${used.length}</span><small>／ ${ts.length} 個選題被採用</small></div><p class="note">採用＝當天或隔天有節目做了這個題${S.ch ? `（只看${esc(chName(S.ch))}）` : ''}</p>`
    : `<div class="val" style="font-size:30px;margin-top:14px">這天沒有選題文件</div><p class="note">網盤裡找不到 ${md(d)} 的選題；節目只能對前一天的選題</p>`;
  return `<div class="grid g-hero stagger">
    <section class="card sky stat hero" style="--i:0"><div class="lab">選題採用・${md(d)}（${wk(d)}）</div>${hero}<div class="chart viz" id="c-spark" aria-label="每天被採用的選題數"></div></section>
    <button type="button" class="card lav stat tap" style="--i:1;text-align:left" data-go="tab=topics"><div class="lab">這天的選題</div><div class="val"><span data-count="${ts.length}">${ts.length}</span><small>個</small></div><p class="note">編輯 ${nEd}・AI ${ts.length - nEd}${day.excluded ? `・另有建議排除 ${day.excluded}` : ''}</p><div class="foot"><span class="ico">${ICON.layers}</span><span class="delta">${day.docs.length} 份文件</span></div></button>
    <button type="button" class="card mint stat tap" style="--i:2;text-align:left" data-go="tab=programs"><div class="lab">這天的節目</div><div class="val"><span data-count="${es.length}">${es.length}</span><small>集</small></div><p class="note">正常 ${v.ok}・待觀察 ${v.watch}・偏低 ${v.low}${v.na ? `・未判定 ${v.na}` : ''}</p><div class="foot"><span class="ico">${ICON.play}</span><span class="delta">${es.filter(e => e.used).length} 集對到選題</span></div></button>
    <button type="button" class="card butter stat tap" style="--i:3;text-align:left" data-go="tab=packaging"><div class="lab">換標題縮圖</div><div class="val"><span data-count="${chg}">${chg}</span><small>次</small></div><p class="note">${es.filter(e => e.changes).length} 集節目有改過標題、縮圖或做 A/B</p><div class="foot"><span class="ico">${ICON.image}</span><span class="delta">${es.filter(e => e.title_changed).length} 集換了標題</span></div></button>
  </div>
  <div class="grid g-2 mt stagger">
    <section class="card" style="--i:4"><div class="h"><h2>這天的選題，誰用了</h2><span class="hint">依採用的頻道數排序</span><span class="sp"></span>${ts.length ? `<button type="button" class="chip line" data-go="tab=topics">看全部 ${ts.length} 個 ${ICON.arrow.replace('<svg', '<svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"')}</button>` : ''}</div>
      ${ts.length ? `<div class="rows"><div class="row head r-topic"><span></span><span>選題</span><span class="hide">採用頻道</span><span class="c hide">流量</span><span class="c">平均比值</span></div>
      ${rows.slice(0, 7).map(t => { const u = uses(t); return `<button type="button" class="row r-topic" data-topic="${esc(t.id)}"><span class="tile ${SRC[t.src]?.tile || 'soft'}">${esc((SRC[t.src]?.s || '').replace('AI ', ''))}</span><span style="min-width:0"><span class="t" style="display:block">${esc(t.title)}</span><span class="s" style="display:block">${esc(t.cat)}・${esc(SRC[t.src]?.long || '')}${t.score ? '・' + esc(t.score) : ''}</span></span><span class="hide">${u.length ? avas(u.map(e => e.ch)) : '<span class="small faint">未採用</span>'}</span><span class="c hide">${u.length ? vbar(countV(u)) : ''}</span><span class="v">${u.length ? ratio(mean(u.map(e => e.ratio))) : '<span class="faint">—</span>'}</span></button>`; }).join('')}</div>`
      : empty('這天沒有選題', '可以用上面的日期列換一天。', jump(nearest(d, x => x.topics > 0), '最近有選題的一天'))}
    </section>
    <section class="card dark spot" style="--i:5">${top
      ? `<div class="k">這天最多頻道做的題</div><h3><em>${new Set(topU.map(e => e.ch)).size}</em> 個頻道都做了<br>${esc(top.title)}</h3><p>${esc(topU.map(e => chName(e.ch)).filter((x, i, a) => a.indexOf(x) === i).join('、'))}${mean(topU.map(e => e.ratio)) != null ? `・平均比值 ${mean(topU.map(e => e.ratio)).toFixed(2)}` : ''}</p><div class="spot-list">${topU.slice(0, 5).map(e => `<div class="spot-row" data-ep="${esc(e.id)}">${ava(e.ch)}<button type="button">${esc(chName(e.ch))}</button><small>${e.cov != null ? `這集 ${e.cov}% 來自選題` : esc(e.form || '')}</small>${ratio(e.ratio)}${ytLink(e.id)}</div>`).join('')}</div><button type="button" class="btn sky" data-topic="${esc(top.id)}">看這個選題</button>`
      : `<div class="k">這天最多頻道做的題</div><h3>${ts.length ? '還沒有節目對到這天的選題' : '這天沒有選題可以比對'}</h3><p>${es.length ? `這天有 ${es.length} 集節目，可以到「頻道節目」看每一集的標題和流量。` : '這天也還沒有節目資料。'}</p><button type="button" class="btn sky" data-go="tab=programs">看頻道節目</button>`}
    </section>
  </div>
  ${repGlance(d)}
  <h2 class="sec">各頻道這天的節目 <small>${es.length} 集・點縮圖到 YouTube 看節目・點卡片看流量、標題和縮圖的變化</small></h2>
  ${es.length ? `<div class="eps stagger">${es.map(epCard).join('')}</div>` : empty('這天還沒有節目資料', '監測資料只收各頻道的主節目。', jump(nearest(d, x => x.eps > 0), '最近有節目的一天'))}
  <div class="grid g-2e mt2">
    <section class="card"><div class="h"><h2>每天的選題：採用了多少</h2><span class="hint">單位：個選題・點柱子跳到那一天</span></div><div class="legend"><span><i style="background:var(--blue)"></i>已採用</span><span><i style="background:var(--rest)"></i>未採用</span></div><div class="viz" id="c-topics"></div>${tableView(['日期', '選題', '已採用', '採用率'], DATA.days.map(x => [md(x.date), x.topics, x.used, x.topics ? pct(x.used, x.topics) + '%' : '—']))}</section>
    <section class="card"><div class="h"><h2>每天的節目：流量判定</h2><span class="hint">單位：集・每個頻道只和自己的基準比</span></div><div class="legend"><span><i style="background:var(--good)"></i>流量正常</span><span><i style="background:var(--warn)"></i>待觀察</span><span><i style="background:var(--bad)"></i>流量偏低</span><span><i style="background:var(--rest)"></i>未判定</span></div><div class="viz" id="c-verdict"></div>${tableView(['日期', '正常', '待觀察', '偏低', '未判定'], DATA.days.map(x => [md(x.date), x.v.ok, x.v.watch, x.v.low, x.v.na]))}</section>
  </div>`;
}
const tableView = (head, rows) => `<details class="tv"><summary>看數字表</summary><div class="tbl-wrap"><table><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;

/* ---------- 分頁：每日選題 ---------- */
function topicList() {
  const q = S.q.trim().toLowerCase();
  let ts = topicsOn(S.d);
  if (S.src) ts = ts.filter(t => t.src === S.src);
  if (S.st === 'used') ts = ts.filter(t => uses(t).length);
  if (S.st === 'unused') ts = ts.filter(t => !uses(t).length && t.tier !== 'excluded');
  if (q) ts = ts.filter(t => [t.title, t.summary, t.cat, t.angle, ...(t.kw || [])].join(' ').toLowerCase().includes(q));
  const rank = t => (t.tier === 'excluded' ? 3 : uses(t).length ? 0 : t.tier === 'main' ? 1 : 2);
  ts.sort((a, b) => rank(a) - rank(b) || uses(b).length - uses(a).length);
  if (!ts.length) return empty('沒有符合的選題', '換個篩選條件或關鍵字試試。');
  return `<div class="topics stagger">${ts.map(topicCard).join('')}</div>`;
}
function vTopics() {
  const d = S.d, all = topicsOn(d), day = DAY[d];
  if (!all.length) return empty(`${md(d)}（${wk(d)}）網盤裡沒有選題文件`, '編輯部這天沒有上傳選題（週末通常沒有）。這天的節目會拿前一天的選題來比對。', jump(nearest(d, x => x.topics > 0), '看最近有選題的一天'));
  const cnt = k => all.filter(t => t.src === k).length;
  const main = all.filter(t => t.tier !== 'excluded');
  return `<div class="docs stagger">${day.docs.map((x, i) => { return `<div class="doc" style="--i:${i}"${x.note ? ` title="${esc(x.note)}"` : ''}><span class="tile ${SRC[x.kind]?.tile || 'soft'}">${esc((SRC[x.kind]?.s || '').replace('AI ', ''))}</span><span><b>${esc(x.title || x.label)}</b><small>${esc(x.label)}・${x.n} 個選題${x.note ? '・內容不完整' : ''}</small></span></div>`; }).join('')}</div>
  <div class="filters">${seg('src', S.src, [['', '全部來源', all.length], ...Object.keys(SRC).filter(cnt).map(k => [k, SRC[k].long, cnt(k)])])}
    ${seg('st', S.st, [['', '全部'], ['used', '已採用', main.filter(t => uses(t).length).length], ['unused', '未採用', main.filter(t => !uses(t).length).length]])}
    <label class="search">${ICON.search}<input id="q" type="search" placeholder="搜尋選題、人名、關鍵詞" value="${esc(S.q)}" aria-label="搜尋選題" autocomplete="off"></label></div>
  <div id="tlist">${topicList()}</div>`;
}

/* ---------- 分頁：頻道節目 ---------- */
function vPrograms() {
  const es = epsOn(S.d);
  if (!es.length) return empty(`${md(S.d)}（${wk(S.d)}）還沒有節目資料`, '監測資料只收各頻道的主節目；當天的節目要等開播後才會出現。', jump(nearest(S.d, x => x.eps > 0), '看最近有節目的一天')) + (REPD.brief[S.d] ? briefCard(S.d) : '');
  const cv = es.filter(e => e.cov != null), cm = mean(cv.map(e => e.cov));
  const have = new Set(es.map(e => e.ch));
  const none = DATA.channels.filter(c => !have.has(c.key) && (!S.ch || c.key === S.ch)).map(c => c.name);
  const v = countV(es);
  return `<div class="grid g-4 stagger">
    <div class="card soft stat" style="--i:0"><div class="lab">節目</div><div class="val">${es.length}<small>集</small></div><p class="note">${have.size} 個頻道有主節目</p></div>
    <div class="card mint stat" style="--i:1"><div class="lab">對到選題</div><div class="val">${es.filter(e => e.used).length}<small>集</small></div><p class="note">${cm == null ? '節目內容對得上當天或前一天的選題' : `${cv.length} 集有字幕核對・平均 ${Math.round(cm)}% 的內容來自選題`}</p></div>
    <div class="card sky stat" style="--i:2"><div class="lab">流量正常</div><div class="val">${v.ok}<small>集</small></div><p class="note">待觀察 ${v.watch}・偏低 ${v.low}${v.na ? '・未判定 ' + v.na : ''}</p></div>
    <div class="card butter stat" style="--i:3"><div class="lab">換過標題</div><div class="val">${es.filter(e => e.title_changed).length}<small>集</small></div><p class="note">標題、縮圖、A/B 共改動 ${es.reduce((n, e) => n + e.changes, 0)} 次</p></div></div>
  <div class="eps stagger mt2">${es.map(epCard).join('')}</div>
  ${cv.length ? `<div class="legend mt"><span><i style="background:var(--blue)"></i>對到選題</span><span><i style="background:var(--rest)"></i>頻道自己的題材</span><span><i class="adsw"></i>廣告</span><span class="muted">卡片上的長條＝這集各段題材佔的比重</span></div>` : ''}
  ${none.length ? `<p class="note mt">這天沒有主節目資料的頻道：${esc(none.join('、'))}</p>` : ''}
  ${briefCard(S.d)}`;
}

/* ---------- 分頁：次日追蹤 ---------- */
const kNum = s => { const m = /^([\d.,]+)\s*([KkMm萬]?)/.exec(String(s ?? '')); if (!m) return null; const n = parseFloat(m[1].replace(/,/g, '')); return isNaN(n) ? null : n * ({ K: 1e3, k: 1e3, M: 1e6, m: 1e6, '萬': 1e4 }[m[2]] || 1); };
function vNextday() {
  const d = S.d, es = epsOn(d);
  const cols = [['views', '判定時觀看', e => e.views], ['h2', '2 小時', e => kNum(e.reads.h2?.views)], ['h6', '6 小時', e => kNum(e.reads.h6?.views)], ['next', '次日早上', e => kNum(e.reads.next?.views)], ['pub', '目前公開觀看', e => e.pub?.v], ['grow', '次日 ÷ 判定時', e => (kNum(e.reads.next?.views) && e.views ? kNum(e.reads.next.views) / e.views : null)]];
  const col = cols.find(c => c[0] === S.nd) || cols[3], grow = cols[cols.length - 1][2];
  const rows = [...es].sort((a, b) => (col[2](b) ?? -1) - (col[2](a) ?? -1));
  const withNext = es.filter(e => e.reads.next);
  const rd = (e, k) => { const r = e.reads[k]; return r ? `<b>${esc(r.views || '—')}</b><small>曝光 ${esc(r.imp || '—')}</small><small>點擊率 ${esc(r.ctr || '—')}</small>` : '<span class="faint">—</span>'; };
  const body = es.length ? `<div class="tbl-wrap"><table class="nd"><thead><tr><th>${md(d)} 的節目</th>${cols.map(c => `<th class="sortable ${c[0] === col[0] ? 'sorted' : ''}" data-go="nd=${c[0]}" data-soft tabindex="0" role="button">${c[1]}${c[0] === col[0] ? ' ↓' : ''}</th>`).join('')}<th>判定</th></tr></thead><tbody>
    ${rows.map(e => { const g = grow(e); return `<tr class="tap" data-ep="${esc(e.id)}" tabindex="0"><td><span class="cell"><a class="tl" ${ytAttr(e.id)} title="到 YouTube 看這集節目" aria-label="到 YouTube 看這集節目">${img(e.id)}</a><span class="tt"><b>${esc(e.title)}</b><small>${esc(chName(e.ch))}・${esc(e.form || '')} ${hm(e.start)}　${ytLink(e.id)}</small></span></span></td>
      <td><b>${fmtN(e.views)}</b><small>比值 ${e.ratio == null ? '—' : e.ratio.toFixed(2)}</small></td><td>${rd(e, 'h2')}</td><td>${rd(e, 'h6')}</td><td>${rd(e, 'next')}</td>
      <td>${e.pub ? `<b>${fmtN(e.pub.v)}</b><small>${mdhm(e.pub.t)} 讀</small>` : '<span class="faint">—</span>'}</td>
      <td>${g ? `<b>${g.toFixed(1)} 倍</b>` : '<span class="faint">—</span>'}</td><td>${stPill(vkey(e))}</td></tr>`; }).join('')}</tbody></table></div>`
    : empty(`${md(d)}（${wk(d)}）沒有節目資料`, '', jump(nearest(d, x => x.eps > 0), '看最近有節目的一天'));
  const best = [...withNext].sort((a, b) => (grow(b) || 0) - (grow(a) || 0))[0];
  return `<div class="grid g-3 stagger">
    <div class="card sky stat" style="--i:0"><div class="lab">${md(d)} 的節目</div><div class="val">${withNext.length}<small>／ ${es.length} 集有次日讀數</small></div><p class="note">次日早上約 9 點讀一次 YouTube 後台</p></div>
    <div class="card mint stat" style="--i:1"><div class="lab">次日早上觀看合計</div><div class="val">${fmtN(withNext.reduce((n, e) => n + (kNum(e.reads.next.views) || 0), 0))}</div><p class="note">判定時合計 ${fmtN(withNext.reduce((n, e) => n + (e.views || 0), 0))}</p></div>
    <div class="card lav stat ${best ? 'tap' : ''}" style="--i:2" ${best ? `data-ep="${esc(best.id)}" role="button" tabindex="0"` : ''}><div class="lab">隔夜成長最多</div><div class="val">${best ? grow(best).toFixed(1) + '<small>倍</small>' : '—'}</div><p class="note">${best ? esc(chName(best.ch)) + '・判定時 ' + fmtN(best.views) + ' → 次日 ' + esc(best.reads.next.views) + '　' + ytLink(best.id) : '還沒有次日讀數'}</p></div></div>
  <section class="card mt"><div class="h"><h2>從開播到第二天</h2><span class="hint">點欄位名稱排序・點一列看這集的完整紀錄・點縮圖或「YouTube」看原節目</span></div>${body}
    <p class="note mt">判定時＝直播與首播下播後 1 小時、錄播發佈後 2 小時。2 小時、6 小時、次日早上是 YouTube 後台的讀數；「目前公開觀看」是 YouTube 公開頁面上的數字（一萬以上是約數）。</p></section>
  ${nextdayCard(d)}`;
}

/* ---------- 分頁：選題成效 ---------- */
function vPerformance() {
  const ds = DATA.days.map(x => x.date), n = S.range === 'all' ? ds.length : +S.range;
  const set = new Set(ds.slice(-n)), from = ds.slice(-n)[0], to = ds[ds.length - 1];
  const ts = DATA.topics.filter(t => set.has(t.date) && t.tier !== 'excluded');
  const es = DATA.episodes.filter(e => set.has(e.date) && inCh(e));
  const used = ts.filter(t => uses(t).length);
  const rm = mean(es.filter(e => e.used).map(e => e.ratio)), ro = mean(es.filter(e => !e.used).map(e => e.ratio));
  const board = used.map(t => { const u = uses(t); return { t, u, ch: new Set(u.map(e => e.ch)).size, r: mean(u.map(e => e.ratio)) }; })
    .sort((a, b) => (S.sort === 'ratio' ? (b.r ?? -1) - (a.r ?? -1) || b.ch - a.ch : b.ch - a.ch || (b.r ?? -1) - (a.r ?? -1)));
  const missed = ts.filter(t => !uses(t).length && !maybes(t).length && scoreNum(t.score) != null && t.tier === 'main').sort((a, b) => scoreNum(b.score) - scoreNum(a.score)).slice(0, 8);
  const cats = Object.entries(ts.reduce((m, t) => ((m[t.cat] = m[t.cat] || []).push(t), m), {})).map(([cat, l]) => { const u = l.filter(t => uses(t).length); const ids = new Set(u.flatMap(t => uses(t).map(e => e.id))); return { cat, n: l.length, u: u.length, eps: ids.size, r: mean([...ids].map(i => E[i].ratio)) }; }).sort((a, b) => b.n - a.n);
  const srcs = Object.keys(SRC).map(k => { const l = ts.filter(t => t.src === k); const u = l.filter(t => uses(t).length); const ids = new Set(u.flatMap(t => uses(t).map(e => e.id))); return { k, n: l.length, u: u.length, days: new Set(l.map(t => t.date)).size, r: mean([...ids].map(i => E[i].ratio)) }; }).filter(x => x.n);
  const chs = DATA.channels.filter(c => !S.ch || c.key === S.ch).map(c => { const l = es.filter(e => e.ch === c.key); return { c, n: l.length, m: l.filter(e => e.used).length, v: countV(l), r: mean(l.map(e => e.ratio)), rm: mean(l.filter(e => e.used).map(e => e.ratio)), ro: mean(l.filter(e => !e.used).map(e => e.ratio)) }; }).filter(x => x.n);
  const topCh = board[0];
  const cv = es.filter(e => e.cov != null), LIM = 12, all = S.more === '1';
  return `${reviewCard(S.d).replace('class="card mt"', 'class="card"').replace('class="card soft mt rep"', 'class="card soft rep"')}
  <h2 class="sec">累計統計 <small>${md(from)}–${md(to)}${S.ch ? '・只看' + esc(chName(S.ch)) : ''}・不隨上面的日期變動</small></h2>
  <div class="filters">${seg('range', S.range, [['7', '近 7 天'], ['14', '近 14 天'], ['all', '全部']])}${cv.length ? `<span class="small muted">${cv.length} 集有字幕核對，平均 ${Math.round(mean(cv.map(e => e.cov)))}% 的內容來自選題</span>` : ''}</div>
  <div class="grid g-4 stagger">
    <div class="card sky stat" style="--i:0"><div class="lab">選題採用率</div><div class="val"><span data-count="${pct(used.length, ts.length)}">${pct(used.length, ts.length)}</span><small>%</small></div><p class="note">${ts.length} 個選題裡 ${used.length} 個有節目做</p></div>
    <div class="card mint stat" style="--i:1"><div class="lab">對到選題的節目・平均比值</div><div class="val">${rm == null ? '—' : rm.toFixed(2)}</div><p class="note">${es.filter(e => e.used).length} 集・比值 1.00＝和頻道自己平常一樣</p></div>
    <div class="card butter stat" style="--i:2"><div class="lab">沒對到選題的節目・平均比值</div><div class="val">${ro == null ? '—' : ro.toFixed(2)}</div><p class="note">${es.filter(e => !e.used).length} 集・含選題文件沒有的日子</p></div>
    <div class="card lav stat ${topCh ? 'tap' : ''}" style="--i:3" ${topCh ? `data-topic="${esc(topCh.t.id)}" role="button" tabindex="0"` : ''}><div class="lab">${S.sort === 'ratio' ? '比值最高的選題' : '最多頻道做的選題'}</div><div class="val" style="font-size:19px;white-space:normal;line-height:1.4;margin-top:12px">${topCh ? esc(topCh.t.title) : '—'}</div><p class="note">${topCh ? `${md(topCh.t.date)}・${topCh.ch} 個頻道・平均比值 ${topCh.r == null ? '—' : topCh.r.toFixed(2)}` : ''}</p></div></div>
  <section class="card mt"><div class="h"><h2>被採用的選題</h2><span class="hint">${board.length} 個</span><span class="sp"></span>${seg('sort', S.sort, [['ch', '依頻道數'], ['ratio', '依平均比值']])}</div>
    ${board.length ? `<div class="tbl-wrap"><table><thead><tr><th>選題</th><th>日期</th><th>採用頻道</th><th>集數</th><th>流量判定</th><th>平均比值</th></tr></thead><tbody>${board.slice(0, all ? 200 : LIM).map(x => `<tr class="tap" data-topic="${esc(x.t.id)}" tabindex="0"><td><span class="cell"><span class="tile ${SRC[x.t.src]?.tile || 'soft'}" style="width:34px;height:34px;border-radius:10px;font-size:12px">${esc((SRC[x.t.src]?.s || '').replace('AI ', ''))}</span><span class="tt"><b>${esc(x.t.title)}</b><small>${esc(x.t.cat)}・${esc(SRC[x.t.src]?.long || '')}</small></span></span></td><td>${md(x.t.date)}</td><td>${avas(x.u.map(e => e.ch), 5)}</td><td>${x.u.length}</td><td><span style="display:inline-block;width:90px">${vbar(countV(x.u))}</span></td><td>${ratio(x.r)}</td></tr>`).join('')}</tbody></table></div>${board.length > LIM ? `<div class="more-row"><button type="button" class="btn ghost" data-go="more=${all ? '' : '1'}" data-soft>${all ? '只看前 ' + LIM + ' 個' : '看全部 ' + board.length + ' 個'}</button></div>` : ''}` : empty('這段期間沒有對到選題的節目', '')}
  </section>
  <div class="grid g-2e mt">
    <section class="card"><div class="h"><h2>哪一類題材用得多</h2><span class="hint">藍色＝被採用的比例</span></div><div class="tbl-wrap"><table><thead><tr><th>題材</th><th>選題</th><th>已採用</th><th style="width:34%">採用率</th><th>節目平均比值</th></tr></thead><tbody>${cats.map(c => `<tr><td><b>${esc(c.cat)}</b></td><td>${c.n}</td><td>${c.u}</td><td><span style="display:flex;align-items:center;gap:8px"><span class="meter" style="flex:1"><i data-w="${pct(c.u, c.n)}"></i></span><span style="width:36px">${pct(c.u, c.n)}%</span></span></td><td>${ratio(c.r)}</td></tr>`).join('')}</tbody></table></div></section>
    <section class="card"><div class="h"><h2>編輯選題和 AI 報告</h2><span class="hint">各來源提供了多少、用了多少</span></div><div class="tbl-wrap"><table><thead><tr><th>來源</th><th>有文件的天數</th><th>選題</th><th>已採用</th><th>採用率</th><th>節目平均比值</th></tr></thead><tbody>${srcs.map(s => `<tr><td><span class="cell"><span class="tile ${SRC[s.k].tile}" style="width:34px;height:34px;border-radius:10px;font-size:12px">${esc(SRC[s.k].s.replace('AI ', ''))}</span><b>${esc(SRC[s.k].long)}</b></span></td><td>${s.days}</td><td>${s.n}</td><td>${s.u}</td><td>${pct(s.u, s.n)}%</td><td>${ratio(s.r)}</td></tr>`).join('')}</tbody></table></div>
      <p class="note mt">AI 報告一份就有二、三十個題，所以採用率會比編輯選題低，兩者不能直接比。</p></section>
  </div>
  <div class="grid g-2e mt">
    <section class="card"><div class="h"><h2>各頻道</h2><span class="hint">每個頻道只和自己比</span></div><div class="tbl-wrap"><table><thead><tr><th>頻道</th><th>節目</th><th>對到選題</th><th>流量判定</th><th>對到選題時</th><th>沒對到時</th></tr></thead><tbody>${chs.map(x => `<tr class="tap" data-go="ch=${esc(x.c.key)}" tabindex="0"><td><span class="cell">${ava(x.c.key)}<b>${esc(x.c.name)}</b></span></td><td>${x.n}</td><td>${x.m}</td><td><span style="display:inline-block;width:80px">${vbar(x.v)}</span></td><td>${ratio(x.rm)}</td><td>${ratio(x.ro)}</td></tr>`).join('')}</tbody></table></div></section>
    <section class="card"><div class="h"><h2>評分高但沒人做的題</h2><span class="hint">AI 報告給了分數、目前沒有節目對上</span></div>${missed.length ? `<div class="rows">${missed.map(t => `<button type="button" class="row" style="grid-template-columns:40px minmax(0,1fr) auto" data-topic="${esc(t.id)}"><span class="tile ${SRC[t.src]?.tile || 'soft'}">${esc((SRC[t.src]?.s || '').replace('AI ', ''))}</span><span style="min-width:0"><span class="t" style="display:block">${esc(t.title)}</span><span class="s" style="display:block">${md(t.date)}・${esc(t.cat)}</span></span><span class="chip line num">${esc(t.score)}</span></button>`).join('')}</div>` : empty('沒有', '這段期間有評分的選題都有節目做了，或文件沒有給評分。')}</section>
  </div>
  <div class="foot-note"><b>怎麼讀這一頁</b>：比值＝節目判定時的觀看數 ÷ 這個頻道自己近期的基準，1.00 代表和平常一樣，0.90 以上算正常、0.70 以下算偏低。「對到選題」是拿成效回顧裡用字幕核對的題材（沒有回顧的日子用節目標題）去比對當天和前一天的選題，逐天覆核過；沒有字幕的節目只看得到標題，所以是下限。樣本只有 ${es.length} 集，數字差一點不代表有因果關係。</div>`;
}

/* ---------- 分頁：換標題縮圖 ---------- */
const KIND = { title: ['標題', 'sky'], thumb: ['縮圖', 'lav'], ab: ['A/B', 'butter'] };
function stepsHtml(e) {
  return `<div class="steps">${e.timeline.map(ev => { const k = KIND[ev.kind] || [ev.kind, '']; return `<div class="step"><time>${mdhm(ev.t, e.date)}</time><div><div class="what"><span class="chip ${k[1]}">${esc(k[0])}</span><b>${esc(ev.label || '')}</b>${ev.inferred ? '<span class="chip dash">推測</span>' : ''}${ev.ctr_b || ev.ctr_a ? `<span class="small muted">點擊率 ${esc(ev.ctr_b || '—')}<span class="arrow">→</span>${esc(ev.ctr_a || '還沒有讀數')}</span>` : ''}</div>${ev.before || ev.after ? diffHtml(ev.before, ev.after) : ''}</div></div>`; }).join('')}</div>`;
}
function vPackaging() {
  const d = S.d, es = epsOn(d).filter(e => e.changes);
  const all = epsOn(d), ev = es.flatMap(e => e.timeline);
  const n = k => ev.filter(x => x.kind === k).length;
  const head = `<div class="grid g-4 stagger">
    <div class="card butter stat" style="--i:0"><div class="lab">${md(d)} 的改動</div><div class="val">${ev.length}<small>次</small></div><p class="note">${es.length}／${all.length} 集節目有改過</p></div>
    <div class="card sky stat" style="--i:1"><div class="lab">換標題</div><div class="val">${n('title')}<small>次</small></div><p class="note">其中手動 ${ev.filter(x => x.kind === 'title' && x.manual).length} 次</p></div>
    <div class="card lav stat" style="--i:2"><div class="lab">縮圖變動</div><div class="val">${n('thumb')}<small>次</small></div><p class="note">多數是 A/B 測試輪替（推測）</p></div>
    <div class="card mint stat" style="--i:3"><div class="lab">A/B 測試變動</div><div class="val">${n('ab')}<small>次</small></div><p class="note">${all.filter(e => e.ab && e.ab !== '沒有 A/B 測試').length} 集有做 A/B</p></div></div>`;
  if (!es.length) return head + `<div class="mt">${empty(`${md(d)}（${wk(d)}）沒有改動紀錄`, all.length ? '這天的節目沒有換過標題或縮圖。換標題縮圖的紀錄從 12/5 開始有。' : '這天沒有節目資料。', jump(nearest(d, x => x.changes > 0), '看最近有改動的一天'))}</div>`;
  return head + `<div class="feed stagger mt2">${es.sort((a, b) => b.changes - a.changes).map((e, i) => `<div class="chg" style="--i:${Math.min(i, 10)}">${ytThumb(e.id, e.title, `<span class="bl">${stPill(vkey(e))}</span>`, false)}
    <div><div class="hd">${ava(e.ch)}<b>${esc(chName(e.ch))}</b><span>${esc(e.form || '')} ${hm(e.start)} 開播</span><span>比值 ${ratio(e.ratio)}</span>${e.ab && e.ab !== '沒有 A/B 測試' ? `<span class="chip butter">A/B ${esc(e.ab)}</span>` : ''}<span class="sp" style="flex:1"></span><a class="chip line" ${ytAttr(e.id)} title="到 YouTube 看這集節目">YouTube${ICON.ext}</a><button type="button" class="chip line" data-ep="${esc(e.id)}">完整紀錄</button></div>${stepsHtml(e)}${thumbsHtml(e)}</div></div>`).join('')}</div>
  <div class="foot-note"><b>這些紀錄怎麼來的</b>：監測系統每 30 分鐘左右看一次各節目的標題、縮圖和 YouTube 後台，發現不一樣就記一筆。「推測」表示系統只看到縮圖變了，判斷可能是 A/B 測試在輪替。點擊率是改動前、後最近一次後台讀數，受播出時間影響很大，不能直接當成改動的效果。縮圖的圖片從 12/15 開始每天存檔，之後換圖才看得到換前換後的圖。</div>`;
}
function thumbsHtml(e) {
  if (!e.thumbs || e.thumbs.length < 2) return '';
  return `<h4 class="small muted" style="margin:12px 0 6px">縮圖存檔</h4><div class="thumbs-h">${e.thumbs.map((x, i) => `<figure><img loading="lazy" src="${esc(x.f)}" alt="第 ${i + 1} 版縮圖"><figcaption>第 ${i + 1} 版・${mdhm(x.t)} 起</figcaption></figure>`).join('')}</div>`;
}

/* ---------- 報告（網盤裡的四種報告） ---------- */
const REPD = { review: {}, nextday: {}, brief: {}, competitor: {} };
const REPN = { review: '選題成效回顧', nextday: '節目隔天追蹤報告', brief: '當日流量報告', competitor: '競品內容與選題拆解' };
const TONE = { good: 'ok', bad: 'low', watch: 'watch', info: 'na' };
const pts = (list, max = 5) => (list?.length ? `<ul class="pts">${list.slice(0, max).map(p => `<li class="${TONE[p.tone] ? p.tone : 'info'}"><i>${ICON[TONE[p.tone] || 'na']}</i><span>${esc(p.text)}</span></li>`).join('')}</ul>` : '');
const tonePill = p => { const v = String(p.verdict || '—'); return `<span class="st ${TONE[p.tone] || 'na'}" title="${esc(v)}">${ICON[TONE[p.tone] || 'na']}${esc(v.length > 9 ? v.slice(0, 8) + '…' : v)}</span>`; };
const extras = p => (p.extra?.length ? `<small>${p.extra.slice(0, 4).map(x => esc(x.k) + ' ' + esc(x.v)).join('・')}</small>` : '');
const names = keys => (keys || []).map(chName).join('、');
function repHead(kind, r, sub = '') {
  return `<div class="rep-h"><h2>${REPN[kind]}</h2><span class="chip dark">${md(r.date)}（${wk(r.date)}）</span>${r.data_time ? `<span class="small muted">資料時間 ${esc(r.data_time)}</span>` : ''}${sub}</div>`;
}
function repNear(kind, d) {
  const ds = Object.keys(REPD[kind]).filter(x => DAY[x]);
  return ds.length ? ds.reduce((b, x) => (Math.abs(dt(x) - dt(d)) < Math.abs(dt(b) - dt(d)) ? x : b)) : null;
}
function repNone(kind, d) {
  const n = repNear(kind, d);
  return `<section class="card soft mt rep"><div class="h" style="margin:0"><h2>${REPN[kind]}</h2><span class="chip dash">${md(d)} 沒有</span></div><p>網盤裡沒有 ${md(d)} 這一天的報告。</p>${n ? jump(n, '看最近的一份') : ''}</section>`;
}
function advice(list, title = '標題／縮圖建議', d = '') {
  const l = (list || []).filter(a => typeof a === 'string' || !a.ch || inCh(a));
  if (!l.length) return '';
  if (typeof l[0] === 'string') return `<h4 class="sub-h">${title}</h4><ol class="olist">${l.map(a => `<li>${esc(a)}</li>`).join('')}</ol>`;
  return `<h4 class="sub-h">${title}</h4><div class="adv">${l.map(a => `<div class="box"><b>${a.ch ? esc(chName(a.ch)) : ''}${a.head ? `<span>${a.ch ? '・' : ''}${esc(a.head)}</span>` : ''}${a.ch && d && epOf(d, a.ch) ? ' ' + ytLink(epOf(d, a.ch).id) : ''}</b><ul>${(a.items || []).map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('')}</div>`;
}
const gaps = l => (l?.length ? `<details class="tv"><summary>資料缺口（${l.length}）</summary><ul class="olist dot">${l.map(g => `<li>${esc(g)}</li>`).join('')}</ul></details>` : '');
const chCell = (k, e) => `<span class="cell">${ava(k)}<span class="cn"><b>${esc(chName(k))}</b>${e ? ytLink(e.id) : ''}</span></span>`;

function briefCard(d) {
  const r = REPD.brief[d]; if (!r) return repNone('brief', d);
  const rows = (r.programs || []).filter(inCh);
  return `<section class="card mt2">${repHead('brief', r)}${pts(r.points)}
    ${rows.length ? `<h4 class="sub-h">各頻道</h4><div class="tbl-wrap"><table class="rt"><thead><tr><th>頻道</th><th>官方比值</th><th>判定</th><th>點閱率</th><th class="wrap">下播後複查</th><th class="wrap">報告怎麼說</th></tr></thead><tbody>${rows.map(p => `<tr><td>${chCell(p.ch, epOf(d, p.ch))}</td><td>${ratio(p.ratio)}</td><td>${tonePill(p)}</td><td>${esc(p.ctr || '—')}</td><td class="wrap">${esc(p.recheck || '—')}</td><td class="wrap">${esc([p.note, p.diagnosis].filter(Boolean).join(' ')) || '—'}${extras(p)}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${advice(r.advice, undefined, d)}${gaps(r.gaps)}</section>`;
}
function nextdayCard(d) {
  const r = REPD.nextday[d]; if (!r) return repNone('nextday', d);
  const rows = (r.programs || []).filter(inCh), rr = (r.rereads || []).filter(inCh);
  return `<section class="card mt">${repHead('nextday', r)}${pts(r.points)}
    ${rows.length ? `<h4 class="sub-h">各主節目一覽</h4><div class="tbl-wrap"><table class="rt"><thead><tr><th>頻道</th><th>官方比值</th><th>判定</th><th>同齡 24 小時</th><th>目前片齡另算</th><th>點閱率</th><th class="wrap">一句話</th></tr></thead><tbody>${rows.map(p => `<tr><td>${chCell(p.ch, epOf(d, p.ch))}</td><td>${ratio(p.ratio)}</td><td>${tonePill(p)}</td><td>${esc(p.same_age_24h || '—')}</td><td>${esc(p.age_now || '—')}</td><td>${esc(p.ctr || '—')}</td><td class="wrap">${esc(p.note || '—')}${p.manager_note ? `<small>頻道經理備註：${esc(p.manager_note)}</small>` : ''}${extras(p)}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${r.actions?.length ? `<h4 class="sub-h">措施與影響</h4><div class="tbl-wrap"><table class="rt"><thead><tr><th class="wrap">影片</th><th class="wrap">改了什麼</th><th class="wrap">結果</th></tr></thead><tbody>${r.actions.map(a => { const l = epsIn(d, a.what); return `<tr><td class="wrap"><b>${esc(a.what)}</b>${l.length ? `<small class="yls">${l.map(e => ytLink(e.id, l.length > 1 ? chName(e.ch) : 'YouTube')).join('')}</small>` : ''}</td><td class="wrap">${esc(a.change)}</td><td class="wrap">${esc(a.result)}</td></tr>`; }).join('')}</tbody></table></div>` : ''}
    ${rr.length ? `<h4 class="sub-h">後台重讀（只供參考）</h4><div class="tbl-wrap"><table class="rt"><thead><tr><th>頻道</th><th>觀看</th><th>點閱率</th></tr></thead><tbody>${rr.map(x => `<tr><td>${chCell(x.ch, epOf(d, x.ch))}</td><td>${esc(x.views || '—')}</td><td>${esc(x.ctr || '—')}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${advice(r.advice, undefined, d)}
    ${r.notes?.length ? `<h4 class="sub-h">其他說明</h4><ul class="olist dot">${r.notes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${gaps(r.gaps)}</section>`;
}
function reviewCard(d) {
  const r = REPD.review[d]; if (!r) return repNone('review', d);
  const rows = (r.programs || []).filter(inCh);
  const prow = p => { const e = epOf(d, p.ch), sg = p.segments || [];
    return `<tr ${e ? `class="tap" data-ep="${esc(e.id)}" tabindex="0"` : ''}><td>${chCell(p.ch, e)}</td><td class="wrap wide"><b>${esc(p.title || (e ? e.title : ''))}</b><small>${esc(p.form || '')}${p.basis === 'srt' ? '・依字幕核對' : p.basis === 'title' ? '・只依標題' : ''}</small>${e ? segBar(e) : ''}${sg.length ? `<small class="seglist">${sg.map(x => esc(x.t) + (x.pct != null ? ` ${x.pct}%` : '')).join('・')}</small>` : ''}</td><td>${ratio(p.ratio)}<small>28 天 ${p.ratio28 == null ? '—' : (+p.ratio28).toFixed(2)}</small></td><td>${tonePill(p)}</td><td class="wrap">${esc(p.recheck || '—')}${p.note ? `<small>${esc(p.note)}</small>` : ''}</td></tr>`; };
  return `<section class="card mt">${repHead('review', r)}${pts(r.points)}
    ${rows.length ? `<h4 class="sub-h">各節目實際講了什麼、流量如何</h4><div class="legend"><span><i style="background:var(--blue)"></i>對到選題</span><span><i style="background:var(--rest)"></i>頻道自己的題材</span><span><i class="adsw"></i>廣告</span></div><div class="tbl-wrap"><table class="rt"><thead><tr><th>頻道</th><th class="wrap">節目和題材比重</th><th>官方比值</th><th>判定</th><th class="wrap">下播後複查</th></tr></thead><tbody>${rows.map(prow).join('')}</tbody></table></div>` : ''}
    ${r.types?.length ? `<h4 class="sub-h">哪類選題帶來流量、哪類沒有</h4><div class="tbl-wrap"><table class="rt"><thead><tr><th class="wrap">題材類型</th><th class="wrap">做的台（比重 → 官方比值）</th><th class="wrap">歸納</th></tr></thead><tbody>${r.types.map(t => `<tr><td class="wrap"><span class="tone ${TONE[t.tone] || 'na'}">${ICON[TONE[t.tone] || 'na']}</span><b>${esc(t.type)}</b></td><td class="wrap">${esc(t.who || '—')}</td><td class="wrap">${esc(t.takeaway || '—')}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${r.compare ? `<div class="box sky" style="margin-top:14px">${esc(r.compare)}</div>` : ''}
    ${advice(r.advice, '對之後推薦選題的修正')}${gaps(r.gaps)}</section>`;
}
function competitorCard() {
  const ds = Object.keys(REPD.competitor).sort().reverse();
  if (!ds.length) return `<section class="card soft mt rep"><div class="h" style="margin:0"><h2>${REPN.competitor}</h2><span class="chip dash">還沒有</span></div></section>`;
  const d = ds.includes(S.cd) ? S.cd : ds[0], r = REPD.competitor[d];
  const hits = (r.hits || []).filter(h => !S.ch || (h.for || []).includes(S.ch));
  const vid = u => (/[?&]v=([\w-]{11})/.exec(u || '') || [])[1];
  const row = (k, v) => (v ? `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>` : '');
  return `<section class="card mt"><div class="rep-h"><h2>${REPN.competitor}</h2><span class="small muted">一週兩次・${ds.length} 份</span></div>
    <div class="filters" style="margin:0 0 14px">${seg('cd', d, ds.map(x => [x, md(x)]))}</div>
    ${r.scope ? `<p class="note" style="margin-bottom:12px">${esc(r.scope)}</p>` : ''}${pts(r.points)}
    <h4 class="sub-h">競品爆款（${hits.length} 支${S.ch ? '・對應' + esc(chName(S.ch)) : ''}）</h4>
    ${hits.length ? `<div class="chits">${hits.map(h => { const v = vid(h.url), direct = v || !/youtu\.?be/.test(h.url || '') ? safeUrl(h.url) : null, u = direct || `https://www.youtube.com/results?search_query=${encodeURIComponent(h.title || '')}`; return `<article class="chit${v ? '' : ' nothumb'}">${v ? `<a class="thumb" href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="到 YouTube 看這支影片" aria-label="到 YouTube 看這支影片">${img(v)}<span class="play" aria-hidden="true">${ICON.tri}</span></a>` : ''}<div class="hb">
        <div class="hm">${h.mult != null ? `<span class="chip dark num">${(+h.mult).toFixed(2)} 倍</span>` : ''}${h.views != null ? `<span class="chip line num">${fmtN(h.views)} 次觀看</span>` : ''}<span class="small muted">${esc(h.who || '')}</span><a class="yl" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${direct ? (/youtu\.?be/.test(u) ? 'YouTube' : '打開連結') : '在 YouTube 搜尋'}${ICON.ext}</a></div>
        <h3><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(h.title)}</a></h3>
        <dl>${row('話題', h.topic)}${row('角度', h.angle)}${row('為什麼紅（推測）', h.why)}${row('我方同期', h.ours)}${row('差在哪', h.gap)}</dl>
        ${h.for?.length ? `<div class="hf">${avas(h.for, 5)}<span>對應 ${esc(names(h.for))}</span></div>` : ''}</div></article>`; }).join('')}</div>` : `<div class="box muted">這一期沒有對應的競品爆款。</div>`}
    ${r.no_hits?.length ? `<p class="note mt">對應的競品這一期沒有爆款：${esc(names(r.no_hits))}</p>` : ''}
    ${r.ideas?.length ? `<h4 class="sub-h">值得借鑒的選題／角度</h4><div class="grid g-3">${r.ideas.map(i => `<div class="card butter rep"><h3>${esc(i.title)}</h3>${i.why ? `<p>${esc(i.why)}</p>` : ''}${i.headline ? `<div class="box glass"><b>標題方向</b>${esc(i.headline)}</div>` : ''}${i.fit?.length ? `<div class="hf">${avas(i.fit, 5)}<span>適合 ${esc(names(i.fit))}</span></div>` : ''}</div>`).join('')}</div>` : ''}
    ${r.formulas?.length ? `<h4 class="sub-h">標題和縮圖公式</h4><ul class="olist dot">${r.formulas.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
  </section>`;
}
function repIndex() {
  const kinds = ['brief', 'nextday', 'review', 'competitor'];
  const ds = [...new Set([...DATA.days.map(x => x.date), ...kinds.flatMap(k => Object.keys(REPD[k]))])].sort().reverse();
  const have = t => `<span class="chip mint">${ICON.ok}${t}</span>`, none = '<span class="faint">—</span>';
  return `<section class="card mt"><div class="h"><h2>所有文件</h2><span class="hint">這是公開頁面，不放公司網盤的連結；原文件在網盤裡對應的資料夾，用日期找</span></div><div class="tbl-wrap"><table class="rt idx"><thead><tr><th>日期</th><th>選題文件</th><th>當日流量報告</th><th>隔天追蹤</th><th>成效回顧</th><th>競品拆解</th></tr></thead><tbody>
    ${ds.map(d => `<tr><td><b>${md(d)}</b> <span class="muted">${wk(d)}</span></td><td>${(DAY[d]?.docs || []).map(x => `<span class="chip ${SRC[x.kind]?.tile || 'line'}" title="${esc(x.title || '')}">${esc(SRC[x.kind]?.s || x.label)}</span>`).join(' ') || none}</td>${kinds.map(k => `<td>${REPD[k][d] ? have('已整理') : none}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
}
/* 節目實際講了什麼（成效回顧用字幕核對的題材比重） */
function segBar(e) {
  if (!e.segs?.some(s => s.pct != null)) return '';
  const cap = e.no_pool ? '<b>沒有選題可比</b><span>・這兩天網盤沒有選題文件</span>' : `<b>${e.cov || 0}%</b>內容來自選題<span>・${e.seg_basis === 'srt' ? '依字幕' : '依標題'}</span>`;
  return `<div class="segwrap"><div class="segbar" role="img" aria-label="${e.no_pool ? '這集各段題材的比重' : `這集 ${e.cov || 0}% 的內容來自選題`}">${e.segs.filter(s => s.pct).map(s => `<i class="${s.ad ? 'ad' : s.tid ? 'hit' : ''}" style="flex:${s.pct}" data-tip="${esc(s.t)}|${s.pct}%・${s.ad ? '廣告' : s.tid ? '對到選題' : '頻道自己的題材'}"></i>`).join('')}</div><div class="segcap">${cap}</div></div>`;
}
function segSection(e) {
  if (!e.segs?.length) return '';
  const hasPct = e.segs.some(s => s.pct != null), max = Math.max(1, ...e.segs.map(s => s.pct || 0));
  return `<h4>這集實際講了什麼${e.cov != null ? `（${e.cov}% 來自選題）` : ''}</h4>
    ${hasPct ? '<div class="legend"><span><i style="background:var(--blue)"></i>對到選題</span><span><i style="background:var(--rest)"></i>頻道自己的題材</span><span><i class="adsw"></i>廣告</span></div>' : ''}
    <div class="segs">${e.segs.map(s => { const t = s.tid && T[s.tid], m = !t && s.may && T[s.may];
      return `<div class="segrow"><div class="nm"><b>${esc(s.t)}</b>${s.open ? '<span class="chip line">開場</span>' : ''}${t ? `<button type="button" class="chip sky" data-topic="${esc(t.id)}"><span class="tx">${esc(t.title)}</span></button>` : m ? `<button type="button" class="chip dash" data-topic="${esc(m.id)}"><span class="tx">可能・${esc(m.title)}</span></button>` : ''}</div>${hasPct ? `<div class="track"><i class="${s.ad ? 'ad' : s.tid ? 'hit' : ''}" style="width:${s.pct != null ? Math.max(3, (s.pct / max) * 100) : 0}%" data-tip="${esc(s.t)}|${s.pct != null ? s.pct + '%' : '沒有比重'}"></i></div><span class="v">${s.pct != null ? s.pct + '%' : '—'}</span>` : ''}</div>`; }).join('')}</div>
    <p class="note" style="margin-top:8px">${e.seg_basis === 'srt' ? '題材和比重來自「選題成效回顧」，是用字幕時間碼估的約略值。' : '這集沒有字幕可以核對，題材是依標題判斷的。'}</p>`;
}
function repSection(e) {
  const f = k => REPD[k][e.date]?.programs?.find(p => p.ch === e.ch);
  const b = f('brief'), n = f('nextday'), r = f('review');
  const rows = [];
  if (b && (b.note || b.diagnosis || b.recheck)) rows.push(['brief', [b.note, b.diagnosis, b.recheck && '下播後複查：' + b.recheck].filter(Boolean).join(' ')]);
  if (n && (n.note || n.same_age_24h || n.age_now)) rows.push(['nextday', [n.note, n.same_age_24h && '同齡 24 小時 ' + n.same_age_24h, n.age_now && '目前片齡另算 ' + n.age_now].filter(Boolean).join('・')]);
  if (r && (r.note || r.recheck)) rows.push(['review', [r.note, r.recheck && '2 小時複查：' + r.recheck].filter(Boolean).join(' ')]);
  const adv = ['brief', 'nextday'].flatMap(k => (REPD[k][e.date]?.advice || []).filter(a => a.ch === e.ch).map(a => ({ ...a, k })));
  if (!rows.length && !adv.length) return '';
  return `<h4>報告怎麼說</h4><div class="adv">${rows.map(([k, t]) => `<div class="box"><b>${REPN[k]}</b>${esc(t)}</div>`).join('')}${adv.map(a => `<div class="box butter"><b>${REPN[a.k]}的標題／縮圖建議${a.head ? `<span>・${esc(a.head)}</span>` : ''}</b><ul>${(a.items || []).map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('')}</div>`;
}
function repGlance(d) {
  const one = (kind, tab, tone) => { const r = REPD[kind][d]; if (!r?.points?.length) return ''; return `<section class="card ${tone} rep"><div class="h" style="margin:0"><h2 style="font-size:16px">${REPN[kind]}</h2><span class="sp"></span><button type="button" class="chip line" data-go="tab=${tab}">看全部</button></div>${pts(r.points, 3)}</section>`; };
  const cards = [one('brief', 'programs', 'soft'), one('review', 'performance', 'soft'), one('nextday', 'nextday', 'soft')].filter(Boolean);
  return cards.length ? `<h2 class="sec">這天的報告怎麼說 <small>來自網盤裡的每日報告，點「看全部」看完整內容</small></h2><div class="grid g-${Math.max(2, cards.length)} rep-row">${cards.join('')}</div>` : '';
}

/* ---------- 分頁：分析報告 ---------- */
function vReports() {
  const s = DATA.sources, n = k => Object.keys(REPD[k]).length;
  return `<div class="grid g-4 stagger">
    <div class="card sky stat" style="--i:0"><div class="lab">選題網盤</div><div class="val">${s.topics.docs}<small>份文件</small></div><p class="note">最新 ${md(s.topics.last)}・編輯選題與 AI 選題報告</p></div>
    <div class="card mint stat" style="--i:1"><div class="lab">每日報告</div><div class="val">${n('brief') + n('nextday') + n('review')}<small>份</small></div><p class="note">流量報告 ${n('brief')}・隔天追蹤 ${n('nextday')}・成效回顧 ${n('review')}</p></div>
    <div class="card butter stat" style="--i:2"><div class="lab">競品拆解</div><div class="val">${n('competitor')}<small>份</small></div><p class="note">一週兩次・最新 ${md(Object.keys(REPD.competitor).sort().pop() || '')}</p></div>
    <div class="card lav stat" style="--i:3"><div class="lab">節目監測</div><div class="val">${DATA.episodes.length}<small>集</small></div><p class="note">監測資料到 ${esc((s.monitor.last || '—').slice(5))} ET・YouTube 公開頁面 ${esc((s.youtube.last || '—').slice(5))}</p></div></div>
  ${competitorCard()}${repIndex()}
  <div class="foot-note"><b>這個平台怎麼運作</b>：每天從選題網盤讀編輯部和 AI 的選題文件，整理成一個個選題；節目、流量判定、換標題縮圖的紀錄來自各頻道節目的監測資料；每天的流量報告、隔天追蹤、選題成效回顧和每週兩次的競品拆解，從網盤整理進來。「哪一集用了哪個選題」是拿成效回顧裡用字幕核對的題材（沒有回顧的日子用節目標題）去比對當天和前一天的選題，逐天覆核。所有時間都是美東時間（ET）。每個頻道只和自己的基準比，不做跨頻道排名。這是公開頁面，沒有登入。</div>`;
}

/* ---------- 彈出視窗 ---------- */
const dlg = $('#dlg');
function sheet(tile, title, meta, body) {
  return `<div class="sheet"><div class="sheet-h">${tile}<div style="min-width:0"><h2 id="dlg-title">${title}</h2><div class="meta">${meta}</div></div><button type="button" class="icon-btn x" data-close aria-label="關閉">${ICON.x}</button></div><div class="sheet-b">${body}</div></div>`;
}
function topicSheet(t) {
  const u = uses(t), mb = maybes(t), doc = (DAY[t.date]?.docs || []).find(x => x.kind === t.src);
  const links = (t.links || []).filter(l => l.t);
  const host = u0 => { try { return new URL(u0).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const body = `${t.summary ? `<p>${esc(t.summary)}</p>` : ''}
    ${t.angle ? `<h4>節目可以怎麼切</h4><div class="box sky">${esc(t.angle)}</div>` : ''}
    ${t.ideas?.length ? `<h4>標題方向</h4><div class="ideas">${t.ideas.map(x => `<div class="box">${esc(x)}</div>`).join('')}</div>` : ''}
    ${t.suggest ? `<h4>建議去向</h4><div class="box mint">${esc(t.suggest)}</div>` : ''}
    ${t.heat ? `<h4>熱度依據</h4><div class="box">${esc(t.heat)}</div>` : ''}
    ${t.risk ? `<h4>查證提醒</h4><div class="box butter">${esc(t.risk)}</div>` : ''}
    <h4>採用的節目（${u.length}）</h4>${u.length ? `<div class="mini">${u.map(miniEp).join('')}</div>` : `<div class="box muted">還沒有節目對上這個選題${S.ch ? `（只看${esc(chName(S.ch))}）` : ''}。</div>`}
    ${mb.length ? `<h4>可能相關，但不確定（${mb.length}）</h4><div class="mini">${mb.map(miniEp).join('')}</div>` : ''}
    ${links.length ? `<h4>新聞來源</h4><div class="links">${links.map(l => { const lu = safeUrl(l.u); return lu ? `<a href="${esc(lu)}" target="_blank" rel="noopener noreferrer"><span>${esc(l.t)}</span><small>${esc(host(lu))}</small>${ICON.ext}</a>` : `<a><span>${esc(l.t)}</span></a>`; }).join('')}</div>` : ''}
    ${doc ? `<p class="note" style="margin-top:18px">來源文件：${esc(doc.title || doc.label)}（在選題網盤，${md(t.date)}）</p>` : ''}`;
  const meta = `<span class="chip dark">${md(t.date)}（${wk(t.date)}）</span>${srcChip(t)}<span class="chip line">${esc(t.cat)}</span>${t.section ? `<span class="chip line">${esc(t.section)}${t.code ? '・' + esc(t.code) : ''}</span>` : ''}${t.score ? `<span class="chip line num">${esc(t.score)}</span>` : ''}${t.tier === 'excluded' ? '<span class="chip dash">編輯建議排除</span>' : ''}`;
  return sheet(`<span class="tile ${SRC[t.src]?.tile || 'soft'}">${esc((SRC[t.src]?.s || '').replace('AI ', ''))}</span>`, esc(t.title), meta, body);
}
function epSheet(e) {
  const R = [['first', '開播後第一次'], ['m30', '約 30 分鐘'], ['h2', '2 小時'], ['h6', '6 小時'], ['next', '次日早上']].filter(x => e.reads[x[0]]);
  const sure = e.topics.filter(m => m.sure), may = e.topics.filter(m => !m.sure);
  const tRow = m => { const t = T[m.id]; return t ? `<button type="button" class="row" style="grid-template-columns:40px minmax(0,1fr) auto" data-topic="${esc(t.id)}"><span class="tile ${SRC[t.src]?.tile || 'soft'}">${esc((SRC[t.src]?.s || '').replace('AI ', ''))}</span><span style="min-width:0"><span class="t" style="display:block">${esc(t.title)}</span><span class="s" style="display:block">${md(t.date)}・${esc(SRC[t.src]?.long || '')}・${esc(t.cat)}</span></span>${m.sure ? '' : '<span class="chip dash">不確定</span>'}</button>` : ''; };
  const body = `<div class="ep-top">${ytThumb(e.id, e.title)}
      <div class="ep-side"><div class="kv" style="grid-template-columns:repeat(2,1fr)">
        <div><small>比值（和自己的基準比）</small><b>${ratio(e.ratio)}</b></div><div><small>判定</small><b style="font-size:13px">${stPill(vkey(e))}</b></div>
        <div><small>判定時觀看</small><b>${fmtN(e.views)}</b></div><div><small>頻道基準（${esc(e.basis || '—')}）</small><b>${fmtN(e.base)}</b></div>
        <div><small>監測最新觀看</small><b>${fmtN(e.latest_views)}</b></div><div><small>YouTube 公開觀看</small><b>${e.pub ? fmtN(e.pub.v) : '—'}</b></div></div>
      <a class="btn" ${ytAttr(e.id)}>到 YouTube 看這集節目${ICON.ext}</a></div></div>
    <p class="note" style="margin-top:8px">${esc(e.rule || '')}判定${e.due ? '（' + mdhm(e.due, e.date) + '）' : ''}${e.latest_at ? '・最新觀看讀於 ' + mdhm(e.latest_at) : ''}${e.pub ? '・公開觀看讀於 ' + mdhm(e.pub.t) : ''}</p>
    ${e.title_changed ? `<h4>標題：最初 → 現在</h4>${diffHtml(e.title_first, e.title)}` : ''}
    <h4>用到的選題（${sure.length}）</h4>${sure.length ? `<div class="rows">${sure.map(tRow).join('')}</div>` : `<div class="box muted">這集的內容對不上當天或前一天的選題${DAY[e.date]?.topics ? '' : '（這天網盤沒有選題文件）'}。</div>`}
    ${may.length ? `<h4>可能相關</h4><div class="rows">${may.map(tRow).join('')}</div>` : ''}
    ${segSection(e)}${repSection(e)}
    ${R.length ? `<h4>YouTube 後台讀數</h4><div class="tbl-wrap"><table><thead><tr><th>時間點</th><th>讀取時間</th><th>曝光</th><th>點擊率</th><th>觀看</th></tr></thead><tbody>${R.map(([k, l]) => { const r = e.reads[k]; return `<tr><td><b>${l}</b></td><td>${mdhm(r.t, e.date)}</td><td>${esc(r.imp || '—')}</td><td>${esc(r.ctr || '—')}</td><td><b>${esc(r.views || '—')}</b></td></tr>`; }).join('')}</tbody></table></div>` : ''}
    ${e.timeline.length ? `<h4>換標題縮圖（${e.timeline.length} 次）</h4>${stepsHtml(e)}` : ''}${thumbsHtml(e)}`;
  const meta = `<span class="chip dark">${esc(chName(e.ch))}</span><span class="chip line">${md(e.date)}（${wk(e.date)}）${hm(e.start)}${e.end ? '–' + hm(e.end) : ''}</span><span class="chip line">${esc(e.form || '')}・${esc(e.series || '')}</span>${e.ab && e.ab !== '沒有 A/B 測試' ? `<span class="chip butter">A/B ${esc(e.ab)}</span>` : ''}`;
  return sheet(`<span class="tile">${esc(chName(e.ch).slice(0, 1))}</span>`, esc(e.title), meta, body);
}
function syncDialog() {
  const [k, id] = S.o ? [S.o[0], S.o.slice(2)] : [];
  const html = k === 't' && T[id] ? topicSheet(T[id]) : k === 'e' && E[id] ? epSheet(E[id]) : '';
  if (!html) { if (dlg.open) closeDlg(true); return; }
  dlg.classList.remove('closing');
  dlg.innerHTML = html;
  if (!dlg.open) dlg.showModal();
  fadeImgs(dlg);
  $('.sheet-b', dlg).scrollTop = 0;
}
function closeDlg(silent) {
  if (!dlg.open) return;
  dlg.classList.add('closing');
  setTimeout(() => { dlg.close(); dlg.classList.remove('closing'); dlg.innerHTML = ''; }, 190);
  if (!silent && S.o) go({ o: '' }, true);
}
dlg.addEventListener('cancel', ev => { ev.preventDefault(); closeDlg(); });
dlg.addEventListener('click', ev => { if (ev.target === dlg || ev.target.closest('[data-close]')) closeDlg(); });

/* ---------- 圖表 ---------- */
const tip = $('#tip');
function showTip(x, y, title, rows) {
  tip.replaceChildren();
  const t = document.createElement('div'); t.className = 'tt'; t.textContent = title; tip.append(t);
  for (const [color, label, value] of rows) {
    const r = document.createElement('div'); r.className = 'tr';
    const l = document.createElement('span');
    if (color) { const i = document.createElement('i'); i.style.background = color; l.append(i); }
    l.append(label);
    const b = document.createElement('b'); b.textContent = value; r.append(l, b); tip.append(r);
  }
  tip.classList.add('on');
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)) + 'px';
  tip.style.top = (y - h - 14 < 8 ? y + 18 : y - h - 14) + 'px';
}
const hideTip = () => tip.classList.remove('on');
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
function niceMax(m) { if (m <= 4) return 4; const p = Math.pow(10, Math.floor(Math.log10(m))); for (const k of [1, 2, 2.5, 4, 5, 8, 10]) if (k * p >= m) return k * p; return 10 * p; }
/* 堆疊柱：series = [{key,label,color}]，rows = [{date, vals:[...] }] */
function colChart(el, series, rows) {
  const W = el.clientWidth || 520, H = 214, L = 30, R = 6, Tp = 10, B = 26;
  const max = niceMax(Math.max(1, ...rows.map(r => r.vals.reduce((a, b) => a + b, 0))));
  const band = (W - L - R) / rows.length, bw = Math.min(24, Math.max(8, band * 0.56));
  const y = v => Tp + (H - Tp - B) * (1 - v / max);
  const ticks = [0, max / 2, max];
  let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img">`;
  for (const t of ticks) s += `<line class="grid-l" x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}"/><text class="axis" x="${L - 8}" y="${y(t) + 4}" text-anchor="end">${t}</text>`;
  const every = rows.length > 10 && band < 40 ? 2 : 1;
  rows.forEach((r, i) => {
    const x = L + band * i + (band - bw) / 2;
    let acc = 0, segs = '';
    const tot = r.vals.reduce((a, b) => a + b, 0);
    const lastIdx = r.vals.reduce((li, v, k) => (v > 0 ? k : li), -1);
    r.vals.forEach((v, k) => {
      if (!v) return;
      const y1 = y(acc + v), y0 = y(acc) - (acc ? 2 : 0), h = Math.max(1.5, y0 - y1), rr = k === lastIdx ? Math.min(4, h) : 0;
      segs += `<path d="M${x} ${y1 + h}V${y1 + rr}Q${x} ${y1} ${x + rr} ${y1}H${x + bw - rr}Q${x + bw} ${y1} ${x + bw} ${y1 + rr}V${y1 + h}Z" fill="${series[k].color}"/>`;
      acc += v;
    });
    s += `<g class="col ${r.date === S.d ? 'cur' : ''}" data-i="${i}"><rect class="band" x="${L + band * i + 2}" y="${Tp - 4}" width="${band - 4}" height="${H - Tp - B + 8}" rx="8"/>${segs}${!tot ? `<text class="axis" x="${x + bw / 2}" y="${y(0) - 6}" text-anchor="middle">–</text>` : ''}`;
    if (i % every === 0 || r.date === S.d) s += `<text class="axis" x="${x + bw / 2}" y="${H - 7}" text-anchor="middle" ${r.date === S.d ? 'style="fill:var(--ink);font-weight:800"' : ''}>${md(r.date)}</text>`;
    s += `<rect class="hit" x="${L + band * i}" y="0" width="${band}" height="${H}" tabindex="0" aria-label="${md(r.date)}：${series.map((q, k) => q.label + ' ' + r.vals[k]).join('、')}"/></g>`;
  });
  el.innerHTML = s + '</svg>';
  const on = g => {
    const r = rows[+g.dataset.i], b = g.getBoundingClientRect();
    el.classList.add('hov'); $$('.col', el).forEach(c => c.classList.toggle('on', c === g));
    const tot = r.vals.reduce((a, c) => a + c, 0);
    showTip(b.left + b.width / 2, b.top + 20, `${md(r.date)}（${wk(r.date)}）`, tot ? [...series.map((q, k) => [q.color, q.label, String(r.vals[k])]), ['', '合計', String(tot)]] : [['', '這天沒有資料', '']]);
  };
  const off = () => { el.classList.remove('hov'); $$('.col', el).forEach(c => c.classList.remove('on')); hideTip(); };
  $$('.col', el).forEach(g => {
    const h = $('.hit', g);
    h.addEventListener('pointerenter', () => on(g)); h.addEventListener('pointerleave', off);
    h.addEventListener('focus', () => on(g)); h.addEventListener('blur', off);
    const act = () => { off(); go({ d: rows[+g.dataset.i].date }); };
    h.addEventListener('click', act); h.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); act(); } });
  });
}
/* 走勢線（總覽大卡）：每天被採用的選題數 */
function spark(el, rows) {
  const W = el.clientWidth || 400, H = el.clientHeight || 84, P = 8;
  const max = Math.max(1, ...rows.map(r => r.v));
  const x = i => P + ((W - P * 2) * i) / Math.max(1, rows.length - 1), y = v => 6 + (H - 20) * (1 - v / max);
  const pts = rows.map((r, i) => [x(i), y(r.v)]);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  const ci = Math.max(0, rows.findIndex(r => r.date === S.d));
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img"><path d="${line}L${pts[pts.length - 1][0]} ${H}L${pts[0][0]} ${H}Z" fill="${css('--blue')}" opacity=".1"/><path d="${line}" fill="none" stroke="${css('--blue')}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <line class="x" x1="${pts[ci][0]}" x2="${pts[ci][0]}" y1="0" y2="${H}" stroke="${css('--sky-ink')}" stroke-width="1" opacity=".35"/><circle class="dot" cx="${pts[ci][0]}" cy="${pts[ci][1]}" r="5" fill="${css('--blue')}" stroke="${css('--sky')}" stroke-width="2"/><rect class="hit" x="0" y="0" width="${W}" height="${H}"/></svg>`;
  const svg = $('svg', el), dot = $('.dot', el), xl = $('.x', el);
  const at = i => { dot.setAttribute('cx', pts[i][0]); dot.setAttribute('cy', pts[i][1]); xl.setAttribute('x1', pts[i][0]); xl.setAttribute('x2', pts[i][0]); };
  svg.addEventListener('pointermove', ev => {
    const b = svg.getBoundingClientRect(), i = Math.max(0, Math.min(rows.length - 1, Math.round(((ev.clientX - b.left - P) / (b.width - P * 2)) * (rows.length - 1))));
    at(i); const r = rows[i];
    showTip(b.left + pts[i][0], b.top + pts[i][1], `${md(r.date)}（${wk(r.date)}）`, r.n ? [[css('--blue'), '已採用', String(r.v)], ['', '選題', String(r.n)]] : [['', '沒有選題文件', '']]);
    svg.dataset.i = i;
  });
  svg.addEventListener('pointerleave', () => { at(ci); hideTip(); });
  svg.addEventListener('click', () => { if (svg.dataset.i != null) { hideTip(); go({ d: rows[+svg.dataset.i].date }); } });
}
function drawCharts() {
  charts = [];
  const a = $('#c-topics'), b = $('#c-verdict'), sp = $('#c-spark');
  const useN = x => (S.ch ? topicsOn(x.date).filter(t => t.tier !== 'excluded' && uses(t).length).length : x.used);
  if (a) charts.push(() => colChart(a, [{ label: '已採用', color: css('--blue') }, { label: '未採用', color: css('--rest') }], DATA.days.map(x => ({ date: x.date, vals: [useN(x), x.topics - useN(x)] }))));
  if (b) charts.push(() => colChart(b, [{ label: '流量正常', color: css('--good') }, { label: '待觀察', color: css('--warn') }, { label: '流量偏低', color: css('--bad') }, { label: '未判定', color: css('--rest') }], DATA.days.map(x => { const v = S.ch ? countV(epsOn(x.date)) : x.v; return { date: x.date, vals: [v.ok, v.watch, v.low, v.na] }; })));
  if (sp) charts.push(() => spark(sp, DATA.days.map(x => ({ date: x.date, v: useN(x), n: x.topics }))));
  charts.forEach(f => f());
}
let rsz; addEventListener('resize', () => { clearTimeout(rsz); rsz = setTimeout(() => { charts.forEach(f => f()); placeInd(); placeSegs(); }, 120); });

/* ---------- 畫面更新 ---------- */
function fadeImgs(root) {
  $$('img[data-fade]', root).forEach(im => {
    const ok = () => im.classList.add('ok');
    if (im.complete && im.naturalWidth) ok(); else { im.addEventListener('load', ok, { once: true }); im.addEventListener('error', () => { im.style.display = 'none'; }, { once: true }); }
  });
}
function countUp(root) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  $$('[data-count]', root).forEach(el => {
    const to = +el.dataset.count, t0 = performance.now(), dur = 650;
    if (!to) return;
    const step = t => { const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3); el.textContent = Math.round(to * e); if (p < 1) requestAnimationFrame(step); };
    el.textContent = '0'; requestAnimationFrame(step);
  });
}
function placeInd() {
  const a = $(`#nav a[data-tab="${S.tab}"]`), ind = $('#nav-ind'); if (!a) return;
  const wide = getComputedStyle($('#nav')).flexDirection === 'row';
  ind.style.transform = wide ? `translateX(${a.offsetLeft}px)` : `translateY(${a.offsetTop}px)`;
  ind.style.width = wide ? a.offsetWidth + 'px' : ''; ind.style.height = wide ? '' : a.offsetHeight + 'px';
}
function placeSegs(root = document) {
  $$('.seg', root).forEach(sg => { const on = $('button.on', sg), ind = $('.ind', sg); if (!on || !ind) return; ind.style.width = on.offsetWidth + 'px'; ind.style.transform = `translateX(${on.offsetLeft - 4 + 4}px)`; ind.style.left = '0'; });
}
function renderDates() {
  const box = $('#dates');
  if (!box.dataset.ready) {
    box.innerHTML = DATA.days.map(x => `<button type="button" role="tab" class="day ${x.date === DATA.today ? 'today' : ''}" data-go="d=${x.date}" data-d="${x.date}" title="${x.topics} 個選題・${x.eps} 集節目"><b>${md(x.date)}</b><small>${wk(x.date)}</small><span class="dots"><i class="${x.topics ? 't' : ''}"></i><i class="${x.eps ? 't' : ''}" style="${x.eps ? 'background:var(--mint-d)' : ''}"></i></span></button>`).join('');
    box.dataset.ready = '1';
  }
  $$('.day', box).forEach(b => { const on = b.dataset.d === S.d; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); if (on) b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: box.dataset.shown ? 'smooth' : 'auto' }); });
  box.dataset.shown = '1';
  const dated = TABS[S.tab].dated; box.hidden = !dated;
  const ds = DATA.days.map(x => x.date), i = ds.indexOf(S.d);
  $('#prev').disabled = !dated || i <= 0; $('#next').disabled = !dated || i >= ds.length - 1;
  $('#prev').style.visibility = $('#next').style.visibility = dated ? '' : 'hidden';
}
const VIEWS = { overview: vOverview, topics: vTopics, programs: vPrograms, nextday: vNextday, performance: vPerformance, packaging: vPackaging, reports: vReports };
function subtitle() {
  const day = DAY[S.d], base = `資料更新 ${DATA.generated_et} ET`;
  if (!TABS[S.tab].dated) return base + '・所有時間為美東時間';
  return `${md(S.d)}（${wk(S.d)}）・${day.topics} 個選題・${day.eps} 集節目・${base}`;
}
function render(soft) {
  $$('#nav a').forEach(a => { const on = a.dataset.tab === S.tab; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  placeInd();
  $('#title').textContent = TABS[S.tab].t; $('#subtitle').textContent = subtitle();
  document.title = `${TABS[S.tab].t}｜選題追蹤平台`;
  $('#ch').value = S.ch;
  renderDates();
  const main = $('#main');
  main.innerHTML = `<div class="view" ${soft ? 'style="animation:none"' : ''}>${VIEWS[S.tab]()}</div>`;
  if (soft) $$('.stagger', main).forEach(x => x.classList.remove('stagger'));
  fadeImgs(main); if (!soft) countUp(main);
  // 手機上報告的表格改成一則一則往下排，每格前面要有欄位名稱
  $$('table.rt:not(.idx)', main).forEach(t => { const hs = $$('thead th', t).map(h => h.textContent.trim()); $$('tbody tr', t).forEach(tr => [...tr.children].forEach((td, i) => { td.dataset.l = hs[i] || ''; })); });
  placeSegs(main); drawCharts();
  requestAnimationFrame(() => $$('.meter i[data-w]', main).forEach(i => { i.style.width = i.dataset.w + '%'; }));
}
function onHash() {
  const prev = S, n = readHash();
  if (!DAY[n.d]) n.d = defaultDate();
  S = n;
  const key = k => ['tab', 'd', 'ch', 'src', 'st', 'range', 'sort', 'nd', 'cd', 'more'].map(x => k[x]).join('|');
  const same = prevKey === key(S);
  if (!same) {
    const soft = prev.tab === S.tab && prev.d === S.d && prev.ch === S.ch && prevKey !== '';
    const sc = $('#scroll'), keep = sc.scrollTop;
    render(soft);
    if (prev.tab !== S.tab) sc.scrollTo({ top: 0, behavior: 'auto' }); else sc.scrollTop = keep;
    prevKey = key(S);
  } else if (prev.q !== S.q && $('#tlist')) { $('#tlist').innerHTML = topicList(); fadeImgs($('#tlist')); }
  syncDialog();
}
function defaultDate() {
  // 預設停在「有選題也有節目」的最近一天；今天通常還沒有節目
  const ok = [...DATA.days].reverse().find(x => x.topics && x.eps >= 3) || DATA.days[DATA.days.length - 1];
  return ok.date;
}

/* ---------- 事件 ---------- */
document.addEventListener('click', ev => {
  if (ev.target.closest('a[data-yt]')) return; // 到 YouTube 的連結：讓瀏覽器照常開新分頁
  const t = ev.target.closest('[data-topic]'); if (t) { ev.preventDefault(); go({ o: 't:' + t.dataset.topic }, dlg.open); return; }
  const e = ev.target.closest('[data-ep]'); if (e) { ev.preventDefault(); go({ o: 'e:' + e.dataset.ep }, dlg.open); return; }
  const g = ev.target.closest('[data-go]'); if (g) { ev.preventDefault(); go(parseGo(g.dataset.go), g.hasAttribute('data-soft')); return; }
  const a = ev.target.closest('#nav a, .brand'); if (a) { ev.preventDefault(); go(parseGo(a.getAttribute('href').slice(1))); }
});
document.addEventListener('keydown', ev => {
  const el = ev.target;
  if ((ev.key === 'Enter' || ev.key === ' ') && el.matches?.('tr.tap, th.sortable, .card.tap[role="button"], .ep[role="button"]')) { ev.preventDefault(); el.click(); return; }
  if (dlg.open || el.matches?.('input, select, textarea') || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  if (ev.key === 'ArrowLeft') $('#prev').click();
  if (ev.key === 'ArrowRight') $('#next').click();
});
function shift(n) { const ds = DATA.days.map(x => x.date), i = ds.indexOf(S.d) + n; if (ds[i]) go({ d: ds[i] }); }
$('#prev').addEventListener('click', () => shift(-1));
$('#next').addEventListener('click', () => shift(1));
$('#ch').addEventListener('change', ev => go({ ch: ev.target.value }));
let qT; document.addEventListener('input', ev => { if (ev.target.id !== 'q') return; clearTimeout(qT); const v = ev.target.value; qT = setTimeout(() => go({ q: v }, true), 140); });
document.addEventListener('pointerover', ev => { const el = ev.target.closest?.('[data-tip]'); if (!el) return; const [a, b] = el.dataset.tip.split('|'), r = el.getBoundingClientRect(); showTip(r.left + r.width / 2, r.top, a, b ? [['', b, '']] : []); });
document.addEventListener('pointerout', ev => { if (ev.target.closest?.('[data-tip]')) hideTip(); });
$('#scroll').addEventListener('scroll', () => $('#top').classList.toggle('stuck', $('#scroll').scrollTop > 6), { passive: true });
addEventListener('hashchange', onHash);

/* ---------- 開始 ---------- */
function foot() {
  const s = DATA.sources, row = (x, off) => `<div class="src ${off ? 'off' : ''}"><i></i><span>${esc(x.label)}</span><time>${x.last ? (x.last.length > 10 ? mdhm(x.last) : md(x.last)) : '—'}</time></div>`;
  const pend = Object.values(DATA.reports).filter(r => !(r.items || []).length).length;
  $('#side-foot').innerHTML = row(s.topics) + row({ ...s.monitor, label: '節目監測' }) + row(s.youtube) + (pend ? `<div class="src off"><i></i><span>${pend} 種報告待接入</span></div>` : '');
}
fetch('data/data.json?t=' + Date.now()).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
  DATA = d;
  d.topics.forEach(t => { T[t.id] = t; }); d.episodes.forEach(e => { E[e.id] = e; });
  d.channels.forEach(c => { C[c.key] = c; }); d.days.forEach(x => { DAY[x.date] = x; });
  for (const k of Object.keys(REPD)) (d.reports?.[k]?.items || []).forEach(r => { REPD[k][r.date] = r; });
  $('#ch').insertAdjacentHTML('beforeend', d.channels.map(c => `<option value="${esc(c.key)}">${esc(c.name)}</option>`).join(''));
  foot(); onHash();
  if (document.fonts?.ready) document.fonts.ready.then(() => { placeInd(); placeSegs(); });
}).catch(err => {
  $('#subtitle').textContent = '資料讀取失敗';
  $('#main').innerHTML = empty('讀不到資料', '請重新整理頁面再試一次。（' + esc(err.message) + '）');
});
})();
