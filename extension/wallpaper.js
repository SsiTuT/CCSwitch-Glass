function CCGWallpaper({$,root,state,change,flush,status,demo}) {
  const F=CCGFiles;
  let selection=0, scanning=0, source=null, active=null, fileInfo=null, lastFolder=null;
  let storageQueue=Promise.resolve(),pendingKey="",lastMark;
  const queue=(key,value)=> {
    const job=storageQueue.then(()=>F.store(key,value));
    storageQueue=job.catch(()=>{});
    return job;
  };
  const isHandle=ref=>!!ref && typeof ref.getFile==='function';
  const path=globalThis.CCGWorkshop || '';
  const live=document.createElement('div');
  live.id='ccg-film';
  live.setAttribute('aria-hidden','true');
  document.querySelector('#root > .h-screen:has(> #content-area)').append(live);
  const ui=$('#current');
  let lastKey='', errorText='';
  function render() {
    const s=state(), item=s.media;
    if(lastMark!==item?.key){lastMark=item?.key;gallery.highlight();}
    const playing=!!active?.movie && !document.hidden && s.enabled && !s.paused;
    if (playing) active.movie.play(()=>{
      errorText='视频读取中断，请重新选择文件';
      dispose(); render(); status(errorText,true);
    });
    else active?.movie?.pause();
    root.toggleAttribute('data-ccg-film',!!active?.movie && s.enabled);
    live.dataset.playing=String(playing);
    ui.hidden=!item;
    if(!item) { lastKey=''; return; }
    if (lastKey!==item.id) {
      $('#media-name').textContent=item.label;
      $('#media-name').title=item.label;
      lastKey=item.id;
    }
    $('#media-note').textContent=errorText || (item.kind+' · '+F.bytes(item.size)+(item.kind==='视频'?' · 静音':''));
    $('#play').hidden=!active?.movie;
    $('#play').textContent=s.paused?'播放':'暂停';
    $('#renew').hidden=!!active;
  }
  function dispose() {
    active?.movie?.dispose();
    if(active?.url) URL.revokeObjectURL(active.url);
    active=null;
    live.replaceChildren();
    root.removeAttribute('data-ccg-film');
  }
  function clear() {
    selection++;
    source=null; fileInfo=null; errorText='';
    dispose();
    state().media=null; state().paused=false; state().photo='';
    queue('active',null).catch(()=>{});
  }
  async function prepare(file,posterOnly) {
    if (F.video.test(file.name) && !posterOnly) {
      const movie=await CCGVideo.openMovie(file);
      try {return {movie,poster:F.picture(movie.canvas,512)};}
      catch(e) {movie.dispose();throw e;}
    }
    if (!F.image.test(file.name)) throw Error('请选择支持的图片或视频');
    const bmp=await createImageBitmap(file);
    try {
      const poster=F.picture(bmp,512);
      // Freeze scene/web preview images. No HTML, package or project scripts are executed.
      if(posterOnly) return {poster,url:F.picture(bmp,1920)};
      return {poster,url:URL.createObjectURL(file)};
    } finally {bmp.close();}
  }
  async function apply(entry,restore=null) {
    const token=++selection;
    let prepared;
    status('正在打开壁纸…');
    try {
      const file=await F.read(entry.source);
      if(token!==selection) return;
      prepared=await prepare(file,entry.posterOnly);
      if(token!==selection) {
        prepared.movie?.dispose();
        if(prepared.url?.startsWith('blob:')) URL.revokeObjectURL(prepared.url);
        return;
      }
      dispose();
      active=prepared;
      source=entry.source; errorText='';
      if(active.movie) live.replaceChildren(active.movie.canvas);
      const info=restore||{id:crypto.randomUUID(),label:entry.label,kind:entry.kind,key:entry.id,size:file.size,poster:active.poster};
      const s=state();
      s.media=info; s.photo='';
      if (!restore) s.paused=false;
      if(restore) { change(false); status(demo?'仅预览 · 使用示例数据':'已恢复本地壁纸');return; }
      $('#wall-tab').click();
      fileInfo={id:info.id,source:entry.source,posterOnly:!!entry.posterOnly};
      // Single files from the compatibility picker have no renewable handle.
      // Store only the selected File, never a base64 copy of a movie.
      change();flush();
      if (!isHandle(source)) status('正在保存所选文件的本地副本…');
      try {
        await queue('active',fileInfo);
        if(token===selection)status(isHandle(source)?'已记住文件位置':'已缓存所选文件');
      } catch {
        if(token===selection)status('存储空间不足或权限受限，仅本次生效',true);
      }
    } catch(err) {
      if(token!==selection) return;
      if (restore) { errorText='文件不可用，请重新连接';render(); }
      const reason=String(err?.message||'');
      status(/视频|系统|解码/.test(reason)?reason:'文件损坏、不可读或编码不受支持',true);
    }
  }
  function fromFile(ref) {
    if(!ref || !F.valid(ref.name)){status('请选择图片、MP4 或 WebM 文件',true);return;}
    apply({source:ref,label:ref.name,kind:F.video.test(ref.name)?'视频':'图片'});
  }
  async function openSingle() {
    if(!window.showOpenFilePicker) { $('#photo').click(); return; }
    try {
      const [ref]=await window.showOpenFilePicker({id:'ccg-single',multiple:false,types:[{
        description:'图片和视频',accept:{'image/*':['.jpg','.jpeg','.webp','.png','.gif','.bmp','.avif'],
        'video/*':['.webm','.mp4','.m4v','.mov','.mkv']}}]});
      if(ref)fromFile(ref);
    } catch(e) {
      if(e.name!=='AbortError') {status('使用兼容选择器');$('#photo').click();}
    }
  }
  const gallery=CCGGallery({$,onApply:selectEntry,save:queue,status,state});
  let workshop=[];
  async function selectEntry(entry) {
    if(!entry.cover) {pendingKey="";return apply(entry);}
    pendingKey=entry.id;
    status('首次播放请选择创意工坊 431960 目录');
    if(lastFolder?.kind==='directory') await rescan();else await openFolder();
  }
  async function scan(folder) {
    const token=++scanning;
    $('#count').textContent='正在读取目录…';
    try {
      const result=await F.catalog(folder,()=>token!==scanning);
      if(token!==scanning) return;
      lastFolder=folder;
      $('#forget').hidden=false;$('#refresh').hidden=false;
      $('#folder-name').textContent=folder.name || folder[0]?.webkitRelativePath.split('/')[0] || '本地文件夹';
      gallery.set(result);
      if(!result.length) status('没有找到支持的壁纸',true);
      else status('已连接 · 仅显示视频和图片');
      const pending=pendingKey;
      pendingKey="";
      queue('folder',folder.kind==='directory'?folder:null).catch(()=>status('下次打开时请重新选择目录'));
      if(pending){
        const entry=result.find(e=>e.id===pending);
        if(entry) await apply(entry); else status('该目录未找到所选项目，请重新选择',true);
      }
    } catch {
      if (token===scanning) {$('#count').textContent='读取失败';status('请检查文件夹读取权限',true);}
    }
  }
  async function openFolder() {
    if(!window.showDirectoryPicker) {$('#dir-input').click();return;}
    try {
      const folder=await window.showDirectoryPicker({mode:'read',id:'ccg-library',startIn:lastFolder?.kind==='directory'?lastFolder:'pictures'});
      await scan(folder);
    } catch(e) {
      if(e.name!=='AbortError') {status('请使用兼容目录选择器');$('#dir-input').click();}
      else {pendingKey="";status('可先复制创意工坊路径，再选择文件夹');}
    }
  }
  async function rescan() {
    if(lastFolder?.kind!=='directory') return openFolder();
    try {
      if(await lastFolder.requestPermission({mode:'read'})==='granted') return scan(lastFolder);
    } catch {}
    status('请重新选择文件夹以授权读取',true);
  }
  $('#local').onclick=openSingle;
  $('#photo').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)fromFile(f);};
  $('#dir-input').onchange=e=>{const files=[...e.target.files];e.target.value='';if(files.length) scan(files);};
  $('#choose-folder').onclick=openFolder;
  $('#refresh').onclick=rescan;
  $('#forget').onclick=()=>{
    scanning++;lastFolder=null;pendingKey="";
    gallery.set(workshop);
    $('#folder-name').textContent='Wallpaper Engine';
    $('#refresh').hidden=$('#forget').hidden=true;
    queue('folder',null).catch(()=>{});
    status('已断开目录，保留当前壁纸');
  };
  $('#play').onclick=()=>{state().paused=!state().paused;change();flush();};
  $('#renew').onclick=async()=>{
    if(!fileInfo)return openSingle();
    try {
      if(isHandle(fileInfo.source) && await fileInfo.source.requestPermission({mode:'read'})!=='granted') {
        status('需要读取权限，或点「本地」重新选取',true);return;
      }
      await apply(fileInfo,state().media);
    } catch {status('请点「本地」重新选取文件',true);}
  };
  $('#copy-path').hidden=!path;
  $('#copy-path').title=path;
  $('#copy-path').onclick=async()=>{
    try {
      await navigator.clipboard.writeText(path);
      status('路径已复制，在选择文件夹时粘贴');
    } catch { $('#path').hidden=false;$('#path').value=path;$('#path').select();status('按 Ctrl+C 复制目录路径'); }
  };
  document.addEventListener('visibilitychange',render);
  window.addEventListener('pagehide',()=>{active?.movie?.pause();});
  window.addEventListener('pageshow',render);
  let folderPromise;
  async function loadLibrary(){
    if(folderPromise || lastFolder) return;
    folderPromise=(async()=>{
      await gallery.ready;
      if ((!demo && path) || (demo && document.getElementById('ccg-catalog'))) {
        try {
          const data=demo?JSON.parse(document.getElementById('ccg-catalog').textContent):await chrome.runtime.sendMessage('ccg:workshop');
          if(Array.isArray(data)) workshop=data.filter(item=>item.format==='VIDEO' && item.cover?.startsWith('data:image/jpeg;base64,')).map(item=>({
            ...item,posterOnly:false,kind:'视频'
          }));
        } catch { /* A directory picker is always available without the optional index. */ }
      }
      if (scanning || lastFolder) return;
      if (!gallery.count) gallery.set(workshop);
      if(workshop.length)status('首次播放视频需连接创意工坊目录');
      const folder=await F.store('folder');
      if(!folder || lastFolder || scanning)return;
      lastFolder=folder;
      $('#folder-name').textContent=folder.name;
      $('#refresh').hidden=$('#forget').hidden=false;
      if(await folder.queryPermission({mode:'read'})==='granted') await scan(folder);
      else status('点「刷新」重新授权已选目录');
    })().catch(()=>{if(!gallery.count)gallery.set(workshop);});
  }
  return {render,clear,loadLibrary,
    image:()=>active?.url || state().media?.poster || '',
    async restore(){
      const saved=state().media;
      if(!saved) return;
      const token=selection;
      try {
        const record=await F.store('active');
        if(token!==selection) return;
        if(record?.id!==saved.id) throw Error();
        fileInfo=record;
        if(isHandle(record.source) && await record.source.queryPermission({mode:'read'})!=='granted'){
          errorText='请重新授权读取文件';render();return;
        }
        if(token===selection)await apply(record,saved);
      }catch{if(token===selection){errorText='请重新选择文件';render();}}
    }
  };
}
