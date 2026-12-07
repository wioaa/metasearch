// ==UserScript==
// @name         聚合搜索 MetaSearch
// @name:en      MetaSearch - Quick Engine Switcher
// @namespace    https://github.com/wioaa/metasearch
// @version      2.4.0A
// @description  自动读取当前页面的搜索词（搜索框内容 / URL 参数），一键换成别的搜索引擎；竖栏可拖拽、靠边吸附，引擎按用途分组；陌生站点先问一句要不要自动出现，还能顺手把该站做成一条搜索引擎
// @description:en Grab the query already typed on the page and re-run it on another engine. A draggable side rail that snaps to edges.
// @author       wioaa
// @license      MIT
// @match        *://*/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @run-at       document-end
// @noframes
// @homepageURL  https://github.com/wioaa/metasearch
// @supportURL   https://github.com/wioaa/metasearch/issues
// ==/UserScript==

(() => {
  'use strict';
  if (window.top !== window.self) return;

  /* ================= 配置 ================= */
  const KEY = 'metasearch:cfg';
  // 名单单独两个 key：多标签各持一份 cfg 快照，整份回写会互相覆盖，
  // 而名单是最容易丢的东西（在 A 页点「加入」、在 B 页改个宽度就没了）。
  const KEY_ALLOW = 'metasearch:allow';
  const KEY_DENY = 'metasearch:deny';
  const MODES = ['left', 'right', 'bottom', 'free'];
  const PNAME = { left: '贴左', right: '贴右', bottom: '贴底', free: '自由' };
  const DEFAULTS = {
    hotkey: 'alt+s',
    openNew: false,   // false = 本窗口刷新切换，true = 新标签页打开
    // 显示范围：ask = 陌生站点先问一句「要不要加入弹出列表」（白名单制，默认）
    //           all = 检测到搜索词就弹；rules = 只弹名单内的，不问
    scope: 'ask',
    scopeAsked: false,// 是否回答过 / 主动切过档位（旧默认值的迁移用）
    cats: false,      // 竖栏里是否展开「引擎分组」快捷切换
    w: 172,           // 竖栏宽度 px
    // 位置：m = left | right | bottom | free；x / y 是 0~1 的比例，换分辨率也不跑偏
    pos: { m: 'right', x: 0.5, y: 0.5 },
    // 布局预设：一键切换「位置 + 宽度」，可自己增删
    presets: [
      { name: '贴右·窄', m: 'right', x: 0.5, y: 0.5, w: 160 },
      { name: '贴右·宽', m: 'right', x: 0.5, y: 0.5, w: 280 },
      { name: '贴左·中', m: 'left', x: 0.5, y: 0.5, w: 200 },
    ],
    // 引擎分组：按「你拿它干什么」分，而不是按国内/国外
    groups: [
      { name: '通用', engines: [
        { name: '百度', url: 'https://www.baidu.com/s?wd=%s' },
        { name: 'Bing', url: 'https://cn.bing.com/search?q=%s' },
        { name: 'Google', url: 'https://www.google.com/search?q=%s' },
        { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=%s' },
        { name: '搜狗', url: 'https://www.sogou.com/web?query=%s' },
        { name: '360', url: 'https://www.so.com/s?q=%s' },
        { name: 'Yandex', url: 'https://yandex.com/search/?text=%s' },
      ] },
      { name: '技术', engines: [
        { name: 'GitHub', url: 'https://github.com/search?q=%s' },
        { name: 'Stack Overflow', url: 'https://stackoverflow.com/search?q=%s' },
        { name: 'MDN', url: 'https://developer.mozilla.org/zh-CN/search?q=%s' },
        { name: 'npm', url: 'https://www.npmjs.com/search?q=%s' },
        { name: '掘金', url: 'https://juejin.cn/search?query=%s' },
        { name: 'CSDN', url: 'https://so.csdn.net/so/search?q=%s' },
        { name: 'Hacker News', url: 'https://hn.algolia.com/?q=%s' },
      ] },
      { name: '社区', engines: [
        { name: '知乎', url: 'https://www.zhihu.com/search?type=content&q=%s' },
        { name: '微博', url: 'https://s.weibo.com/weibo?q=%s' },
        { name: '豆瓣', url: 'https://www.douban.com/search?q=%s' },
        { name: 'V2EX', url: 'https://www.v2ex.com/search?q=%s' },
        { name: '贴吧', url: 'https://tieba.baidu.com/f/search/res?qw=%s' },
        { name: 'Reddit', url: 'https://www.reddit.com/search/?q=%s' },
      ] },
      { name: '影音', engines: [
        { name: 'B站', url: 'https://search.bilibili.com/all?keyword=%s' },
        { name: 'YouTube', url: 'https://www.youtube.com/results?search_query=%s' },
        { name: '网易云音乐', url: 'https://music.163.com/#/search/m/?s=%s' },
        { name: '腾讯视频', url: 'https://v.qq.com/x/search/?q=%s' },
        { name: '优酷', url: 'https://so.youku.com/search_video/q_%s' },
        { name: '豆瓣电影', url: 'https://search.douban.com/movie/subject_search?search_text=%s' },
      ] },
      { name: '学术', engines: [
        { name: '谷歌学术', url: 'https://scholar.google.com/scholar?q=%s' },
        { name: 'arXiv', url: 'https://arxiv.org/search/?query=%s&searchtype=all' },
        { name: 'PubMed', url: 'https://pubmed.ncbi.nlm.nih.gov/?term=%s' },
        { name: 'Semantic Scholar', url: 'https://www.semanticscholar.org/search?q=%s' },
        { name: '知网', url: 'https://kns.cnki.net/kns8s/defaultresult/index?kw=%s' },
      ] },
      { name: '购物', engines: [
        { name: '淘宝', url: 'https://s.taobao.com/search?q=%s' },
        { name: '京东', url: 'https://search.jd.com/Search?keyword=%s' },
        { name: '1688', url: 'https://s.1688.com/selloffer/offer_search.htm?keywords=%s' },
        { name: '亚马逊', url: 'https://www.amazon.cn/s?k=%s' },
        { name: '什么值得买', url: 'https://search.smzdm.com/?c=home&s=%s' },
      ] },
      { name: '图片', engines: [
        { name: '百度图片', url: 'https://image.baidu.com/search/index?tn=baiduimage&word=%s' },
        { name: '必应图片', url: 'https://www.bing.com/images/search?q=%s' },
        { name: 'Google 图片', url: 'https://www.google.com/search?tbm=isch&q=%s' },
        { name: 'Unsplash', url: 'https://unsplash.com/s/photos/%s' },
        { name: 'Pinterest', url: 'https://www.pinterest.com/search/pins/?q=%s' },
      ] },
    ],
    // 首次装上时的引擎列表 = 「通用」那一组，这样一打开就有一组是亮的，看得懂这排气泡在干嘛
    engines: [
      { name: '百度', url: 'https://www.baidu.com/s?wd=%s' },
      { name: 'Bing', url: 'https://cn.bing.com/search?q=%s' },
      { name: 'Google', url: 'https://www.google.com/search?q=%s' },
      { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=%s' },
      { name: '搜狗', url: 'https://www.sogou.com/web?query=%s' },
      { name: '360', url: 'https://www.so.com/s?q=%s' },
      { name: 'Yandex', url: 'https://yandex.com/search/?text=%s' },
    ],
  };

  /* ================= 存储 ================= */
  const hasGM = typeof GM_getValue === 'function' && typeof GM_setValue === 'function';
  let fresh = false;
  let allow = [];        // 弹出列表（单独一个 key 存，见 KEY_ALLOW）
  let deny = [];         // 不默认弹出（只挡自动弹出，手动唤出仍显示）
  let hostCache = null;  // engineHosts() 的缓存，save() 里失效

  const clamp01 = (v, d) => { const n = Number(v); return isFinite(n) ? Math.min(1, Math.max(0, n)) : d; };
  const clampW = v => Math.min(420, Math.max(120, Math.round(Number(v) || 172)));

  // 把任意来源（存储 / 导入的 JSON）整理成合法配置
  function normalize(got) {
    const hadPresets = Array.isArray(got && got.presets); // 明确写了空数组 = 用户确实不要预设
    const hadGroups = Array.isArray(got && got.groups);
    const cfg = Object.assign(JSON.parse(JSON.stringify(DEFAULTS)), got || {});
    cfg.engines = cleanEngines(cfg.engines);
    if (!cfg.engines.length) cfg.engines = JSON.parse(JSON.stringify(DEFAULTS.engines));
    // 快捷键必须是「修饰键 + 一个普通键」，否则录进去的键永远匹配不上（导入坏配置时的静默失效）
    if (!cfg.hotkey || !parseHotkey(cfg.hotkey).key) cfg.hotkey = DEFAULTS.hotkey;
    cfg.openNew = !!cfg.openNew;
    cfg.cats = !!cfg.cats;
    cfg.scope = ['ask', 'all', 'rules'].includes(cfg.scope) ? cfg.scope : 'ask';
    cfg.scopeAsked = cfg.scopeAsked === true;
    cfg.w = clampW(cfg.w);
    cfg.pos = {
      m: MODES.includes(cfg.pos && cfg.pos.m) ? cfg.pos.m : 'right',
      x: clamp01(cfg.pos && cfg.pos.x, 0.5),
      y: clamp01(cfg.pos && cfg.pos.y, 0.5),
    };
    cfg.presets = (Array.isArray(cfg.presets) ? cfg.presets : []).map(p => {
      const m = MODES.includes(p && p.m) ? p.m : 'right';
      const w = clampW(p && p.w);
      return {
        name: String((p && p.name) || '').slice(0, 16) || `${PNAME[m]}·${w}`,
        m, x: clamp01(p && p.x, 0.5), y: clamp01(p && p.y, 0.5), w,
      };
    }).slice(0, 8);
    if (!cfg.presets.length && !hadPresets) cfg.presets = JSON.parse(JSON.stringify(DEFAULTS.presets));
    cfg.groups = (Array.isArray(cfg.groups) ? cfg.groups : []).map(g => ({
      name: String((g && g.name) || '').slice(0, 16) || '引擎组',
      engines: cleanEngines(g && g.engines).slice(0, 30),
    })).filter(g => g.engines.length).slice(0, 10);
    if (!cfg.groups.length && !hadGroups) cfg.groups = JSON.parse(JSON.stringify(DEFAULTS.groups));
    return cfg;
  }

  function cleanEngines(list) {
    return (Array.isArray(list) ? list : [])
      .map(e => ({ name: String(e.name || ''), url: String(e.url || '') }))
      .filter(e => e.name && e.url);
  }

  function rawGet(key) {
    try { return hasGM ? GM_getValue(key, '') : localStorage.getItem(key) || ''; } catch (e) { return ''; }
  }
  function rawSet(key, text) {
    try { hasGM ? GM_setValue(key, text) : localStorage.setItem(key, text); } catch (e) {}
  }
  // 名单按裸数组存；读的时候也认 JSON 字符串（导入旧配置可能写成那样）
  function readRules(key) {
    const raw = rawGet(key);
    if (!raw) return [];
    try {
      const v = JSON.parse(raw);
      return cleanRules(Array.isArray(v) ? v : []);
    } catch (e) { return []; }
  }
  // 读-改-写：多标签同时改名单时不会互相覆盖（各自动的是最新那份）
  function editRules(key, fn) {
    const next = cleanRules(fn(readRules(key)));
    rawSet(key, JSON.stringify(next));
    if (key === KEY_ALLOW) allow = next; else deny = next;
    return next;
  }

  function load() {
    let raw = '';
    try { raw = hasGM ? GM_getValue(KEY, '') : localStorage.getItem(KEY) || ''; } catch (e) {}
    fresh = !raw;
    let got = {};
    try { got = raw ? JSON.parse(raw) : {}; } catch (e) {}
    const c = normalize(got);
    allow = readRules(KEY_ALLOW);
    deny = readRules(KEY_DENY);
    return c;
  }

  function save(c) {
    const s = JSON.stringify(c);
    try { hasGM ? GM_setValue(KEY, s) : localStorage.setItem(KEY, s); } catch (e) {}
    hostCache = null;   // 引擎/分组变了，白名单里的域名要重算
  }

  /* ================= 样式 ================= */
  const CSS = `
:host{all:initial}
*,*::before,*::after{box-sizing:border-box}
.rail{position:fixed;left:0;top:0;z-index:2147483647;display:none;flex-direction:column;width:172px;max-height:86vh;padding:8px;background:rgba(20,23,29,.94);backdrop-filter:blur(12px);border:1px solid #2e3340;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.4);font:13px/1.4 -apple-system,"Segoe UI",system-ui,"PingFang SC","Microsoft YaHei",sans-serif;color:#e6e8eb;touch-action:none;cursor:grab}
.rail.on{display:flex}
.rail.drag{cursor:grabbing;user-select:none}
.rail.snap{transition:left .18s cubic-bezier(.2,.85,.3,1),top .18s cubic-bezier(.2,.85,.3,1)}
.grip{position:absolute;top:0;bottom:0;left:-1px;width:8px;cursor:ew-resize;border-radius:12px 0 0 12px;z-index:2}
.rail.dock-left .grip{left:auto;right:-1px;border-radius:0 12px 12px 0}
.grip::after{content:'';position:absolute;top:50%;left:2px;width:2px;height:34px;margin-top:-17px;background:#4a5462;border-radius:2px;opacity:0;transition:opacity .15s}
.rail.dock-left .grip::after{left:auto;right:2px}
.rail:hover .grip::after,.rail.drag .grip::after{opacity:1}
.q{font-size:11.5px;line-height:1.5;color:#8b929c;padding:1px 27px 7px 4px;margin-bottom:7px;border-bottom:1px solid #262b34;max-height:2.9em;overflow:hidden;word-break:break-word}
.q b{color:#fff;font-weight:600}
.list{display:flex;flex-direction:column;gap:2px;overflow-y:auto;margin:0 -2px;padding:0 2px;flex:1 1 auto;min-height:0}
.list::-webkit-scrollbar{width:5px}
.list::-webkit-scrollbar-thumb{background:#39404c;border-radius:3px}
.eng{display:flex;align-items:center;gap:7px;padding:5px 8px;border-radius:7px;color:#dfe3e9;text-decoration:none;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;font-weight:400;border:1px solid transparent}
.eng:hover{background:#2b323d;border-color:#3b4350;color:#fff}
.eng.cur{opacity:.4;cursor:default;background:transparent;border-color:transparent}
.eng.cur:hover{background:transparent;border-color:transparent;color:#dfe3e9}
.dot{width:6px;height:6px;border-radius:50%;flex:none}
/* 竖栏里的分组快捷切换：右上角 ☰ 展开一排小气泡 */
.catbtn{position:absolute;top:3px;right:3px;z-index:3;width:22px;height:22px;padding:0;border:0;border-radius:6px;background:transparent;color:#9aa1ab;font-size:13px;line-height:1;cursor:pointer;font-family:inherit;opacity:.9}
.catbtn:hover{background:#2a313c;color:#fff;opacity:1}
.catbtn.on{color:#7fb0ff;opacity:1;background:rgba(47,107,255,.14)}
.cats{display:none;flex:none;flex-wrap:wrap;gap:4px;margin-top:7px;padding-top:7px;border-top:1px solid #262b34;max-height:28vh;overflow-y:auto}
.cats.on{display:flex}
.cats::-webkit-scrollbar{width:5px}
.cats::-webkit-scrollbar-thumb{background:#39404c;border-radius:3px}
.cat{flex:none;padding:3px 9px;border-radius:999px;border:1px solid #333a45;background:#1b1f26;color:#cfd6df;font-size:11.5px;line-height:1.45;cursor:pointer;font-family:inherit;white-space:nowrap;transition:transform .14s,border-color .14s,background .14s,color .14s}
.cat:hover{transform:translateY(-1px);border-color:#4d5866;color:#fff}
.cat.on{border-color:#2f6bff;background:#22386a;color:#fff}
.cat.pop{animation:catPop .4s cubic-bezier(.2,.9,.3,1.5)}
@keyframes catPop{0%{transform:none}34%{transform:translateY(-5px) scale(1.12)}68%{transform:translateY(1px) scale(.97)}100%{transform:none}}
.foot{display:flex;align-items:center;gap:2px;margin-top:7px;padding-top:7px;border-top:1px solid #262b34}
.mode{flex:1 1 auto;min-width:0;height:24px;padding:0 4px;white-space:nowrap;overflow:hidden;border-radius:7px;border:1px solid #333a45;background:#1d222a;color:#9aa1ab;cursor:pointer;font-size:11.5px;line-height:1;font-family:inherit}
.mode:hover{background:#2a313c;border-color:#4a5462;color:#fff}
.ic{width:21px;height:21px;flex:none;border:0;border-radius:7px;background:transparent;color:#8b929c;cursor:pointer;font-size:13px;line-height:1;padding:0;font-family:inherit}
.ic:hover{background:#2a313c;color:#fff}
/* 陌生站只问一句：不占竖栏的位置，回答完就消失 */
.ask{position:fixed;left:0;top:0;z-index:2147483647;display:none;width:232px;padding:10px;border-radius:12px;border:1px solid #35507f;background:rgba(20,23,29,.96);box-shadow:0 12px 32px rgba(0,0,0,.45);font:12px/1.55 -apple-system,"Segoe UI",system-ui,"PingFang SC","Microsoft YaHei",sans-serif;color:#cfd6df}
.ask.on{display:block}
.ask .askt{display:block;color:#9fb6da;font-size:11.5px;line-height:1.55}
.ask b{display:block;margin:3px 0 8px;font-size:13px;color:#fff;word-break:break-all}
.ask .row{gap:6px;margin-top:0}
.ask .btn{padding:4px 10px;font-size:11.5px}
.askchk{display:flex;align-items:flex-start;gap:7px;margin:0 0 8px;padding:7px 8px;border-radius:8px;border:1px solid #2b3a54;background:#1a2231;color:#dfe5ee;font-size:12px;line-height:1.5;cursor:pointer;user-select:none}
.askchk[hidden]{display:none}
.askchk input{margin:2px 0 0;flex:none;cursor:pointer}
.askchk span{flex:1;min-width:0}
.askchk em{display:block;margin-top:2px;font-style:normal;color:#93a4bf;font-size:11px;word-break:break-all}
.askchk:hover{border-color:#3d5a86;background:#1d2739}
.scopenote{font-size:11px;color:#7c848f;line-height:1.6;margin:5px 0 0}
#allowTa,#denyTa{height:56px}
.panel{position:fixed;left:0;top:0;z-index:2147483647;display:none;width:min(408px,calc(100vw - 24px));max-height:min(82vh,780px);overflow-y:auto;background:#15171c;border:1px solid #2a2e36;border-radius:13px;padding:13px;box-shadow:0 18px 50px rgba(0,0,0,.55);font:13px/1.6 -apple-system,"Segoe UI",system-ui,"PingFang SC","Microsoft YaHei",sans-serif;color:#e6e8eb}
.panel.on{display:block}
.panel::-webkit-scrollbar{width:8px}
.panel::-webkit-scrollbar-thumb{background:#39404c;border-radius:4px}
.lbl{font-size:12px;color:#8b929c;margin:0 0 7px;display:flex;align-items:center;gap:8px;justify-content:space-between}
.lbl .btn{padding:2px 8px;font-size:11.5px}
.pill{display:inline-flex;align-items:center;gap:1px;border:1px solid #333a45;border-radius:999px;background:#1b1f26;padding:2px 3px 2px 9px;font-size:12px;color:#dfe3e9;line-height:1.7}
.pill.on{border-color:#2f6bff;background:#1a2b52;color:#fff}
.pill b{font-weight:400;cursor:pointer}
.pill i{font-style:normal;color:#7c828c;cursor:pointer;font-size:11px;padding:0 4px;border-radius:6px}
.pill i:hover{color:#ff8585;background:#2a2f39}
/* 引擎分组气泡：点一下整组替换，带弹起反馈 */
.bubs{display:flex;flex-wrap:wrap;gap:7px;padding:2px 0 4px}
.bub{position:relative;display:inline-flex;align-items:center;gap:5px;padding:5px 9px 5px 12px;border-radius:999px;border:1px solid #343b47;background:linear-gradient(180deg,#212630,#191d24);color:#dfe3e9;font-size:12.5px;line-height:1.2;cursor:pointer;user-select:none;white-space:nowrap;transition:transform .16s cubic-bezier(.2,.9,.3,1.4),border-color .16s,background .16s,box-shadow .16s,color .16s}
.bub:hover{transform:translateY(-2px);border-color:#4d5866;box-shadow:0 6px 16px rgba(0,0,0,.4)}
.bub:active{transform:translateY(0) scale(.95)}
.bub.on{border-color:#2f6bff;background:linear-gradient(180deg,#27467f,#1b2c52);color:#fff;box-shadow:0 5px 16px rgba(47,107,255,.32);transform:translateY(-2px)}
.bub .n{font-style:normal;font-size:10.5px;color:#8b929c;background:#0d1015;border-radius:999px;padding:1px 5px;min-width:15px;text-align:center;font-variant-numeric:tabular-nums}
.bub.on .n{color:#cfe0ff;background:rgba(255,255,255,.14)}
.bub .pen,.bub .x{font-style:normal;color:#77808c;font-size:11px;padding:0 1px;visibility:hidden}
.bub:hover .pen,.bub:hover .x{visibility:visible}
.bub .pen:hover{color:#8fbcff}
.bub .x:hover{color:#ff8585}
.bub b{font-weight:400;outline:0;cursor:pointer}
.bub b[contenteditable="true"]{cursor:text;border-bottom:1px dashed #6f7b8b;padding-bottom:1px}
.bub.pop{animation:bubPop .44s cubic-bezier(.2,.9,.3,1.5)}
@keyframes bubPop{0%{transform:translateY(0) scale(1)}34%{transform:translateY(-8px) scale(1.14)}66%{transform:translateY(-1px) scale(.97)}100%{transform:translateY(-2px) scale(1)}}
.eng.pop{animation:engPop .36s cubic-bezier(.2,.9,.3,1.5) both}
@keyframes engPop{0%{opacity:0;transform:translateY(9px) scale(.93)}100%{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.bub,.bub.pop,.cat,.cat.pop,.eng.pop{animation:none;transition:none}}
.panel textarea{width:100%;resize:vertical;background:#0f1115;border:1px solid #2a2e36;border-radius:8px;color:#e6e8eb;padding:8px 10px;font:12px/1.7 ui-monospace,SFMono-Regular,monospace;outline:0}
.panel textarea:focus{border-color:#4c8dff}
#ta{height:142px}
#io{height:76px;margin-top:6px}
.row{display:flex;align-items:center;gap:6px;margin-top:10px;flex-wrap:wrap}
#hk{width:126px;background:#0f1115;border:1px solid #2a2e36;border-radius:8px;color:#cfd6df;padding:5px 9px;font:12px ui-monospace,monospace;outline:0;cursor:pointer}
#wr{flex:1;min-width:0;margin:0;height:16px;accent-color:#2f6bff;cursor:pointer}
#wv{color:#dfe3e9;font-variant-numeric:tabular-nums}
.sp{flex:1}
.btn{border:1px solid #2f343d;background:#1b1f26;color:#dfe3e9;border-radius:8px;padding:5px 14px;font-size:12.5px;cursor:pointer;font-family:inherit}
.btn:hover{background:#242832}
.btn.sm{padding:4px 11px;font-size:12px}
.btn.on{background:#2f6bff;border-color:#2f6bff;color:#fff}
.btn.pri{background:#2f6bff;border-color:#2f6bff;color:#fff}
.btn.pri:hover{background:#4179ff}
.tip{font-size:11.5px;color:#6b7280;margin-top:8px;line-height:1.7}
.toast{position:fixed;left:50%;bottom:22px;transform:translate(-50%,8px);z-index:2147483647;background:#242832;border:1px solid #363c47;color:#e6e8eb;padding:7px 14px;border-radius:999px;font-size:12.5px;opacity:0;transition:.22s;pointer-events:none;font-family:-apple-system,"PingFang SC",sans-serif}
.toast.on{opacity:1;transform:translate(-50%,0)}
@media (max-width:640px){.rail{width:152px}}
`;

  const HTML = `
<div class="rail" id="bar">
  <div class="grip" data-grip title="拖动调整宽度"></div>
  <button class="catbtn" data-a="cats" title="引擎分组（点开可整组切换）">☰</button>
  <div class="q" id="q"></div>
  <div class="list" id="engs"></div>
  <div class="cats" id="cats"></div>
  <div class="foot">
    <button class="mode" data-a="mode" title="点击切换：本页刷新 / 新标签打开">本页</button>
    <button class="ic" data-a="flip" title="翻到另一边">⇄</button>
    <button class="ic" data-a="set" title="设置">⚙</button>
    <button class="ic" data-a="hide" title="收起（Alt+S 再唤出）">✕</button>
  </div>
</div>
<div class="ask" id="ask">
  <span class="askt">以后在这个站搜东西时，要自动出现聚合搜索吗？</span>
  <b id="askHost"></b>
  <label class="askchk" id="askEngRow" hidden title="把当前这个站的搜索地址记成一条引擎，以后可以直接在竖栏里选它">
    <input type="checkbox" id="askEng">
    <span>顺便做成搜索引擎<em id="askEngTip"></em></span>
  </label>
  <div class="row">
    <button class="btn sm pri" id="askAdd" data-a="askAdd">加入弹出列表</button>
    <button class="btn sm" data-a="askNo">不用</button>
  </div>
</div>
<div class="panel" id="panel">
  <div class="lbl"><span>显示范围</span><span class="tip" style="margin:0">手动唤出不受限制</span></div>
  <div class="row" style="margin-top:0" id="scopeRow">
    <button class="btn sm on" data-a="scope" data-v="ask" title="遇到没见过的站点先问一句，加入后才自动弹">新站点先问</button>
    <button class="btn sm" data-a="scope" data-v="all" title="任何检测到搜索词的网页都自动弹出">所有网页</button>
    <button class="btn sm" data-a="scope" data-v="rules" title="只弹名单内的站点，不问">仅名单内</button>
  </div>
  <div class="scopenote" id="scopeNote"></div>

  <div class="lbl" style="margin-top:10px"><span>弹出列表</span><span class="tip" style="margin:0">一行一个，支持 *.example.com</span></div>
  <textarea id="allowTa" spellcheck="false" placeholder="example.com"></textarea>
  <div class="lbl" style="margin-top:8px"><span>不默认弹出</span><span class="tip" style="margin:0">点过「不用」的站进这里；只挡自动弹出</span></div>
  <textarea id="denyTa" spellcheck="false" placeholder="mail.google.com"></textarea>
  <div class="tip" id="ruleHint"></div>

  <div class="lbl" style="margin-top:12px"><span>位置</span></div>
  <div class="row" style="margin-top:0" id="posRow">
    <button class="btn sm" data-a="pos" data-m="left">贴左</button>
    <button class="btn sm" data-a="pos" data-m="right">贴右</button>
    <button class="btn sm" data-a="pos" data-m="bottom">贴底</button>
    <button class="btn sm" data-a="pos" data-m="free">自由</button>
  </div>

  <div class="lbl" style="margin-top:12px"><span>宽度 <span id="wv">172px</span></span><span class="tip" style="margin:0">拖内侧边沿也行</span></div>
  <div class="row" style="margin-top:0"><input type="range" id="wr" min="120" max="420" step="10"></div>

  <div class="lbl" style="margin-top:12px"><span>布局预设</span><button class="btn sm" data-a="addpreset" title="把当前位置 + 宽度存成一个预设">＋ 存当前</button></div>
  <div class="row" style="margin-top:0" id="presets"></div>

  <div class="lbl" style="margin-top:12px"><span>引擎分组</span><button class="btn sm" data-a="addgroup" title="把当前引擎列表存成一组">＋ 存当前</button></div>
  <div class="bubs" id="groups"></div>

  <div class="lbl" style="margin-top:12px"><span>搜索引擎</span><span class="tip" style="margin:0;flex:1;text-align:right;min-width:0">名称 | URL，%s = 搜索词</span><button class="btn sm" data-a="engHere" title="把当前网页的搜索地址记成一条引擎，加进这个列表">＋ 当前页</button></div>
  <textarea id="ta" spellcheck="false" placeholder="百度 | https://www.baidu.com/s?wd=%s"></textarea>

  <div class="lbl" style="margin-top:12px"><span>快捷键</span><span class="tip" style="margin:0">点输入框后按组合键</span></div>
  <div class="row" style="margin-top:0"><input id="hk" readonly></div>

  <div class="lbl" style="margin-top:12px"><span>配置备份</span><span class="tip" style="margin:0">整份 / 布局 / 引擎</span></div>
  <div class="row" style="margin-top:0">
    <button class="btn sm" data-a="expCfg">导出整份</button>
    <button class="btn sm" data-a="expLayout">导出布局</button>
    <button class="btn sm" data-a="expEng">导出引擎</button>
    <button class="btn sm" data-a="impFile">导入文件</button>
    <input type="file" id="impFile" accept=".json,application/json" style="display:none">
  </div>
  <textarea id="io" spellcheck="false" placeholder="「导出」会把 JSON 放到这里；也可以粘贴别人的配置/模板，再点下面「写入」"></textarea>
  <div class="row" style="margin-top:6px">
    <button class="btn sm" data-a="writeCfg">写入配置</button>
    <button class="btn sm" data-a="writeLayout">写入布局</button>
    <button class="btn sm" data-a="writeEng">写入引擎</button>
  </div>

  <div class="row" style="margin-top:14px;justify-content:flex-end">
    <button class="btn" data-a="cancel">取消</button>
    <button class="btn pri" data-a="save">保存</button>
  </div>
  <div class="tip">拖住顶部搜索词可移动小窗，靠边吸附；吸附后要往反方向多拖一段才拽得动。点引擎=切换，中键 / Ctrl+点击=新标签。</div>
</div>
<div class="toast"></div>
`;

  /* ================= 挂载 ================= */
  // 挂到 <html> 而不是 <body>：有站点整块替换 body（SPA 水合 / 跳转壳 / document.write），
  // 挂在 body 上的节点会连根消失；body 上有 transform 时还会成为 position:fixed 的包含块，
  // 竖栏跟着 body 一起偏移（实测 body 平移 60/80，竖栏也偏 60/80）。
  const host = document.createElement('div');
  host.id = 'metasearch-host';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = HTML;
  try {
    if (typeof CSSStyleSheet === 'function' && root.adoptedStyleSheets !== undefined) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      root.adoptedStyleSheets = [sheet];
    } else throw new Error('no adoptedStyleSheets');
  } catch (e) {
    const st = document.createElement('style');
    st.textContent = CSS;
    root.prepend(st);
  }

  const $ = (s, r = root) => r.querySelector(s);
  const $$ = (s, r = root) => Array.from(r.querySelectorAll(s));

  // 页面清 DOM / 换 body / 重写 innerHTML 之后把宿主补回去（同一个节点，shadow 里的状态不丢）
  let remounts = [];
  let retryTimer = 0;
  let watchedBody = null;
  let mo = null;

  function watchBody() {
    if (!mo) return;
    const b = document.body;
    if (!b || b === watchedBody) return;
    try { if (watchedBody) mo.unobserve(watchedBody); } catch (e) {}
    watchedBody = b;
    try { mo.observe(b, { childList: true }); } catch (e) {}
  }

  function ensureMounted() {
    const p = document.documentElement || document.body;
    if (!p) return false;
    watchBody();
    if (host.isConnected && host.parentNode === p) return false;
    // 1 秒内最多补 5 次，别跟清 DOM 的页面拉锯；超了也要过一会儿再试，不能就此放弃
    const now = Date.now();
    remounts = remounts.filter(t => now - t < 1000);
    if (remounts.length >= 5) {
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => ensureMounted(), 700);
      return false;
    }
    remounts.push(now);
    p.appendChild(host);
    return true;
  }

  ensureMounted();
  try {
    mo = new MutationObserver(() => ensureMounted());
    mo.observe(document.documentElement, { childList: true });
    watchBody();
  } catch (e) { mo = null; }

  let cfg = load();
  let dismissed = false;
  let lastQ = '';
  let toastTimer = 0;
  let drag = null;
  let grip = null;
  let popEngines = false;   // 换分组后让竖栏里的引擎逐个弹入

  /* ================= 工具 ================= */
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const buildUrl = (tpl, q) => tpl.replace(/%s/g, encodeURIComponent(q));
  const hostOf = u => { try { return new URL(u.replace(/%s/g, '')).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
  const hkText = s => s.split('+').map(p => p ? p[0].toUpperCase() + p.slice(1) : p).join('+');
  const hue = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const px = (el, k) => parseFloat(el.style[k]) || 0;

  /* ================= 显示范围：判定（纯函数） =================
     只认域名，不做正则；不含点号的写法直接丢弃 —— "com" 一条手误就能全站放行。
     `*.a.com` = 含主域 + 所有子域；中文域名先转 punycode 再比，否则和 location.hostname 永远对不上。 */
  function normRule(text) {
    let s = String(text == null ? '' : text).trim().toLowerCase();
    if (!s || s[0] === '#') return '';
    const cut = s.search(/[\s#]/);            // 行尾注释 / 空格后的说明一律丢掉
    if (cut > -1) s = s.slice(0, cut);
    if (!s) return '';

    let wild = false;
    s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');   // 去协议
    s = s.replace(/^\/+/, '');
    const slash = s.indexOf('/');
    if (slash > -1) s = s.slice(0, slash);          // 去路径
    s = s.replace(/:\d+$/, '');                     // 去端口
    s = s.replace(/^www\./, '').replace(/\.+$/, '');
    if (!s) return '';

    if (/^\*\./.test(s)) { wild = true; s = s.slice(2); }   // 通配前缀要在去协议之后判
    s = s.replace(/\.+$/, '');
    if (!s) return '';

    if (/[^\x00-\x7f]/.test(s)) {
      try { s = new URL('http://' + s).hostname; } catch (e) { return ''; }
    }
    if (!/^[a-z0-9.-]+$/.test(s)) return '';
    if (s[0] === '.' || s.includes('..')) return '';
    if (!s.includes('.') && s !== 'localhost') return '';
    return (wild ? '*.' : '') + s;
  }

  function cleanRules(list) {
    const out = [], seen = new Set();
    (Array.isArray(list) ? list : []).forEach(x => {
      const r = normRule(x);
      if (r && !seen.has(r)) { seen.add(r); out.push(r); }
    });
    return out.slice(0, 200);
  }

  // 只认点边界：a.com 不该匹配 nota.com
  function matchHost(host, rule) {
    const h = String(host || '').toLowerCase().replace(/^www\./, '').replace(/\.+$/, '');
    if (!h || !rule) return false;
    if (rule.slice(0, 2) === '*.') {
      const base = rule.slice(2);
      return h === base || h.endsWith('.' + base);
    }
    return h === rule || h.endsWith('.' + rule);
  }

  function hitAny(list, host) {
    if (!Array.isArray(list)) return false;
    for (let i = 0; i < list.length; i++) if (list[i] && matchHost(host, list[i])) return true;
    return false;
  }

  // 自动弹出该给什么反应：'show' 出竖栏 / 'ask' 只问一句 / 'hide' 什么都不出
  function scopeDecide(opt) {
    const o = opt || {};
    const host = String(o.host || '').toLowerCase().replace(/^www\./, '');
    const scope = o.scope === 'rules' || o.scope === 'all' ? o.scope : 'ask';
    if (!host) return scope === 'all' ? 'show' : 'hide';      // file:// 之类没有域名
    if (hitAny(o.deny, host)) return 'hide';                  // 黑名单先判
    if (scope === 'all') return 'show';
    if (hitAny(o.allow, host) || hitAny(o.engineHosts, host)) return 'show';
    return scope === 'ask' ? 'ask' : 'hide';
  }

  /* ================= 「顺便做成搜索引擎」的推导（纯函数） ================= */
  const GUESS_DROP = ['p', 'page', 'pn', 'paged', 'start', 'offset', 'begin', 'num', 'count', 'rows'];
  const HOLE = '__MSQ__';   // URLSearchParams 会编码 %，但不动下划线

  function guessHole(u, key) {
    const sp = new URLSearchParams(u.search);
    sp.set(key, HOLE);
    for (const d of GUESS_DROP) if (d !== key) sp.delete(d);
    u.search = sp.toString();
    return u.toString().replace(HOLE, '%s');
  }

  // 地址栏里已经带着搜索词：把承载它的那个参数换成 %s，其余参数保留
  function guessFromUrl(href, q) {
    q = String(q || '').trim();
    if (!href || !q) return '';
    let u;
    try { u = new URL(href); } catch (e) { return ''; }
    if (!/^https?:$/.test(u.protocol)) return '';

    for (const k of PKEYS) if ((u.searchParams.get(k) || '') === q) return guessHole(u, k);

    const i = u.hash.indexOf('?');     // SPA 把参数放在 hash 里
    if (i > -1) {
      const prefix = u.hash.slice(0, i);
      const sp = new URLSearchParams(u.hash.slice(i + 1));
      for (const k of PKEYS) {
        if ((sp.get(k) || '') !== q) continue;
        sp.set(k, HOLE);
        for (const d of GUESS_DROP) if (d !== k) sp.delete(d);
        u.hash = prefix + '?' + sp.toString();
        return u.toString().replace(HOLE, '%s');
      }
    }
    return '';
  }

  // 页面上的 GET 搜索表单：action + 字段名拼模板
  function guessFromForm(action, method, field, base) {
    const m = String(method || 'get').toLowerCase();
    if (m !== 'get' && m !== '') return '';
    const f = String(field || '').trim();
    if (!f) return '';
    let u;
    try { u = new URL(String(action || '').trim() || String(base || ''), base || undefined); } catch (e) { return ''; }
    if (!/^https?:$/.test(u.protocol)) return '';
    const sp = new URLSearchParams(u.search);
    sp.set(f, HOLE);
    u.search = sp.toString();
    u.hash = '';
    return u.toString().replace(HOLE, '%s');
  }

  // 往引擎表里塞一条：同址不重复加，同名不同址补序号
  function addEngineItem(list, item) {
    const arr = (Array.isArray(list) ? list : []).map(e => ({ name: String(e && e.name || ''), url: String(e && e.url || '') }));
    const url = String(item && item.url || '');
    if (!url) return { added: false, list: arr, name: '' };
    if (arr.some(e => e.url === url)) return { added: false, list: arr, name: '' };
    const base = String(item.name || '').trim() || '当前站点';
    const used = new Set(arr.map(e => e.name));
    let name = base, n = 2;
    while (used.has(name)) name = base + ' ' + n++;
    arr.push({ name, url });
    return { added: true, list: arr, name };
  }

  function hostTaken(list, href) {
    let host = '';
    try { host = new URL(String(href || '').replace(/%s/g, '')).hostname.replace(/^www\./, ''); } catch (e) { return false; }
    if (!host) return false;
    return (Array.isArray(list) ? list : []).some(e => hostOf(String(e && e.url || '')) === host);
  }

  // 白名单里的「引擎域名」：当前引擎 + 各分组的域名并集。改引擎表就等于改白名单。
  function engineHosts() {
    if (hostCache) return hostCache;
    const set = new Set();
    const add = list => (Array.isArray(list) ? list : []).forEach(e => {
      const h = hostOf(String(e && e.url || ''));
      if (h) set.add(h);
    });
    add(cfg.engines);
    (cfg.groups || []).forEach(g => add(g && g.engines));
    hostCache = Array.from(set);
    return hostCache;
  }

  function parseHotkey(s) {
    const p = String(s || '').toLowerCase().split('+').map(x => x.trim()).filter(Boolean);
    return {
      key: p.length > 1 ? p[p.length - 1] : '',
      alt: p.includes('alt'), ctrl: p.includes('ctrl'),
      shift: p.includes('shift'), meta: p.includes('meta'),
    };
  }

  function toast(msg) {
    const el = $('.toast');
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), 2200);
  }

  /* ================= 认搜索词 =================
     优先级：正在输入的搜索框 > URL 查询参数 > 页面上的搜索框 > 选中文字 */
  // s / text / key / k / _nkw 是 WordPress、Yandex、不少 CMS 和电商的写法，少一个就有一个站点点了没反应
  const PKEYS = ['q', 'wd', 'keyword', 'query', 'search_query', 'kw', 'word', 'search',
    's', 'text', 'key', 'k', '_nkw', 'searchword', 'searchtext'];
  const NAME_RE = /^(q|wd|query|keyword|kw|word|search|s|key|_nkw|searchword|searchtext)$/i;
  const badQ = s => !s || s.length > 200 || /^\d{1,4}$/.test(s);

  function isSearchBox(el) {
    if (!el || el.tagName !== 'INPUT') return false;
    const t = (el.type || 'text').toLowerCase();
    if (t !== 'search' && t !== 'text') return false;
    return t === 'search'
      || NAME_RE.test(el.name || '')
      || /搜索|检索|search/i.test((el.placeholder || '') + (el.id || '') + (el.getAttribute('class') || ''));
  }

  // shadow root 里的元素 querySelector 穿不过去，只能在直查不到时递归下去。
  // 一次收集所有 input 再判断，不按选择器逐个遍历（那样每条都要走一遍全文档）。
  function deepInputs(budget) {
    const out = [];
    const roots = [document];
    let seen = 0;
    const cap = budget || 2000;
    while (roots.length && seen < cap) {
      const r = roots.shift();
      try { for (const el of r.querySelectorAll('input')) { out.push(el); seen++; } } catch (e) {}
      let nodes = [];
      try { nodes = r.querySelectorAll('*'); } catch (e) { continue; }
      for (const el of nodes) {
        if (++seen > cap) break;
        if (el.shadowRoot) roots.push(el.shadowRoot);
      }
    }
    return out;
  }

  function fromUrl() {
    const pools = [location.search];
    const i = location.hash.indexOf('?');
    if (i > -1) pools.push(location.hash.slice(i));
    for (const p of pools) {
      let sp;
      try { sp = new URLSearchParams(p); } catch (e) { continue; }
      const low = new Map();
      for (const [k, v] of sp) {
        const lk = k.toLowerCase();
        if (!low.has(lk)) low.set(lk, v);
      }
      for (const k of PKEYS) {
        const v = (low.get(k) || '').trim();
        if (!badQ(v)) return v;
      }
    }
    return '';
  }

  // 选择器要和 PKEYS / isSearchBox 的词表一致：曾经缺 kw/word/search，
  // 服务端把值渲染好的 input[name=kw] 两边都进不去，页面明明有词却不弹。
  const INPUT_SEL = ['input[type=search]', 'input[name=q]', 'input[name=wd]', 'input[name=query]',
    'input[name=keyword]', 'input[name=kw]', 'input[name=word]', 'input[name=search]',
    'input[name=s]', 'input[name=key]', 'input[name=_nkw]', 'input[name=searchword]',
    'input[name=searchtext]', '#kw', '#q', 'input[placeholder*="搜索"]', 'input[placeholder*="search" i]'];

  const usable = el => !!(el && el.value && el.value.trim() && isSearchBox(el));

  function fromInput() {
    const ae = document.activeElement;
    if (usable(ae)) return ae.value.trim();
    for (const s of INPUT_SEL) {
      let el;
      try { el = document.querySelector(s); } catch (e) { continue; }
      if (usable(el)) return el.value.trim();
    }
    // 直查不到才付全量遍历的代价：搜索框藏在 shadow root 里的站点
    const hit = deepInputs(2000).find(usable);
    if (hit) return hit.value.trim();
    return '';
  }

  function detect() {
    const q = fromInput() || fromUrl();
    if (q) return q;
    const sel = String(window.getSelection ? window.getSelection() : '').trim();
    return sel && sel.length <= 80 ? sel : '';
  }

  /* ================= 位置：贴边 / 自由 + 吸附 + 宽度 ================= */
  const M = 10;       // 离屏幕边缘的间距
  const DETACH = 26;  // 吸附状态下要往反方向多拖这么多像素才脱离
  const SNAP = 44;    // 松手时离边缘小于这个距离就吸过去
  const MIN_W = 120, MAX_W = 420;

  function railSize() {
    const el = $('#bar');
    return { w: el.offsetWidth || cfg.w || 172, h: el.offsetHeight || 320 };
  }

  function applyPos() {
    const el = $('#bar');
    if (!el.classList.contains('on')) return;
    el.style.width = cfg.w + 'px';
    el.classList.toggle('dock-left', cfg.pos.m === 'left');
    const { w, h } = railSize();
    const vw = window.innerWidth || 1024, vh = window.innerHeight || 768;
    const ax = Math.max(0, vw - w - 2 * M), ay = Math.max(0, vh - h - 2 * M);
    const p = cfg.pos;
    let left, top;
    if (p.m === 'right') { left = vw - w - M; top = M + p.y * ay; }
    else if (p.m === 'left') { left = M; top = M + p.y * ay; }
    else if (p.m === 'bottom') { left = M + p.x * ax; top = vh - h - M; }
    else { left = M + p.x * ax; top = M + p.y * ay; }
    el.style.left = Math.round(clamp(left, M, Math.max(M, vw - w - M))) + 'px';
    el.style.top = Math.round(clamp(top, M, Math.max(M, vh - h - M))) + 'px';
  }

  // 把当前 left/top 折算回比例并存盘（换分辨率后才不会跑偏）
  function commitGeom(m) {
    const el = $('#bar');
    const { w, h } = railSize();
    const vw = window.innerWidth || 1024, vh = window.innerHeight || 768;
    const ax = Math.max(1, vw - w - 2 * M), ay = Math.max(1, vh - h - 2 * M);
    const left = px(el, 'left'), top = px(el, 'top');
    cfg.pos = { m: m || cfg.pos.m, x: clamp((left - M) / ax, 0, 1), y: clamp((top - M) / ay, 0, 1) };
    save(cfg);
    settle();
  }

  function setWidth(v, persist) {
    const vw = window.innerWidth || 1024;
    const cap = Math.max(MIN_W, Math.min(MAX_W, vw - 2 * M));
    cfg.w = Math.round(clamp(Number(v) || 172, MIN_W, cap));
    $('#bar').style.width = cfg.w + 'px';
    $('#wv').textContent = cfg.w + 'px';
    $('#wr').value = cfg.w;
    if (persist !== false) save(cfg);
    commitGeom(cfg.pos.m);
    placePanel();
  }

  // 设置面板贴着竖栏放，放不下就换边
  function placePanel() {
    const panel = $('#panel'), rail = $('#bar');
    const { w } = railSize();
    const pw = panel.offsetWidth || 400, ph = panel.offsetHeight || 340;
    const rl = px(rail, 'left'), rt = px(rail, 'top');
    let left = rl - pw - 10;
    if (left < 8) left = rl + w + 10;
    if (left + pw > window.innerWidth - 8) left = Math.max(8, window.innerWidth - pw - 8);
    const top = clamp(rt, 8, Math.max(8, window.innerHeight - ph - 8));
    panel.style.left = Math.round(left) + 'px';
    panel.style.top = Math.round(top) + 'px';
  }

  function settle() {
    $('#bar').classList.add('snap');
    applyPos();
  }

  /* ---- 拖拽：吸附态有「阻力」，多拖一段才脱离 ---- */
  function onDown(e) {
    if (e.button) return;
    if (e.target.closest('[data-grip],a,button,input,textarea')) return;
    const el = $('#bar');
    const l = px(el, 'left'), t = px(el, 'top');
    drag = {
      offX: e.clientX - l, offY: e.clientY - t,
      sx: e.clientX, sy: e.clientY,
      m: cfg.pos.m, stuck: cfg.pos.m !== 'free',
      baseLeft: l, baseTop: t,
    };
    el.classList.remove('snap');
    el.classList.add('drag');
    try { el.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
    e.stopPropagation();
  }

  function onMove(e) {
    if (!drag) return;
    e.stopPropagation();
    const el = $('#bar');
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;

    if (drag.stuck) {
      // out = 朝「离开吸附边」的方向走了多少像素
      const out = drag.m === 'right' ? -dx : drag.m === 'left' ? dx : -dy;
      if (out < DETACH) {
        // 没到阈值：离开方向只做阻尼位移（橡皮筋感），沿边方向可以滑动
        const k = 0.14;
        if (drag.m === 'bottom') {
          el.style.left = Math.round(drag.baseLeft + dx) + 'px';
          el.style.top = Math.round(drag.baseTop + Math.min(0, dy) * k) + 'px';
        } else {
          const ddx = drag.m === 'right' ? Math.min(0, dx) : Math.max(0, dx);
          el.style.left = Math.round(drag.baseLeft + ddx * k) + 'px';
          el.style.top = Math.round(drag.baseTop + dy) + 'px';
        }
        return;
      }
      // 够远了：脱离吸附，从现在的位置接着跟手
      drag.stuck = false;
      drag.offX = e.clientX - px(el, 'left');
      drag.offY = e.clientY - px(el, 'top');
    }

    el.style.left = Math.round(e.clientX - drag.offX) + 'px';
    el.style.top = Math.round(e.clientY - drag.offY) + 'px';
  }

  function onUp() {
    if (!drag) return;
    $('#bar').classList.remove('drag');

    const { w, h } = railSize();
    const vw = window.innerWidth || 1024, vh = window.innerHeight || 768;
    const left = px($('#bar'), 'left'), top = px($('#bar'), 'top');
    const d = { l: left, r: vw - (left + w), b: vh - (top + h) };
    const min = Math.min(d.l, d.r, d.b);
    const m = min <= SNAP ? (min === d.l ? 'left' : min === d.r ? 'right' : 'bottom') : 'free';

    drag = null;
    commitGeom(m);
  }

  /* ---- 宽度：拖内侧边沿 ---- */
  function onGripDown(e) {
    if (e.button) return;
    const el = $('#bar');
    grip = { sx: e.clientX, w0: railSize().w, l0: px(el, 'left'), m: cfg.pos.m };
    el.classList.remove('snap');
    el.classList.add('drag');
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
    e.stopPropagation();
  }

  function onGripMove(e) {
    if (!grip) return;
    const el = $('#bar');
    const vw = window.innerWidth || 1024;
    const cap = Math.max(MIN_W, Math.min(MAX_W, vw - 2 * M));
    const dx = e.clientX - grip.sx;
    const w = Math.round(clamp(grip.m === 'left' ? grip.w0 + dx : grip.w0 - dx, MIN_W, cap));
    el.style.width = w + 'px';
    // 贴左时右边沿在动；其余情况锁住右边沿、左边沿跟着指针走（面板不会整体位移）
    el.style.left = Math.round(grip.m === 'left' ? grip.l0 : grip.l0 + (grip.w0 - w)) + 'px';
    $('#wv').textContent = w + 'px';
    $('#wr').value = w;
    e.preventDefault();
    e.stopPropagation();
  }

  function onGripUp() {
    if (!grip) return;
    $('#bar').classList.remove('drag');
    cfg.w = Math.round(parseFloat($('#bar').style.width) || cfg.w);
    grip = null;
    save(cfg);
    commitGeom(cfg.pos.m);
    placePanel();
  }

  /* ================= 渲染 ================= */
  function syncHk() {
    $('#hk').value = hkText(cfg.hotkey);
    $('#hk').dataset.v = cfg.hotkey;
  }

  function renderBar(q) {
    lastQ = q;
    $('#q').innerHTML = `“<b>${esc(q.length > 40 ? q.slice(0, 40) + '…' : q)}</b>”`;
    $('.mode').textContent = cfg.openNew ? '新窗' : '本页';
    const here = location.hostname.replace(/^www\./, '');
    const tgt = cfg.openNew ? ' target="_blank" rel="noopener noreferrer"' : '';
    const pop = popEngines;
    popEngines = false;
    $('#engs').innerHTML = cfg.engines.map((e, i) => {
      const cls = pop ? ' eng pop' : '';
      const sty = pop ? ` style="animation-delay:${Math.min(i * 26, 260)}ms"` : '';
      const dot = `<i class="dot" style="background:hsl(${hue(e.name)} 72% 62%)"></i>`;
      if (hostOf(e.url) === here) return `<span class="eng cur${cls}"${sty} title="当前引擎">${dot}${esc(e.name)}</span>`;
      return `<a class="eng${cls}"${sty} href="${esc(buildUrl(e.url, q))}"${tgt} title="${esc(e.url)}">${dot}${esc(e.name)}</a>`;
    }).join('');
  }


  /* ---- 陌生站点的询问条：只问一句，不挡路 ---- */
  // 它是"竖栏的替代品"：同一角、同一种位置设置，只是更窄、只有两个动作。
  function placeAsk() {
    const el = $('#ask');
    if (!el.classList.contains('on')) return;
    const w = el.offsetWidth || 232, h = el.offsetHeight || 120;
    const vw = window.innerWidth || 1024, vh = window.innerHeight || 768;
    const ax = Math.max(0, vw - w - 2 * M), ay = Math.max(0, vh - h - 2 * M);
    const p = cfg.pos;
    let left, top;
    if (p.m === 'right') { left = vw - w - M; top = M + p.y * ay; }
    else if (p.m === 'left') { left = M; top = M + p.y * ay; }
    else if (p.m === 'bottom') { left = M + p.x * ax; top = vh - h - M; }
    else { left = M + p.x * ax; top = M + p.y * ay; }
    el.style.left = Math.round(clamp(left, M, Math.max(M, vw - w - M))) + 'px';
    el.style.top = Math.round(clamp(top, M, Math.max(M, vh - h - M))) + 'px';
  }

  // 两个来源：地址栏里正带着搜索词 → 那一个参数换成 %s；页面上的 GET 搜索表单 → action?name=%s
  function findSearchForm() {
    const pick = el => {
      const form = el.form;
      if (!form) return null;
      const field = el.name || el.id;
      if (!field) return null;
      if (String(form.method || 'get').toLowerCase() === 'post') return null;
      return { action: form.getAttribute('action') || '', method: 'get', field: field };
    };
    for (const sel of INPUT_SEL) {
      let els;
      try { els = document.querySelectorAll(sel); } catch (e) { continue; }
      for (const el of els) { const r = pick(el); if (r) return r; }
    }
    for (const el of deepInputs(2000)) { const r = pick(el); if (r) return r; }
    return null;
  }

  function siteName() {
    const host = location.hostname.replace(/^www\./, '');
    const q = detect();
    let t = String(document.title || '').split(/[|｜\-–—_·:：]/)[0].trim();
    if (!t || t.length > 16 || (q && t.includes(q))) t = host;   // 标题被搜索词污染了就用域名
    return t || host || '当前站点';
  }

  // 认不出来返回 null（不是空串）——调用方据此决定这个选项要不要露出来
  function guessEngine() {
    const q = detect();
    if (q) {
      const url = guessFromUrl(location.href, q);
      if (url) return { name: siteName(), url: url, via: 'url' };
    }
    const f = findSearchForm();
    if (f) {
      const url = guessFromForm(f.action, f.method, f.field, location.href);
      if (url) return { name: siteName(), url: url, via: 'form' };
    }
    return null;
  }

  // 卡片窄，模板只显示能一眼认出来的部分
  const shortUrl = u => String(u || '').replace(/^https?:\/\//i, '').replace(/^www\./, '').slice(0, 64);

  function syncAskBtn() {
    const box = $('#askEng'), row = $('#askEngRow'), btn = $('#askAdd');
    if (!box || !row || !btn) return;
    const on = !row.hidden && box.checked;
    btn.textContent = on ? '加入并做成引擎' : '加入弹出列表';
  }

  function showAsk() {
    const host = location.hostname.replace(/^www\./, '');
    if (!host) return;                    // file:// 之类没有域名，问了也没东西可加
    const el = $('#ask');
    $('#askHost').textContent = host;

    // 推不出搜索地址就别摆一个点了没用的勾选框
    const g = guessEngine();
    const row = $('#askEngRow'), box = $('#askEng');
    box.checked = false;
    if (g) {
      const taken = hostTaken(cfg.engines, g.url);
      box.checked = !taken;               // 已经有了就默认不勾，但仍可手动勾（想加别的路径）
      $('#askEngTip').textContent = (taken ? '引擎表里已有：' : '') + shortUrl(g.url);
      row.title = taken ? '这个站的搜索地址已经在引擎表里了' : '把这条加进引擎表，以后能直接在竖栏里选它';
      row.hidden = false;
    } else {
      row.hidden = true;
    }
    syncAskBtn();

    el.classList.add('on');
    placeAsk();
    // 刚加 .on 那一帧量到的宽度可能是旧值（甚至 0），下一帧再纠一次位置。
    // jsdom / 老环境没有 rAF，退回 setTimeout —— 反正只是"稍后再量一次"。
    (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn => setTimeout(fn, 0)))(placeAsk);
  }

  function hideAsk() {
    const el = $('#ask');
    if (el) el.classList.remove('on');
  }

  const askEngBox = $('#askEng');
  if (askEngBox) askEngBox.addEventListener('change', syncAskBtn);

  /* ---- 面板里的「显示范围」 ---- */
  function renderScope() {
    $$('#scopeRow .btn').forEach(b => b.classList.toggle('on', b.dataset.v === cfg.scope));
    $('#scopeNote').textContent = cfg.scope === 'rules'
      ? '只弹「弹出列表」里的站点，陌生站不问也不弹。'
      : cfg.scope === 'ask'
        ? '陌生站点第一次出现时只问一句，点「加入」才进「弹出列表」并自动弹。'
        : '任何检测到搜索词的网页都自动弹，除「不默认弹出」里列出的站点。';
    $('#ruleHint').textContent = '引擎与分组里共 ' + engineHosts().length + ' 个站点自动放行；规则只认域名，不认路径。';
  }

  // 面板里整份改写名单（用户在框里删掉一行就该真的删掉）
  function commitRules(id, kind) {
    const next = editRules(kind === 'allow' ? KEY_ALLOW : KEY_DENY,
      () => String($(id).value || '').split('\n'));
    $(id).value = next.join('\n');   // 回写成归一化后的样子，顺手把写错的清掉
    renderScope();
    refresh();
    return next.length;
  }

  // 自动弹出该给什么反应。手动唤出（快捷键 / 菜单命令）不走这里。
  function scopeVerdict() {
    return scopeDecide({
      host: location.hostname,
      scope: cfg.scope,
      allow: allow,
      deny: deny,
      engineHosts: engineHosts(),
    });
  }

  // force = 手动唤出，压过所有名单（含黑名单）；缺省则按 show / ask / hide 三态走。
  function refresh(force) {
    ensureMounted();   // 页面可能把宿主清掉了（换 body / 重写 innerHTML），先补回来再渲染
    const q = detect();
    renderCats();   // 分组气泡跟配置走，与有没有搜索词无关
    hideAsk();
    if (!q) { lastQ = ''; $('#bar').classList.remove('on'); return; }

    const v = force ? 'show' : scopeVerdict();
    if (v !== 'show') {
      lastQ = '';
      $('#bar').classList.remove('on');
      if (v === 'ask') showAsk();
      return;
    }

    renderBar(q);
    if (dismissed) return;
    $('#bar').classList.add('on');
    applyPos();
    if ($('#panel').classList.contains('on')) placePanel();
  }

  /* ================= 设置 ================= */
  function serialize(list) {
    return list.map(e => `${e.name} | ${e.url}`).join('\n');
  }

  function parseEngines(text) {
    const out = [];
    text.split('\n').forEach(line => {
      line = line.trim();
      if (!line || line[0] === '#') return;
      const i = line.indexOf('|');
      let name = i > -1 ? line.slice(0, i).trim() : '';
      const url = (i > -1 ? line.slice(i + 1) : line).trim();
      if (!url || !/^https?:\/\//i.test(url)) return;
      if (!name) name = hostOf(url) || '未命名';
      out.push({ name, url });
    });
    return out;
  }

  function markPos() {
    $$('#posRow .btn').forEach(b => b.classList.toggle('on', b.dataset.m === cfg.pos.m));
  }

  /* ---- 布局预设 ---- */
  const sameGeom = p => p.m === cfg.pos.m && p.w === cfg.w
    && Math.abs(p.x - cfg.pos.x) < 0.005 && Math.abs(p.y - cfg.pos.y) < 0.005;

  function renderPresets() {
    const box = $('#presets');
    if (!cfg.presets.length) {
      box.innerHTML = '<span class="tip" style="margin:0">还没有预设，点右上「＋ 存当前」存一个</span>';
      return;
    }
    box.innerHTML = cfg.presets.map((p, i) =>
      `<span class="pill${sameGeom(p) ? ' on' : ''}" title="${PNAME[p.m]} · ${p.w}px">` +
      `<b data-a="preset" data-i="${i}">${esc(p.name)}</b>` +
      `<i data-a="delpreset" data-i="${i}" title="删除这个预设">✕</i></span>`).join('');
  }

  function applyPreset(i) {
    const p = cfg.presets[i];
    if (!p) return;
    cfg.pos = { m: p.m, x: p.x, y: p.y };
    cfg.w = p.w;
    save(cfg);
    $('#wv').textContent = cfg.w + 'px';
    $('#wr').value = cfg.w;
    settle();
    markPos();
    renderPresets();
    placePanel();
  }

  function addPreset() {
    if (cfg.presets.length >= 8) return toast('预设最多 8 个');
    if (cfg.presets.some(sameGeom)) return toast('这个布局已经存过了');
    cfg.presets.push({ name: `${PNAME[cfg.pos.m]}·${cfg.w}`, m: cfg.pos.m, x: cfg.pos.x, y: cfg.pos.y, w: cfg.w });
    save(cfg);
    renderPresets();
    toast('已存为预设');
  }

  function delPreset(i) {
    if (!cfg.presets[i]) return;
    cfg.presets.splice(i, 1);
    save(cfg);
    renderPresets();
    toast('已删除预设');
  }

  /* ---- 引擎分组（按用途成套换引擎，气泡点一下就换）---- */
  const sameEngines = g => g.engines.length === cfg.engines.length
    && g.engines.every((e, i) => e.name === cfg.engines[i].name && e.url === cfg.engines[i].url);

  function renderGroups() {
    const box = $('#groups');
    if (!cfg.groups.length) {
      box.innerHTML = '<span class="tip" style="margin:0">还没有分组，点右上「＋ 存当前」把现在的引擎存成一组</span>';
      return;
    }
    box.innerHTML = cfg.groups.map((g, i) =>
      `<span class="bub${sameEngines(g) ? ' on' : ''}" data-a="group" data-i="${i}" title="${esc(g.name)}：${g.engines.length} 个引擎，点一下整套切换">` +
      `<b data-a="group" data-i="${i}">${esc(g.name)}</b>` +
      `<i class="n">${g.engines.length}</i>` +
      `<i class="pen" data-a="rname" data-i="${i}" title="重命名">✎</i>` +
      `<i class="x" data-a="delgroup" data-i="${i}" title="删除这组">✕</i></span>`).join('');
  }

  // 气泡“弹一下”：先移除类、强制重排，动画才能重播
  function popBubble(i) {
    const el = $$('#groups .bub')[i];
    if (!el) return;
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
    setTimeout(() => el.classList.remove('pop'), 470);
  }

  function applyGroup(i) {
    const g = cfg.groups[i];
    if (!g) return;
    cfg.engines = JSON.parse(JSON.stringify(g.engines));
    save(cfg);
    $('#ta').value = serialize(cfg.engines);
    renderGroups();
    renderCats();
    popEngines = true;   // 竖栏里的引擎逐个弹入
    refresh();           // 注意：refresh 里还会再 renderCats 一次，所以弹出动画必须放在它后面
    popBubble(i);
    popCat(i);
    if ($('#panel').classList.contains('on')) placePanel();
    toast(`已切到「${g.name}」· ${cfg.engines.length} 个引擎`);
  }

  // 用属性判断而不是 isContentEditable：后者在部分环境（jsdom）里未实现
  const isEditing = el => !!el && el.getAttribute && el.getAttribute('contenteditable') === 'true';

  function renameGroup(i, b) {
    if (!cfg.groups[i] || !b || isEditing(b)) return;
    const old = cfg.groups[i].name;
    b.setAttribute('contenteditable', 'true');
    b.focus();
    try {
      const r = document.createRange();
      r.selectNodeContents(b);
      const s = window.getSelection();
      s.removeAllRanges();
      s.addRange(r);
    } catch (e) {}
    const done = () => {
      if (!isEditing(b)) return;
      b.setAttribute('contenteditable', 'false');
      if (!cfg.groups[i]) return;   // 改名期间那组被删了，别再往空气上写
      const v = b.textContent.replace(/\s+/g, ' ').trim().slice(0, 12);
      cfg.groups[i].name = v || old;
      b.textContent = cfg.groups[i].name;
      save(cfg);
      renderCats();
      // 这里不重绘整排：一旦重绘，刚被点到的其它气泡会被换掉，紧接着的 click 就丢了
    };
    b.addEventListener('blur', done, { once: true });
    b.addEventListener('keydown', ev => {
      if (ev.key === 'Enter') { ev.preventDefault(); b.blur(); }
      else if (ev.key === 'Escape') { ev.preventDefault(); b.textContent = old; b.blur(); }
      ev.stopPropagation();
    });
  }

  function addGroup() {
    if (cfg.groups.length >= 10) return toast('分组最多 10 组');
    if (cfg.groups.some(sameEngines)) return toast('当前引擎列表已经存过了');
    const used = new Set(cfg.groups.map(g => g.name));
    let n = 1;
    while (used.has(`自定义 ${n}`)) n++;
    cfg.groups.push({ name: `自定义 ${n}`, engines: JSON.parse(JSON.stringify(cfg.engines)) });
    save(cfg);
    renderGroups();
    renderCats();
    popBubble(cfg.groups.length - 1);
    const b = $$('#groups .bub b')[cfg.groups.length - 1];
    if (b) renameGroup(cfg.groups.length - 1, b);
  }

  function delGroup(i) {
    if (!cfg.groups[i]) return;
    const name = cfg.groups[i].name;
    cfg.groups.splice(i, 1);
    if (!cfg.groups.length) cfg.cats = false;   // 一组不剩就把展开状态也收掉
    save(cfg);
    renderGroups();
    renderCats();
    toast(`已删除分组「${name}」`);
  }

  /* ---- 竖栏里的分组快捷切换 ---- */
  function renderCats() {
    const box = $('#cats');
    box.innerHTML = cfg.groups.map((g, i) =>
      `<button class="cat${sameEngines(g) ? ' on' : ''}" data-a="cat" data-i="${i}" ` +
      `title="${esc(g.name)}：${g.engines.length} 个引擎">${esc(g.name)}</button>`).join('');
    box.classList.toggle('on', !!cfg.cats && cfg.groups.length > 0);
    $('.catbtn').classList.toggle('on', !!cfg.cats);
  }

  function toggleCats() {
    if (!cfg.cats && !cfg.groups.length) return toast('还没有分组：⚙ 里「引擎分组」可以存一组');
    cfg.cats = !cfg.cats;
    save(cfg);
    renderCats();
    applyPos();
  }

  function popCat(i) {
    const el = $$('#cats .cat')[i];
    if (!el) return;
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
    setTimeout(() => el.classList.remove('pop'), 420);
  }

  /* ---- 导出 / 写入 ---- */
  function downloadJson(name, text) {
    try {
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (e) { /* 环境不支持下载时，内容已经放进文本框了 */ }
  }

  function exportCfg() {
    const json = JSON.stringify({
      kind: 'config', v: 4, hotkey: cfg.hotkey, openNew: cfg.openNew, cats: cfg.cats, w: cfg.w,
      pos: cfg.pos, presets: cfg.presets, groups: cfg.groups, engines: cfg.engines,
      scope: cfg.scope, scopeAsked: cfg.scopeAsked, allow: allow, deny: deny,
    }, null, 2);
    $('#io').value = json;
    downloadJson('metasearch-config.json', json);
    toast(`已导出整份：${cfg.engines.length} 引擎 / ${cfg.presets.length} 布局 / ${cfg.groups.length} 引擎分组`);
  }

  function exportLayout() {
    const json = JSON.stringify({ kind: 'layout', presets: cfg.presets }, null, 2);
    $('#io').value = json;
    downloadJson('metasearch-layout.json', json);
    toast(`已导出 ${cfg.presets.length} 个布局预设`);
  }

  function exportEngines() {
    const json = JSON.stringify({ kind: 'engines', engines: cfg.engines, groups: cfg.groups }, null, 2);
    $('#io').value = json;
    downloadJson('metasearch-engines.json', json);
    toast(`已导出 ${cfg.engines.length} 个引擎 + ${cfg.groups.length} 组预设`);
  }

  function writeConfig(o) {
    if (!o || !Array.isArray(o.engines)) return toast('这份 JSON 里没有 engines 数组');
    // 合并而不是整体替换：导入的配置未必带 scope/pos 这些字段，
    // 直接丢给 normalize 会被补成默认值 —— 那等于"导入一份引擎表，顺手把显示范围重置了"。
    cfg = normalize(Object.assign({}, cfg, o));
    save(cfg);
    // 名单单独存：整份覆盖（导入就是要覆盖），也顺手把缺字段的旧配置补齐
    if (Array.isArray(o.allow) || Array.isArray(o.deny)) {
      rawSet(KEY_ALLOW, JSON.stringify(cleanRules(Array.isArray(o.allow) ? o.allow : allow)));
      rawSet(KEY_DENY, JSON.stringify(cleanRules(Array.isArray(o.deny) ? o.deny : deny)));
      allow = readRules(KEY_ALLOW);
      deny = readRules(KEY_DENY);
    }
    syncHk();
    $('#wv').textContent = cfg.w + 'px';
    $('#wr').value = cfg.w;
    $('#ta').value = serialize(cfg.engines);
    $('#io').value = '';
    markPos();
    renderPresets();
    renderGroups();
    settle();
    refresh();
    toast(`已写入：${cfg.engines.length} 个引擎、${cfg.presets.length} 个布局、${cfg.groups.length} 组预设`);
  }

  function writeLayout(o) {
    const arr = Array.isArray(o) ? o : (o && Array.isArray(o.presets) ? o.presets : null);
    if (!arr) return toast('没找到 presets 数组');
    if (!arr.length) return toast('这份布局模板里没有预设');
    const next = normalize(Object.assign({}, cfg, { presets: arr })).presets;
    cfg.presets = next;
    save(cfg);
    renderPresets();
    toast(`已写入 ${next.length} 个布局预设`);
  }

  function writeEngines(o) {
    const engs = Array.isArray(o) ? o : (o && Array.isArray(o.engines) ? o.engines : null);
    const groups = Array.isArray(o) ? null : (o && Array.isArray(o.groups) ? o.groups : null);
    if (!engs && !groups) return toast('没找到 engines / groups');
    if (engs && !cleanEngines(engs).length) return toast('这份引擎列表是空的');
    const next = normalize(Object.assign({}, cfg, engs ? { engines: engs } : {}, groups ? { groups } : {}));
    if (engs) cfg.engines = next.engines;
    if (groups) cfg.groups = next.groups;
    save(cfg);
    $('#ta').value = serialize(cfg.engines);
    renderGroups();
    refresh();
    toast(`已写入 ${engs ? cfg.engines.length + ' 个引擎' : ''}${engs && groups ? '，' : ''}${groups ? cfg.groups.length + ' 组预设' : ''}`);
  }

  // 认一下粘进来/导入的 JSON 是哪一类
  function kindOf(o) {
    if (!o || Array.isArray(o)) return '';
    if (o.kind === 'config' || o.kind === 'layout' || o.kind === 'engines') return o.kind;
    if (Array.isArray(o.engines) && (o.pos || o.hotkey || o.presets)) return 'config';
    if (Array.isArray(o.engines)) return 'engines';
    if (Array.isArray(o.presets)) return 'layout';
    if (Array.isArray(o.groups)) return 'engines';
    return '';
  }

  function writeFromText(kind) {
    const t = $('#io').value.trim();
    if (!t) return toast('先把 JSON 粘进上面的框');
    let o;
    try { o = JSON.parse(t); } catch (e) { return toast('JSON 解析失败'); }
    const k = kind || kindOf(o);
    if (k === 'config') return writeConfig(o);
    if (k === 'layout') return writeLayout(o);
    if (k === 'engines') return writeEngines(o);
    return toast('认不出这份 JSON 是哪一类');
  }

  function openPanel() {
    $('#ta').value = serialize(cfg.engines);
    $('#io').value = '';
    $('#wv').textContent = cfg.w + 'px';
    $('#wr').value = cfg.w;
    syncHk();
    markPos();
    renderPresets();
    renderGroups();
    $('#allowTa').value = allow.join('\n');
    $('#denyTa').value = deny.join('\n');
    renderScope();
    $('#panel').classList.add('on');
    placePanel();
  }
  const closePanel = () => $('#panel').classList.remove('on');

  function saveSettings() {
    const list = parseEngines($('#ta').value);
    if (!list.length) return toast('至少保留一个合法引擎（http/https 开头）');
    const bad = list.find(e => !/%s/.test(e.url));
    if (bad) return toast(`「${bad.name}」的 URL 缺少 %s 占位符`);
    const hk = $('#hk').dataset.v || '';
    if (hk && !parseHotkey(hk).key) return toast('快捷键要带一个普通键，比如 Alt+S');
    // 位置 / 宽度 / 预设是即时生效的，这里只覆盖引擎和快捷键，别把刚调好的布局冲掉
    const next = JSON.parse(JSON.stringify(cfg));
    next.engines = list;
    if (hk) next.hotkey = hk;
    cfg = next;
    save(cfg);
    closePanel();
    refresh();
    toast('已保存');
  }

  /* ================= 事件 ================= */
  root.addEventListener('click', ev => {
    const el = ev.target.closest('[data-a]');
    if (!el) return;
    const a = el.dataset.a;

    if (a === 'scope') {
      const v = el.dataset.v;
      if (['ask', 'all', 'rules'].includes(v)) {
        cfg.scope = v;
        cfg.scopeAsked = true;                 // 主动选过，迁移逻辑不再覆盖它
        save(cfg);
        renderScope();
        refresh();                             // 当前页不满足就立刻收回 / 立刻问
        toast(v === 'ask' ? '陌生站点会先问一句要不要加入'
          : v === 'rules' ? '只弹名单内的站点 · 引擎与分组里 ' + engineHosts().length + ' 个站点自动放行'
          : '所有网页都自动弹出，不再询问');
      }
      return;
    }

    // 陌生站点的询问条
    if (a === 'askAdd') {
      const host = location.hostname.replace(/^www\./, '');
      const row = $('#askEngRow');
      const wantEng = !!(row && !row.hidden && $('#askEng').checked);
      let note = '';

      if (wantEng) {
        const g = guessEngine();
        if (g) {
          const r = addEngineItem(cfg.engines, g);
          if (r.added) {
            cfg.engines = r.list;
            hostCache = null;
            $('#ta').value = serialize(cfg.engines);
            note = '，并加为引擎「' + r.name + '」';
          } else {
            note = '（引擎表里已有这个站的搜索地址）';
          }
        }
      }

      if (host) {
        dismissed = false;                     // 刚点了"加入"，当前页就该露出来
        editRules(KEY_ALLOW, cur => cur.concat([host]));
        // 同一站如果之前在"不默认弹出"里，现在应该撤销 —— 否则用户加了却没反应
        if (hitAny(deny, host)) editRules(KEY_DENY, cur => cur.filter(r => !matchHost(host, r)));
      }
      save(cfg);
      hideAsk();
      refresh();
      const blocked = scopeVerdict() !== 'show';
      toast(blocked
        ? host + ' 仍被「不默认弹出」里的通配规则挡住'
        : '已加入弹出列表：' + host + note);
      return;
    }

    if (a === 'askNo') {
      const host = location.hostname.replace(/^www\./, '');
      if (host) editRules(KEY_DENY, cur => cur.concat([host]));
      hideAsk();
      toast('已设为不自动弹（快捷键仍可唤出）');
      return;
    }

    // 面板里「＋ 当前页」：把当前网页直接记成一条引擎
    if (a === 'engHere') {
      const g = guessEngine();
      if (!g) return toast('看不出这个页面的搜索地址：先在站内搜一次，或页面要有 GET 搜索表单');
      const r = addEngineItem(cfg.engines, g);
      if (!r.added) return toast('引擎表里已有这条：' + shortUrl(g.url));
      cfg.engines = r.list;
      save(cfg);
      $('#ta').value = serialize(cfg.engines);
      refresh();                               // 引擎变了 → 竖栏分组、白名单都要重算
      toast('已加入引擎「' + r.name + '」· ' + shortUrl(g.url));
      return;
    }

    if (a === 'hide') { dismissed = true; hideAsk(); closePanel(); $('#bar').classList.remove('on'); return; }
    if (a === 'mode') {
      cfg.openNew = !cfg.openNew;
      save(cfg);
      if (lastQ) renderBar(lastQ);
      return toast(cfg.openNew ? '已改为：新标签打开' : '已改为：本页刷新');
    }
    if (a === 'flip') {
      cfg.pos = Object.assign({}, cfg.pos, { m: cfg.pos.m === 'right' ? 'left' : 'right' });
      save(cfg);
      settle();
      markPos();
      placePanel();
      return;
    }
    if (a === 'pos') {
      cfg.pos = Object.assign({}, cfg.pos, { m: el.dataset.m });
      save(cfg);
      settle();
      markPos();
      placePanel();
      return;
    }
    if (a === 'cats') return toggleCats();
    if (a === 'cat') return applyGroup(+el.dataset.i);
    if (a === 'set') return $('#panel').classList.contains('on') ? closePanel() : openPanel();
    if (a === 'cancel') return closePanel();
    if (a === 'save') return saveSettings();
    if (a === 'addpreset') return addPreset();
    if (a === 'preset') return applyPreset(+el.dataset.i);
    if (a === 'delpreset') return delPreset(+el.dataset.i);
    if (a === 'addgroup') return addGroup();
    if (a === 'group') {
      const b = el.tagName === 'B' ? el : el.querySelector('b');
      if (isEditing(el) || isEditing(b)) return;   // 正在改名，别把分组切走
      return applyGroup(+el.dataset.i);
    }
    if (a === 'rname') return renameGroup(+el.dataset.i, el.parentElement.querySelector('b'));
    if (a === 'delgroup') return delGroup(+el.dataset.i);
    if (a === 'expCfg') return exportCfg();
    if (a === 'expLayout') return exportLayout();
    if (a === 'expEng') return exportEngines();
    if (a === 'impFile') return $('#impFile').click();
    if (a === 'writeCfg') return writeFromText('config');
    if (a === 'writeLayout') return writeFromText('layout');
    if (a === 'writeEng') return writeFromText('engines');
  });

  $('#hk').addEventListener('keydown', e => {
    if (e.key === 'Tab') return;
    e.preventDefault();
    const mods = [];
    if (e.ctrlKey) mods.push('ctrl');
    if (e.altKey) mods.push('alt');
    if (e.shiftKey) mods.push('shift');
    if (e.metaKey) mods.push('meta');
    const k = e.key.toLowerCase();
    if (['control', 'alt', 'shift', 'meta'].includes(k)) return;
    if (!mods.length) return toast('请至少带一个修饰键，比如 Alt');
    const v = mods.concat(k).join('+');
    $('#hk').value = hkText(v);
    $('#hk').dataset.v = v;
  });

  const rail = $('#bar');
  rail.addEventListener('pointerdown', onDown);
  rail.addEventListener('pointermove', onMove);
  rail.addEventListener('pointerup', onUp);
  rail.addEventListener('pointercancel', onUp);

  const gripEl = $('.grip');
  gripEl.addEventListener('pointerdown', onGripDown);
  gripEl.addEventListener('pointermove', onGripMove);
  gripEl.addEventListener('pointerup', onGripUp);
  gripEl.addEventListener('pointercancel', onGripUp);

  $('#wr').addEventListener('input', e => setWidth(e.target.value));

  // 名单框：失焦即生效，并把写错的规则当场清掉（回写成归一化后的样子）
  $('#allowTa').addEventListener('change', () => commitRules('#allowTa', 'allow'));
  $('#denyTa').addEventListener('change', () => commitRules('#denyTa', 'deny'));

  // 导入文件：有 engines 就整份写入，否则只当预设模板
  $('#impFile').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const fr = new FileReader();
    fr.onload = () => {
      const text = String(fr.result || '');
      $('#io').value = text;
      let o;
      try { o = JSON.parse(text); } catch (err) { return toast('这个文件不是合法 JSON'); }
      const k = kindOf(o);
      if (!k) return toast('认不出这份 JSON 是哪一类');
      writeFromText(k);
    };
    fr.readAsText(f);
    e.target.value = '';
  });

  // 边打字边跟着变
  let typeTimer = 0;
  document.addEventListener('input', e => {
    if (!isSearchBox(e.target)) return;
    clearTimeout(typeTimer);
    typeTimer = setTimeout(() => { dismissed = false; refresh(); }, 250);
  }, true);

  window.addEventListener('popstate', () => { dismissed = false; refresh(); });
  window.addEventListener('hashchange', () => refresh());
  window.addEventListener('resize', () => {
    applyPos();
    placeAsk();
    if ($('#panel').classList.contains('on')) placePanel();
  });

  document.addEventListener('keydown', e => {
    const path = e.composedPath ? e.composedPath() : [];
    // 正在给分组改名：键盘全交给那个可编辑元素（capture 阶段先放过，别抢 Esc）
    if (path.some(n => isEditing(n))) return;
    if (e.key === 'Escape') {
      if ($('#ask').classList.contains('on')) { hideAsk(); return; }
      if ($('#panel').classList.contains('on')) { closePanel(); return; }
      if ($('#bar').classList.contains('on')) { dismissed = true; $('#bar').classList.remove('on'); }
      return;
    }
    if (e.composedPath().includes($('#hk'))) return;
    const hk = parseHotkey(cfg.hotkey);
    if (!hk.key || e.key.toLowerCase() !== hk.key) return;
    if (hk.alt !== e.altKey || hk.ctrl !== e.ctrlKey || hk.shift !== e.shiftKey || hk.meta !== e.metaKey) return;
    e.preventDefault(); e.stopPropagation();
    dismissed = false;
    refresh(true);   // 手动唤出：名单挡不住它
    if (!$('#bar').classList.contains('on')) toast('没读到搜索词：先在搜索框输入，或选中要搜的文字');
  }, true);

  // 手动唤出读不到词时给一句提示：否则菜单点下去就是"什么都没发生"
  const manualOpen = () => {
    dismissed = false;
    refresh(true);
    if (!$('#bar').classList.contains('on')) toast('没读到搜索词：先在搜索框里输入，或选中文字再点一次');
  };

  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('重新读取搜索词', manualOpen);
    GM_registerMenuCommand('在本页显示竖栏', () => { manualOpen(); hideAsk(); });
    GM_registerMenuCommand('引擎设置', openPanel);
  }

  /* ================= 启动 ================= */
  syncHk();
  $('#bar').style.width = cfg.w + 'px';
  $('#wv').textContent = cfg.w + 'px';
  $('#wr').value = cfg.w;
  refresh();
  if (fresh) {
    save(cfg);
    setTimeout(() => toast(`按 ${hkText(cfg.hotkey)} 重新读取搜索词`), 1200);
  }
})();
