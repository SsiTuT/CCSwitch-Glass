(() => {
  "use strict";
  const demo = location.protocol === "file:";
  if (!demo && (location.hostname !== "tauri.localhost" ||
                !["/", "/index.html"].includes(location.pathname))) return;
  const root = document.documentElement;
  if (root.hasAttribute("data-ccg")) return;
  const palettes = [
    ["远岚", "#4268af", "#a9ccff", "#9bb9ed", "#e2dffa", "#ffebcd", "#898dce", "#537abd", "#214878"],
    ["青屿", "#12776e", "#88e8d8", "#75c2c9", "#c7eee0", "#fff1cb", "#75bbb7", "#438e93", "#1a5361"],
    ["暮桃", "#ac4e58", "#ffc7bd", "#d5afce", "#fac9be", "#ffe8b6", "#cc8192", "#a25977", "#56395f"]
  ];
  function landscape([,,,sky,fog,sun,ridge,mid,near]) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000" viewBox="0 0 1600 1000">
      <defs>
        <linearGradient id="sky" x2=".2" y2="1"><stop stop-color="${sky}"/><stop offset=".56" stop-color="${fog}"/><stop offset="1" stop-color="${sun}"/></linearGradient>
        <radialGradient id="halo"><stop stop-color="${sun}"/><stop offset="1" stop-color="${sun}" stop-opacity="0"/></radialGradient>
        <linearGradient id="lake" x2="0" y2="1"><stop stop-color="${fog}"/><stop offset="1" stop-color="${mid}"/></linearGradient>
        <linearGradient id="hill" x2=".2" y2="1"><stop stop-color="${mid}"/><stop offset="1" stop-color="${fog}"/></linearGradient>
      </defs>
      <path fill="url(#sky)" d="M0 0h1600v1000H0z"/>
      <circle fill="url(#halo)" cx="1170" cy="370" r="580"/>
      <circle fill="#fff9df" cx="1170" cy="370" r="76"/>
      <path fill="${ridge}" opacity=".36" d="M0 410Q225 267 400 390T720 469Q844 422 931 492T1260 453Q1460 370 1600 380V800H0Z"/>
      <path fill="url(#hill)" opacity=".87" d="M0 385Q152 350 274 420C442 508 596 445 730 510S964 599 1180 563L1600 445V780H0Z"/>
      <path fill="url(#lake)" d="M0 633H1600V1000H0Z"/>
      <path fill="${sun}" opacity=".65" d="M1090 633H1250L1180 640L1280 649L1155 656L1230 671L1010 664L1140 653L1030 645L1170 643Z"/>
      <path fill="${ridge}" d="M1600 430C1438 420 1373 548 1236 581S933 611 860 646L1600 653Z"/>
      <path fill="${mid}" d="M0 492C208 485 310 588 490 625S683 655 765 696L0 706Z"/>
      <path fill="${mid}" opacity=".9" d="M1600 567C1398 578 1330 715 1110 745L887 786L1600 798Z"/>
      <path fill="${near}" opacity=".9" d="M0 654C208 624 332 801 514 824S760 863 1000 969L1600 997V1000H0Z"/>
      <path fill="${near}" d="M1600 713C1380 696 1264 856 1054 874S749 947 490 1000H1600Z"/>
    </svg>`;
    return "data:image/svg+xml," + encodeURIComponent(svg);
  }
  const scenes = palettes.map(landscape);
  const defaults = {enabled:true, scene:0, photo:"", media:null, paused:false, veil:34, fill:65, blur:18, y:50,
                    round:18, pill:22, gap:12, nav:3, segment:4, pad:12};
  const fields = {
    veil:["背景遮罩",0,100,"%"], fill:["面板不透明度",20,100,"%"], blur:["毛玻璃模糊",0,40,"px"],
    y:["壁纸纵向位置",0,100,"%"], round:["卡片圆角",0,36,"px"], pill:["胶囊圆角",0,24,"px"],
    gap:["卡片间距",0,28,"px"], nav:["侧栏间距",0,9,"px"], segment:["模式按钮间距",0,12,"px"],
    pad:["卡片上下内边距",4,24,"px"]
  };
  const key = "ccGlassV1";
  let state = {...defaults}, host, panel, view, anchor;
  let cachedImage, media, timer, writing = Promise.resolve(), dirty = false;
  const $ = selector => view.querySelector(selector);
  const $$ = selector => [...view.querySelectorAll(selector)];
  const set = (name, value) => root.style.setProperty("--ccg-" + name, value);
  const safePhoto = v => typeof v === "string" &&
    /^data:image\/(?:webp|jpeg|png);base64,[a-zA-Z0-9+/]+=*$/.test(v);
  function validated(value) {
    const result = {...defaults};
    if (!value || typeof value !== "object") return result;
    for (const [name,[,lo,hi]] of Object.entries(fields)) {
      if (Number.isFinite(value[name])) result[name] = Math.max(lo, Math.min(hi, Math.round(value[name])));
    }
    result.enabled = value.enabled !== false;
    if (Number.isInteger(value.scene) && palettes[value.scene]) result.scene = value.scene;
    if (safePhoto(value.photo)) result.photo = value.photo;
    const m=value.media;
    if(m && typeof m.id==='string' && typeof m.label==='string' &&
       typeof m.kind==='string' && Number.isFinite(m.size) && safePhoto(m.poster)) {
      result.media={id:m.id,label:m.label,kind:m.kind,size:m.size,poster:m.poster,key:typeof m.key==="string"?m.key:""};
      result.paused=value.paused===true;
    }
    return result;
  }
  function status(text, bad=false) {
    $("#status").textContent = text;
    $("#status").classList.toggle("error",bad);
  }
  const savedLabel = demo ? "仅保存到预览页" : "已保存到本机";
  function flush() {
    clearTimeout(timer);
    if (!dirty) return;
    dirty = false;
    const saved = {...state};
    writing = writing.then(async () => {
      if (demo) localStorage.setItem(key, JSON.stringify(saved));
      else await chrome.storage.local.set({[key]:saved});
      if (!dirty) status(savedLabel);
    }).catch(() => status("保存失败，请检查存储空间",true));
  }
  function change(save=true) {
    render();
    if(!save) return;
    status("正在保存…");
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(flush,200);
  }
  function render() {
    root.dataset.ccg = state.enabled ? "on" : "off";
    root.toggleAttribute("data-ccg-no-blur",state.blur===0);
    const [,day,night] = palettes[state.scene];
    set("day",day);
    set("night",night);
    media?.render();
    const img = media?.image() || state.photo || scenes[state.scene];
    if (img !== cachedImage) {
      set("wall",'url("' + img + '")');
      $("#local").style.backgroundImage = (state.media || state.photo) ? 'url("' + img + '")' : "";
      cachedImage = img;
    }
    for (const name of Object.keys(fields)) {
      const [label,lo,hi,unit] = fields[name];
      const r = $("#"+name);
      r.value = state[name];
      r.style.setProperty("--pc",((state[name]-lo)*100/(hi-lo))+"%");
      r.setAttribute("aria-valuetext",state[name]+unit);
      $("#out-"+name).textContent = state[name]+(unit==="px"?" px":"%");
      set(name, unit === "px" ? state[name]+"px" : name === "y" ? state[name]+"%" : state[name]/100);
    }
    for (const el of $$("[data-scene]"))
      el.setAttribute("aria-pressed",String(!state.media && !state.photo && Number(el.dataset.scene)===state.scene));
    $("#local").setAttribute("aria-pressed",String(!!(state.media || state.photo)));
    $("#switch").setAttribute("aria-checked",String(state.enabled));
    $("#settings").disabled = !state.enabled;
    anchor.setAttribute("data-on",String(state.enabled));
  }
  function row(name) {
    const [label,min,max] = fields[name];
    return `<label for="${name}"><span>${label}</span><output id="out-${name}" for="${name}"></output>
      <input type="range" id="${name}" min="${min}" max="${max}" step="1" aria-label="${label}"></label>`;
  }
  const mark = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M2.8 18.3 9.5 6.8l6.7 11.5zM13.6 13.5l2.6-4.3 5.2 9.1h-5.2"/><circle cx="15.6" cy="4.5" r="1.6"/></svg>';
  function createPanel() {
    host = document.createElement("div");
    host.id="ccg-editor";
    document.body.appendChild(host);
    view = host.attachShadow({mode:"open"});
    view.innerHTML = `<style>
      :host{all:initial;--ink:#1a2b43;--sub:#5d7088;--line:#dce4ef;--paper:#fbfcff;--sun:#eaf0f8;--ac:var(--ccg-day,#4268af);--knob:#fff}
      :host-context(.dark){--ink:#ecf3ff;--sub:#adbed4;--line:#3d4a60;--paper:#202838;--sun:#2d394e;--ac:var(--ccg-night,#a9ccff);--knob:#1d273a}
      *{box-sizing:border-box}
      dialog{position:fixed;inset:50px auto auto 12px;margin:0;width:min(356px,calc(100vw - 24px));max-height:calc(100dvh - 62px);max-width:none;padding:0;color:var(--ink);background:var(--paper);border-radius:21px;border:1px solid var(--line);font:13px/1.5 "Segoe UI","Microsoft YaHei UI",sans-serif;box-shadow:0 20px 64px #10214338,0 3px 10px #14294f12;scrollbar-width:thin;overscroll-behavior:contain;user-select:none}
      dialog::backdrop{background:#1423390b}
      dialog:focus{outline:none}
      button,input{font:inherit;color:inherit;cursor:pointer;margin:0}
      button{display:flex;align-items:center;justify-content:center;gap:5px;border:0;background:none;padding:0;border-radius:9px}
      button:focus-visible,input:focus-visible{outline:2px solid var(--ac);outline-offset:2px}
      button:hover{color:var(--ac);background:var(--sun)}
      header,footer,.tabs,.pics{display:flex;align-items:center}
      header{padding:16px 15px 13px 19px;gap:10px}
      .logo{display:grid;place-items:center;width:32px;height:32px;border-radius:11px;background:var(--sun);color:var(--ac)}
      strong{font-size:16px;font-weight:650;margin-right:auto;letter-spacing:.6px}
      #switch{width:33px;height:19px;background:var(--sub);border-radius:30px;justify-content:start;padding:3px}
      #switch::after{content:"";display:block;border-radius:50%;width:13px;height:13px;background:var(--knob)}
      #switch[aria-checked=true]{background:var(--ac);justify-content:end}
      #close{width:25px;height:25px;font-size:21px;line-height:1;color:var(--sub)}
      fieldset{min-width:0;margin:0;border:0;padding:0 19px 9px}
      fieldset:disabled{opacity:.45;pointer-events:none}
      .tabs{width:100%;padding:3px;gap:3px;background:var(--sun);border-radius:12px;margin-bottom:16px}
      .tabs button{flex:1;height:29px;color:var(--sub);font-weight:500}
      .tabs button[aria-pressed=true]{background:var(--paper);color:var(--ink);box-shadow:0 1px 4px #152d5114;font-weight:600}
      .pics{gap:8px;margin-bottom:17px}
      .pics button{position:relative;flex:1;height:63px;border-radius:10px;background-size:cover;background-position:center;box-shadow:inset 0 0 0 1px #34476910;color:#fff;overflow:hidden}
      .pics button::after{content:attr(title);background:linear-gradient(transparent,#00214b90);position:absolute;bottom:0;left:0;right:0;padding:12px 0 4px;text-shadow:0 1px 2px #152d515c;font-size:11px}
      .pics button:hover{filter:brightness(1.07)}
      .pics button[aria-pressed=true]{outline:2px solid var(--ac);outline-offset:2px}
      #local{background-color:var(--sun)}
      #local[aria-pressed=false]{border:1px dashed var(--sub);color:var(--sub);padding-bottom:14px;font-size:21px}
      #local[aria-pressed=false]::after{background:none;color:var(--sub);text-shadow:none;padding:0 0 6px}
      #local[aria-pressed=true] span{display:none}
      label{display:grid;grid-template-columns:1fr auto;align-items:center;row-gap:4px;margin-bottom:9px;font-size:12px;font-weight:500}
      output{font-size:12px;color:var(--ac);font-variant-numeric:tabular-nums}
      input[type=range]{grid-column:1/3;appearance:none;width:100%;height:17px;background:transparent}
      input::-webkit-slider-runnable-track{height:4px;border-radius:5px;background:linear-gradient(to right,var(--ac) var(--pc),var(--line) var(--pc))}
      input::-webkit-slider-thumb{appearance:none;width:14px;height:14px;border-radius:50%;margin-top:-5px;background:var(--knob);border:2.5px solid var(--ac);box-shadow:0 1px 3px #061a3630}
      footer{padding:10px 14px 11px 19px;border-top:1px solid var(--line);font-size:11px;gap:6px;min-height:46px}
      #status{color:var(--sub);margin-right:auto}
      #status.error{color:#c34b49}
      [hidden]{display:none!important}
      #current,.lib-head,.directory,.filters,.extras{display:flex;align-items:center;gap:8px}
      #current{background:var(--sun);padding:8px 10px;border-radius:12px;margin:-4px 0 14px;font-size:12px}
      #current>div,.lib-head b{min-width:0;flex:1}
      #media-name,#media-note,.lib-head b,.caption{display:block;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
      #media-note,#count,.extras,.directory{color:var(--sub);font-size:11px}
      #current button,.lib-head button,#copy-path,.extras button{font-size:12px;font-weight:500;color:var(--ac);padding:4px 6px}
      #current button{background:var(--paper);padding:5px 10px}
      .directory,.extras{justify-content:space-between}
      #path,#search{min-width:0;border:1px solid var(--line);background:#0b0d205c;border-radius:10px;font:inherit;outline-color:var(--ac);color:var(--ink);padding:7px 11px;cursor:text}
      #search{flex:1;border-radius:16px;padding-left:30px;background:#0b0d205c}
      #search::placeholder{color:#b5bbd3}
      #path{width:100%}
      .lib-head{position:relative}
      .lib-head>svg{position:absolute;left:10px;color:#bdc1db;height:15px;width:15px;pointer-events:none}
      .lib-head #choose-folder{background:#aab9ff25;border:1px solid #b4bef269;color:#f6f6ff;padding:6px 12px;white-space:nowrap;border-radius:15px}
      dialog::-webkit-scrollbar,#shelf::-webkit-scrollbar{width:5px}
      dialog::-webkit-scrollbar-thumb,#shelf::-webkit-scrollbar-thumb{background:#acb5d85c;border-radius:9px}
      dialog::-webkit-scrollbar-button,#shelf::-webkit-scrollbar-button{display:none}
      dialog.shelf-open{
        --ink:#f2f1ff;--sub:#bec3de;--line:#adb6df38;--ac:#c3cafa;--knob:#30344e;--sun:#cbd2fe18;
        --paper:#24263c;inset:12px auto auto 12px;max-height:calc(100dvh - 24px);
        width:min(526px,calc(100vw - 24px));height:min(1060px,calc(100dvh - 24px));
        background:radial-gradient(ellipse at -10% 3%,#92547247,transparent 54%),radial-gradient(ellipse at 88% 54%,#596b9933,transparent 60%),linear-gradient(165deg,#222438e8,#181e36eb);
        color-scheme:dark;backdrop-filter:blur(35px) saturate(125%);border-color:#b3c1ee4d;
      }
      dialog.shelf-open[open]{display:flex;flex-direction:column;overflow:hidden}
      .shelf-open header{padding:12px 16px 9px 18px}
      .shelf-open header strong{font-size:15px}
      .shelf-open .logo{height:28px;width:28px}
      .shelf-open #settings{flex:1;min-height:0;padding:0 16px;display:flex;flex-direction:column}
      .shelf-open .tabs{margin-bottom:10px;background:#0d10214a}
      .shelf-open .tabs button[aria-pressed=true]{background:#acb7fb26;box-shadow:inset 0 0 0 1px #c0caff47;color:white}
      .shelf-open footer{flex:none;padding:7px 14px 8px 16px;min-height:34px}
      .shelf-open #status.error{color:#ffb5bd}
      #library{min-height:0;flex:1;display:flex;flex-direction:column}
      .directory{gap:4px;padding:4px 0 6px}
      #folder-name{max-width:38%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
      .directory button{padding:3px 5px;color:var(--ac);font-size:11px}
      .directory #copy-path{margin-left:auto}
      #chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:11px}
      .chip{border:1px solid #c3cbfa38;background:#d9dbff0c;border-radius:99px;color:#c2c7e1;gap:5px;
        white-space:pre;max-width:100%;overflow:hidden;font-size:12px;line-height:1.2;padding:5px 11px}
      .chip[data-filter^="#"],.total{font:600 12px/1.2 Consolas,monospace}
      .chip:hover{color:#fff;border-color:#c3cbfa88}
      .chip[aria-pressed=true]{background:#9daaf13b;color:white;border-color:#afb9ff8c}
      #shelf{overflow:auto;flex:1;min-height:0;overscroll-behavior:contain;margin:0 -9px 0 -3px;padding:2px 5px 9px 3px;scrollbar-width:thin;scrollbar-color:#bbc2ea70 transparent}
      #thumbs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:start}
      .tile{position:relative;min-width:0;border-radius:14px;overflow:hidden;outline:1px solid #d3d9ff14;
        background:#171827dc;transition:outline-color .14s,box-shadow .14s}
      .tile:hover,.tile:focus-within,.tile.selected{outline:2px solid #aebafaaf;box-shadow:0 3px 16px #05071440}
      .tile.selected{outline-color:#b9c3ff}
      .pick{display:block;width:100%;text-align:left;border-radius:inherit;color:#d5dbf0}
      .pick:hover{background:#1d2034;color:white}
      .poster{width:100%;display:block;aspect-ratio:16/9;object-fit:cover;background:linear-gradient(145deg,#535572,#2e344f);font-size:11px;text-align:center}
      .legend{display:flex;gap:8px;align-items:center;min-height:33px;padding:6px 10px 7px;background:#1516258c}
      .caption{flex:1;min-width:0;line-height:1.4;font-size:13px}
      .type{flex:none;font:600 10.5px/1.15 Consolas,monospace;color:#8de4ed;background:#e3e6ff1b;border-radius:5px;padding:3px 6px}
      .type[data-type=SCENE]{color:#d7c4ff}
      .type[data-type=IMAGE]{color:#a5edd0}
      .star{position:absolute;right:7px;top:7px;background:#131626a6;backdrop-filter:blur(9px);color:#e2e7ffb8;
        border:1px solid #ecedff38;border-radius:50%;height:30px;width:30px}
      .star svg{fill:none}
      .star[aria-pressed=true]{color:#ffe4a2}
      .star[aria-pressed=true] svg{fill:currentColor}
      .star:hover{color:white;background:#212437de}
      .star:focus-visible{outline-color:white}
      #empty{padding:56px 20px;text-align:center;color:#d3d8f1;line-height:1.7}
      .extras{border-top:1px solid var(--line);padding:4px 0;justify-content:flex-start;gap:4px}
      .extras button{font-size:11px}
      #count{margin-left:auto}
      @media(max-height:680px){
        .shelf-open header{padding-block:7px}.shelf-open .tabs{margin-bottom:7px}
        #chips{gap:4px;margin-bottom:7px}.chip{padding-block:4px}
        .directory{padding-block:2px}
      }
      #reset{padding:4px 6px;color:var(--ac);white-space:nowrap;font-size:12px}
    </style>
    <dialog aria-label="雾屿外观设置" lang="zh-CN">
      <header><span class="logo">${mark}</span><strong>雾屿</strong>
        <button role="switch" aria-label="启用美化" id="switch" title="启用美化"></button>
        <button id="close" aria-label="关闭面板" title="关闭 · Esc">×</button>
      </header>
      <fieldset id="settings">
        <div class="tabs"><button id="wall-tab" data-pane="wall" aria-pressed="true">壁纸与玻璃</button>
          <button data-pane="shape" aria-pressed="false">圆角与间距</button><button data-pane="library" aria-pressed="false">壁纸库</button></div>
        <section id="wall">
          <div class="pics">${palettes.map(([name],i)=>`<button data-scene="${i}" title="${name}" aria-label="${name}"></button>`).join("")}
            <button id="local" title="本地" aria-label="选择本地图片或视频"><span>＋</span></button>
            <input hidden type="file" id="photo" accept=".jpg,.jpeg,.png,.webp,.avif,.gif,.bmp,.mp4,.m4v,.mov,.webm,.mkv">
          </div>
          <div id="current" hidden>
            <div><b id="media-name"></b><small id="media-note"></small></div>
            <button id="play" hidden>暂停</button><button id="renew" hidden>重新连接</button>
          </div>
          ${["veil","fill","blur","y"].map(row).join("")}
        </section>
        <section id="shape" hidden>${["round","pill","gap","nav","segment","pad"].map(row).join("")}</section>
        <section id="library" hidden>
          <div class="lib-head">
            <svg viewBox="0 0 20 20" stroke="currentColor" stroke-width="1.6" fill="none"><circle cx="8" cy="8" r="5.8"/><path d="m12 12 6 6"/></svg>
            <input id="search" type="search" placeholder="搜索壁纸或标签" aria-label="搜索壁纸" autocomplete="off">
            <button id="choose-folder">选择文件夹</button>
          </div>
          <div class="directory"><span id="folder-name">Wallpaper Engine</span>
            <button id="copy-path" hidden>复制创意工坊路径</button>
            <button id="refresh" hidden>刷新</button><button id="forget" hidden>移除</button>
          </div>
          <input type="text" id="path" hidden readonly aria-label="创意工坊路径">
          <input type="file" webkitdirectory multiple id="dir-input" hidden>
          <input type="file" multiple id="multi-import" hidden accept=".jpg,.jpeg,.png,.webp,.avif,.gif,.bmp,.mp4,.m4v,.mov,.webm,.mkv">
          <div id="chips" role="group" aria-label="筛选壁纸"></div>
          <div id="shelf"><div id="thumbs"></div><div id="empty">正在读取壁纸库…</div></div>
          <div class="extras"><span>兼容导入</span><button id="legacy-file">图片或视频</button><button id="legacy-dir">文件夹</button><span id="count"></span></div>
        </section>
      </fieldset>
      <footer><span id="status" role="status"></span><button id="reset">恢复默认</button></footer>
    </dialog>`;
    panel = $("dialog");
    media=CCGWallpaper({$,root,state:()=>state,change,flush,status,demo});
    $("#legacy-file").onclick=()=>$("#photo").click();
    $("#legacy-dir").onclick=()=>$("#dir-input").click();
    for (const btn of $$("[data-pane]")) btn.onclick = () => {
      panel.classList.toggle("shelf-open",btn.dataset.pane==="library");
      if(btn.dataset.pane==="library")media.loadLibrary();
      for (const tab of $$("[data-pane]")) {
        tab.setAttribute("aria-pressed",String(tab === btn));
        $("#"+tab.dataset.pane).hidden = tab !== btn;
      }
    };
    for (const btn of $$("[data-scene]")) {
      btn.style.backgroundImage = 'url("' + scenes[btn.dataset.scene] + '")';
      btn.onclick = () => { media.clear(); state.scene = Number(btn.dataset.scene); state.photo=""; change(); };
    }
    for (const name of Object.keys(fields)) {
      $("#"+name).oninput = e => { state[name] = e.target.valueAsNumber; change(); };
      $("#"+name).onchange = flush;
    }
    $("#switch").onclick = () => { state.enabled = !state.enabled; change(); flush(); };
    $("#close").onclick = () => panel.close();
    $("#reset").onclick = () => { media.clear(); state = {...defaults}; change(); flush(); };
    panel.addEventListener("pointerdown", e => {
      if (e.target !== panel) return;
      const b=panel.getBoundingClientRect();
      if (e.clientX<b.left || e.clientX>b.right || e.clientY<b.top || e.clientY>b.bottom) panel.close();
    });
    panel.addEventListener("close",flush);
    window.addEventListener("pagehide",flush);
    window.addEventListener("keydown",e=>{
      if (e.altKey && e.shiftKey && e.code==="KeyG" && !e.repeat) {
        e.preventDefault(); e.stopPropagation(); togglePanel();
      } else if (panel.open && e.key==="Escape") {
        e.preventDefault(); e.stopPropagation(); panel.close();
      }
    },true);
    anchor=document.createElement("button");
    anchor.type = "button";
    anchor.id = "ccg-open";
    anchor.title = "雾屿 · 界面美化  Alt+Shift+G";
    anchor.setAttribute("aria-label","雾屿界面美化");
    anchor.setAttribute("data-tauri-no-drag","");
    anchor.innerHTML=mark;
    anchor.style.cssText="width:26px;height:26px;display:flex;align-items:center;justify-content:center;border-radius:50%;border:none;background:var(--bg-selected,#dde6f4);color:var(--action-text,#4268af);flex-shrink:0;padding:0;cursor:pointer;-webkit-app-region:no-drag";
    anchor.onclick = togglePanel;
    render();
  }
  function togglePanel() {
    if (panel.open) panel.close();
    else if (!document.querySelector('[role="dialog"][data-state="open"]')) panel.showModal();
  }
  function placeButton(nav) {
    const bar=nav.querySelector(":scope > .h-11");
    const collapse=bar?.querySelector("button:not(#ccg-open)");
    if (!collapse || (anchor.parentNode === bar && anchor.nextSibling === collapse)) return;
    collapse.before(anchor);
  }
  async function init(nav) {
    createPanel();
    placeButton(nav);
    new MutationObserver(() => placeButton(nav)).observe(nav,{childList:true});
    new ResizeObserver(() => {
      placeButton(nav);
      anchor.style.display = nav.clientWidth < 130 ? "none" : "flex";
    }).observe(nav);
    try {
      const saved = demo ? JSON.parse(localStorage.getItem(key) || "null") :
                           (await chrome.storage.local.get(key))[key];
      if (!dirty) { state=validated(saved); render(); }
      status(demo ? "仅预览 · 使用示例数据" : "支持本地图片和视频");
      await media.restore();
    } catch { status("仅本次生效，未能读取设置", true); }
    if(demo && document.getElementById('ccg-catalog')){
      if(!state.enabled){ state.enabled=true;render(); }
      togglePanel();
      $('[data-pane="library"]').click();
    }
  }
  // Wait for React to mount the CC Switch shell. Don't touch tray-panel or unrelated Tauri apps.
  const observer = new MutationObserver(findShell);
  function findShell() {
    const nav=document.querySelector("#root > .h-screen > nav.bg-sidebar:has(+ main#content-area)");
    if (!nav || !nav.querySelector('a[href="#main-content"]')) return;
    observer.disconnect();
    init(nav);
  }
  observer.observe(document.body,{childList:true,subtree:true});
  findShell();
})();
