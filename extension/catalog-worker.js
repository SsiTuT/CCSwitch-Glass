// Only this extension's own top-level CC Switch content script can request the local catalog.
chrome.runtime.onMessage.addListener((request,sender,sendResponse)=>{
  if(request!=='ccg:workshop' || sender.id!==chrome.runtime.id || sender.frameId!==0) return;
  const url=new URL(sender.url);
  if(!['https://tauri.localhost','http://tauri.localhost'].includes(url.origin) ||
     !['/','/index.html'].includes(url.pathname)) return;
  fetch(chrome.runtime.getURL('workshop.json')).then(r=>r.json()).then(sendResponse).catch(()=>sendResponse([]));
  return true;
});
