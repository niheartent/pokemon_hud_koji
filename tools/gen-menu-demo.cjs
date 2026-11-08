/* gen-menu-demo.cjs — 生成 swsh-menu-v2.html，把图标 base64 内嵌 */
const fs = require('fs');
const path = require('path');

const ASSETS = 'D:/workspace/pokemon_tavern/ui_assets/menu_assets';

const ENTRIES = [
  { id: 'dex',    icon: 'icon_pokedex.png',  label: '图鉴',     hint: '查阅已发现的宝可梦。' },
  { id: 'party',  icon: 'icon_pokemon.png',  label: '宝可梦',   hint: '查看队伍中的宝可梦。' },
  { id: 'bag',    icon: 'icon_bag.png',       label: '包包',     hint: '整理持有的道具。' },
  { id: 'report', icon: 'icon_report.png',   label: '记录',     hint: '将游戏数据保存到角色卡。' },
  { id: 'map',    icon: 'icon_map.png',       label: '城镇地图', hint: '查看大地图和当前位置。' },
  { id: 'gift',   icon: 'icon_gift.png',      label: '神秘礼物', hint: '领取通过网络等途径收到的礼物。' },
  { id: 'config', icon: 'icon_config.png',   label: '设置',     hint: '调整 HUD 显示选项和主题。' },
];

const b64 = {};
ENTRIES.forEach(e => {
  const buf = fs.readFileSync(path.join(ASSETS, e.icon));
  b64[e.icon] = 'data:image/png;base64,' + buf.toString('base64');
});

const CSS = `
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{font-family:system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif}
body{background:#12151b;display:flex;flex-direction:column;align-items:center;
  min-height:100dvh;padding:16px;gap:14px;color:#c8d2de}
button{font:inherit;cursor:pointer;border:0}
button:focus-visible{outline:3px solid #5ba8f5;outline-offset:2px}

.ctrl-bar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:center}
.ctrl-lbl{font-size:11px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#4a5568}
.seg{display:inline-flex;background:#1c222c;border:1px solid #2b3440;border-radius:10px;padding:3px;gap:2px}
.seg button{min-height:32px;padding:0 14px;border-radius:7px;background:transparent;
  color:#5a6a7e;font-size:12px;font-weight:700;transition:background .12s,color .12s}
.seg button[aria-pressed=true]{background:#e03a44;color:#fff}

.dv-wrap{display:flex;justify-content:center;width:100%;flex:1}
.device{position:relative;width:min(100%,980px);aspect-ratio:16/9;
  border-radius:14px;overflow:hidden;
  box-shadow:0 28px 72px rgba(0,0,0,.7);
  container-type:inline-size;
  transition:width .28s cubic-bezier(.3,.9,.3,1),aspect-ratio .28s,border-radius .2s}
.device[data-layout=portrait]{width:min(100%,390px);aspect-ratio:9/16;border-radius:26px}

.app{position:absolute;inset:0;overflow:hidden;
  --canvas:#e33241;
  --band-el:#f5e8ea;
  --band-il:#c42834;
  --band-ir:#c42834;
  --band-er:#cbfcff;
  --disc:#fff;
  --disc-sel:#111318;
  --icon-f:invert(1) brightness(.2);
  --icon-f-sel:invert(1) brightness(10);
  --label:#fff;
  --bar-bg:#0d1014;
  --hint-bg:rgba(10,12,16,.9)}
.app[data-theme=night]{
  --canvas:#192434;
  --band-el:#253344;
  --band-il:#2b3e54;
  --band-ir:#2b3e54;
  --band-er:#1b3344;
  --disc:#2a3d54;
  --disc-sel:#111c2a;
  --icon-f:brightness(10);
  --icon-f-sel:brightness(10)}

.bg{position:absolute;inset:0;background:var(--canvas)}
.band{position:absolute;inset:0;pointer-events:none}
/* 60° from horizontal → horizontal offset = height/tan60 = 56.25cqh/1.732 ≈ 32.5cqw (16:9)
   All bands share the same skew; only their x-positions differ. */
.band-el{background:var(--band-el);clip-path:polygon(0 0,10cqw 0,calc(10cqw - 32.5cqw) 100cqh,0 100cqh)}
.band-il{background:var(--band-il);clip-path:polygon(10cqw 0,20cqw 0,calc(20cqw - 32.5cqw) 100cqh,calc(10cqw - 32.5cqw) 100cqh)}
.band-ir{background:var(--band-ir);clip-path:polygon(80cqw 0,90cqw 0,calc(90cqw - 32.5cqw) 100cqh,calc(80cqw - 32.5cqw) 100cqh)}
.band-er{background:var(--band-er);clip-path:polygon(90cqw 0,100cqw 0,100cqw 100cqh,calc(90cqw - 32.5cqw) 100cqh)}
/* Portrait: 9:16 → offset = (16/9×100cqh)/tan60 = 177.8cqh/1.732 ≈ but cqw changes,
   use same calc approach; at 9:16 cqh = 9/16 cqw * 16/9 … simpler: just use fixed % */
.device[data-layout=portrait] .band-el{clip-path:polygon(0 0,14cqw 0,calc(14cqw - 57.7cqw) 100cqh,0 100cqh)}
.device[data-layout=portrait] .band-il{clip-path:polygon(14cqw 0,28cqw 0,calc(28cqw - 57.7cqw) 100cqh,calc(14cqw - 57.7cqw) 100cqh)}
.device[data-layout=portrait] .band-ir{clip-path:polygon(74cqw 0,88cqw 0,calc(88cqw - 57.7cqw) 100cqh,calc(74cqw - 57.7cqw) 100cqh)}
.device[data-layout=portrait] .band-er{clip-path:polygon(88cqw 0,100cqw 0,100cqw 100cqh,calc(88cqw - 57.7cqw) 100cqh)}

.menu-area{position:absolute;inset:0 0 38px;display:flex;
  align-items:center;justify-content:center;z-index:1}
.menu-grid{display:grid;
  grid-template-columns:repeat(5,1fr);
  grid-template-rows:auto auto;
  gap:clamp(8px,1.8cqh,24px) clamp(4px,.6cqw,10px);
  width:min(74%,720px);
  align-items:center;justify-items:center}
.entry:nth-child(6){grid-column:2}
.entry:nth-child(7){grid-column:3}

.entry{position:relative;display:flex;flex-direction:column;
  align-items:center;gap:clamp(4px,.7cqh,9px);
  background:transparent;color:var(--label);width:100%;padding:0}

.disc-wrap{position:relative;display:flex;align-items:center;
  overflow:visible;
  /* expose disc size as local var for arrow positioning */
  --d:clamp(52px,9cqw,104px)}
.disc{width:var(--d);height:var(--d);
  display:grid;place-items:center;border-radius:50%;
  background:var(--disc);box-shadow:0 5px 18px rgba(0,0,0,.15);
  transition:background .14s,box-shadow .14s;overflow:hidden;
  flex-shrink:0}
.disc img{width:64%;height:64%;object-fit:contain;
  filter:var(--icon-f);transition:filter .14s}
.entry[data-sel=true] .disc{background:var(--disc-sel);
  box-shadow:0 10px 28px rgba(0,0,0,.36)}
.entry[data-sel=true] .disc img{filter:var(--icon-f-sel)}

.entry-lbl{font-size:clamp(11px,1.45cqw,17px);font-weight:800;
  text-shadow:0 1px 5px rgba(0,0,0,.28);white-space:nowrap;
  max-width:100%;overflow:hidden;text-overflow:ellipsis}

/* Arrow: original cursor_black_00^t.png (124×124 in 220px disc)
   bflyt: cursor right edge = 148/220 = 67.3% of D from disc-left
   right = D - 67.3%D = 32.7% ≈ 33%
   cursor width = 124/220 = 0.564D
   White bg of PNG hidden via mix-blend-mode:multiply (white=transparent on white/coloured bg)
   On dark bg use mix-blend-mode:screen instead */
.arrow{position:absolute;
  right:33%;
  top:50%;transform:translateY(-50%);
  width:calc(var(--d) * 0.564);height:calc(var(--d) * 0.564);
  object-fit:contain;
  mix-blend-mode:multiply;
  pointer-events:none;display:none;z-index:6}
.app[data-theme=night] .arrow{mix-blend-mode:screen;filter:invert(1)}
.entry[data-sel=true] .arrow{display:block}

.hint-bar{position:absolute;z-index:2;
  bottom:48px;left:50%;transform:translateX(-50%);
  width:min(58%,600px);min-width:220px;
  background:var(--hint-bg);color:#fff;
  clip-path:polygon(3% 0,100% 0,97% 100%,0 100%);
  padding:8px 30px 10px;text-align:center;
  font-size:clamp(11px,1.38cqw,16px);font-weight:700;
  pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.device[data-layout=portrait] .hint-bar{
  width:min(82%,320px);font-size:clamp(10px,2.8cqw,14px)}

.action-bar{position:absolute;z-index:3;bottom:0;left:0;right:0;
  height:38px;background:var(--bar-bg);color:#fff;
  display:flex;align-items:center;justify-content:flex-end;
  gap:clamp(12px,2.2cqw,30px);padding:0 2.4cqw;
  font-size:clamp(10px,1.2cqw,14px);font-weight:700}
.act{display:flex;align-items:center;gap:5px}
.key{width:20px;height:20px;display:grid;place-items:center;
  border:1.5px solid rgba(255,255,255,.82);border-radius:50%;
  font-size:10px;font-weight:900;flex:0 0 auto}

.device[data-layout=portrait] .menu-grid{
  grid-template-columns:repeat(3,1fr);
  grid-template-rows:auto auto auto;
  width:min(90%,320px)}
.device[data-layout=portrait] .entry:nth-child(6){grid-column:auto}
.device[data-layout=portrait] .entry:nth-child(7){grid-column:auto}
`;

// Use original cursor PNG (cursor_black_00^t.png, 124×124)
// bflyt: disc=220px, cursor=124px, N_cursor offset(-110,0), cursor offset(+24,0) in container
// cursor right edge = 148/220 = 67.3%D from disc-left → right = 32.7% ≈ 33%
const CURSOR_B64 = require('fs').readFileSync(
  'D:/workspace/pokemon_tavern/ui_assets/ui/cursor/cursor/cursor_black_00^t.png'
).toString('base64');
const CURSOR_SRC = 'data:image/png;base64,' + CURSOR_B64;


const entriesJSON = JSON.stringify(ENTRIES);
const iconsJSON   = JSON.stringify(b64);

const JS = `
const ENTRIES = ${entriesJSON};
const ICONS   = ${iconsJSON};
const CURSOR_SRC = ${JSON.stringify(CURSOR_SRC)};
const grid = document.getElementById('grid');
const hint = document.getElementById('hint');
let sel = 0;

function build() {
  grid.innerHTML = '';
  ENTRIES.forEach((e, i) => {
    const btn = document.createElement('button');
    btn.className = 'entry';
    btn.setAttribute('role', 'menuitem');
    btn.setAttribute('tabindex', i === sel ? '0' : '-1');
    btn.dataset.sel = i === sel ? 'true' : 'false';
    btn.innerHTML =
      '<div class="disc-wrap">'
      + '<img class="arrow" src="${CURSOR_SRC}" alt="" draggable="false">'
      + '<div class="disc"><img src="' + ICONS[e.icon] + '" alt="' + e.label + '" draggable="false"></div>'
      + '</div>'
      + '<span class="entry-lbl">' + e.label + '</span>';
    btn.addEventListener('pointerenter', () => pick(i));
    btn.addEventListener('click', () => pick(i));
    grid.appendChild(btn);
  });
  updateHint();
}

function pick(i) {
  sel = i;
  grid.querySelectorAll('.entry').forEach((el, j) => {
    el.dataset.sel = j === i ? 'true' : 'false';
    el.setAttribute('tabindex', j === i ? '0' : '-1');
  });
  updateHint();
}
function updateHint() { hint.textContent = ENTRIES[sel] ? ENTRIES[sel].hint : ''; }

const isPortrait = () => document.getElementById('device').dataset.layout === 'portrait';
document.addEventListener('keydown', e => {
  const cols = isPortrait() ? 3 : 5;
  let n = sel;
  const len = ENTRIES.length;
  if (e.key === 'ArrowRight') n = Math.min(sel + 1, len - 1);
  else if (e.key === 'ArrowLeft') n = Math.max(sel - 1, 0);
  else if (e.key === 'ArrowDown') n = Math.min(sel + cols, len - 1);
  else if (e.key === 'ArrowUp') n = Math.max(sel - cols, 0);
  else return;
  e.preventDefault(); pick(n);
});

document.getElementById('seg-layout').addEventListener('click', ev => {
  const btn = ev.target.closest('button[data-v]'); if (!btn) return;
  document.querySelectorAll('#seg-layout button').forEach(b =>
    b.setAttribute('aria-pressed', b.dataset.v === btn.dataset.v));
  document.getElementById('device').dataset.layout =
    btn.dataset.v === 'portrait' ? 'portrait' : 'landscape';
});
document.getElementById('seg-theme').addEventListener('click', ev => {
  const btn = ev.target.closest('button[data-v]'); if (!btn) return;
  document.querySelectorAll('#seg-theme button').forEach(b =>
    b.setAttribute('aria-pressed', b.dataset.v === btn.dataset.v));
  document.getElementById('app').dataset.theme =
    btn.dataset.v === 'night' ? 'night' : 'day';
});

build();
`;

const HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>剑盾 HUD · 主菜单 Demo v2</title>
<style>${CSS}</style>
</head>
<body>
<div class="ctrl-bar">
  <span class="ctrl-lbl">画面</span>
  <div class="seg" id="seg-layout">
    <button aria-pressed="true" data-v="landscape">横屏 16:9</button>
    <button aria-pressed="false" data-v="portrait">手机竖屏</button>
  </div>
  <span class="ctrl-lbl" style="margin-left:8px">主题</span>
  <div class="seg" id="seg-theme">
    <button aria-pressed="true" data-v="day">白天</button>
    <button aria-pressed="false" data-v="night">暗色</button>
  </div>
</div>

<div class="dv-wrap">
<div class="device" id="device" data-layout="landscape">
<div class="app" id="app" data-theme="day">
  <div class="bg" aria-hidden="true">
    <div class="band band-el"></div>
    <div class="band band-il"></div>
    <div class="band band-ir"></div>
    <div class="band band-er"></div>
  </div>
  <div class="menu-area">
    <div class="menu-grid" id="grid" role="menu"></div>
  </div>
  <div class="hint-bar" id="hint" aria-live="polite"></div>
  <div class="action-bar" aria-hidden="true">
    <span class="act"><span class="key">A</span>确定</span>
    <span class="act"><span class="key">B</span>已记录</span>
    <span class="act"><span class="key">R</span>返回</span>
  </div>
</div>
</div>
</div>

<script>${JS}</script>
</body>
</html>`;

const OUT = 'D:/workspace/新建文件夹/pokemon_hud_koji/docs/demos/swsh-menu-v2.html';
fs.writeFileSync(OUT, HTML, 'utf8');
console.log('written to', OUT, '—', (HTML.length / 1024).toFixed(1) + 'KB');
