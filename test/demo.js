const icons={
switch:"M5 8h14l-4-4M19 16H5l4 4",left:"M17 6l-6 6 6 6M10 6l-6 6 6 6",
terminal:"M4 5l7 7-7 7M13 18h7",apps:"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
settings:"M12 4a8 8 0 1 1 0 16 8 8 0 1 1 0-16M12 9a3 3 0 1 1 0 6 3 3 0 1 1 0-6M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
sliders:"M4 8h6m5 0h5M4 16h10m5 0h1M10 6h5v4h-5zM14 14h5v4h-5z",
plug:"M8 9V5m8 4V5M5 9h14M7 9v4q0 4 5 4t5-4V9m-5 8v4",
route:"M7 6h9q4 0 4 3t-4 3H8q-4 0-4 3t4 3h9M3 4h4v4H3zM17 16h4v4h-4z",
layers:"M3 8l9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5",
search:"M10 3a7 7 0 1 1 0 14 7 7 0 1 1 0-14M15 15l6 6",dots:"M4 12h.3m7.5 0h.3m7.5 0h.3",
info:"M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18M12 11v5m0-8v.1",
star:"M12 2Q12 12 2 12q10 0 10 10 0-10 10-10Q12 12 12 2Z",bars:"M4 19V9m6 10V4m6 15v-6m5 6V7",
box:"M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10",clock:"M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18M12 7v5l3 2",
key:"M14 4a5 5 0 1 1 0 10l-8 8H3v-4l7-7q-1-6 4-7",doc:"M5 3h14v18H5zM9 8h6M9 12h6M9 16h4",
grip:"M9 6h.1m5.8 0h.1M9 12h.1m5.8 0h.1M9 18h.1m5.8 0h.1"
};
const icon = n => `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${["grip","dots"].includes(n)?3:1.7}" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[n]}"/></svg>`;
document.querySelectorAll("[data-i]").forEach(e=>e.innerHTML=icon(e.dataset.i));
function nav(target,items) {
  document.querySelector(target).innerHTML=items.map(([title,id],i)=>`<button disabled class="rounded-control" ${title==="Codex"?'aria-current="page"':""} ${target==="#other"?'data-tour="nav-'+i+'"':""}>${icon(id)}${title}</button>`).join("");
}
nav("[data-tour=apps]",[["Claude Code","star"],["Codex","terminal"],["Gemini CLI","star"],["OpenCode","box"]]);
nav("#other",[["MCP","layers"],["技能","box"],["插件","plug"],["提示词","doc"],["会话","clock"],["授权中心","key"],["用量","bars"]]);
const profiles=[["工作空间","官方账号","W","#4268af","72"],["日常开发","通用接口","D","#187c72","86"],["本地推理","本机服务","L","#94622c","54"],["测试环境","自定义接口","T","#814aa6","63"]];
document.querySelector("#cards").innerHTML=profiles.map(([name,sub,logo,color,pct],i)=>`<div style="position:relative"><div class="group rounded-panel border ${i?"bg-surface border-border":"bg-direct-soft"}" data-tour="provider-card">
<div class="min-h-card"><span class="faint">${icon("grip")}</span><span class="bubble" style="color:${color}">${logo}</span><div><strong>${name}</strong>${i?"":'<span class="tag">当前使用</span>'}<div class="sub">${sub}</div></div>
<div class="spacer"></div><div class="quota">剩余 ${pct}%<div class="bar"><div style="width:${pct}%;color:${color}"></div></div></div>
<button disabled class="neutral rounded-control">${i?"切换":"详情"}</button><span class="faint">${icon("dots")}</span></div></div></div>`).join("");
document.querySelector("#demo-open").onclick=()=>document.querySelector("#ccg-open")?.click();
document.querySelector("#demo-theme").onclick=e=>{
  e.currentTarget.textContent=document.documentElement.classList.toggle("dark")?"浅色模式":"深色模式";
};
if(location.protocol==="file:"){
  for(const file of ["folder","decoder","library","gallery","wallpaper","glass"]){
    const js=document.createElement("script");
    js.async=false;
    js.src="extension/"+file+".js";
    document.head.appendChild(js);
  }
}
