// No host access. Only read files returned by the user's file or directory picker.
const CCGFiles = (() => {
  const video = /\.(mp4|m4v|mov|webm|mkv)$/i;
  const image = /\.(png|jpe?g|webp|avif|gif|bmp)$/i;
  const valid = name => video.test(name) || image.test(name);
  const base = name => name.replace(/\.[^.]+$/,'');
  const bytes = n => n >= 1073741824 ? (n/1073741824).toFixed(2)+' GB' :
    n >= 1048576 ? (n/1048576).toFixed(1)+' MB' : Math.ceil(n/1024)+' KB';
  const read = ref => ref.kind==='file' ? ref.getFile() : Promise.resolve(ref);
  const picture = (source,width=384) => {
    const canvas=document.createElement('canvas');
    const scale=Math.min(1,width/Math.max(source.width,source.height));
    canvas.width=Math.max(1,Math.round(source.width*scale));
    canvas.height=Math.max(1,Math.round(source.height*scale));
    canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/webp',.8);
  };
  async function thumbnail(source) {
    const file=await read(source);
    if (video.test(file.name)) {
      const movie=await CCGVideo.openMovie(file,512);
      try {return picture(movie.canvas);} finally {movie.dispose();}
    }
    const bmp=await createImageBitmap(file,{resizeWidth:480,resizeQuality:'medium'});
    try {return picture(bmp);} finally {bmp.close();}
  }

  // One record for the active selection, one for the authorized library root.
  // The directory's contents are never copied into storage.
  let opening;
  function database() {
    if (!opening) opening=new Promise((resolve,reject)=>{
      const request=indexedDB.open('ccg-wallpapers-v2',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('refs');
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
    return opening;
  }
  async function store(name,value) {
    const db=await database();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('refs',value===undefined?'readonly':'readwrite');
      const obj=tx.objectStore('refs');
      const req=value===undefined ? obj.get(name) : value===null ? obj.delete(name) : obj.put(value,name);
      tx.oncomplete=()=>resolve(req.result);
      tx.onabort=()=>reject(tx.error);
    });
  }
  async function enumerate(folder,shouldStop) {
    const map=new Map();
    async function visit(dir,prefix) {
      for await (const item of dir.values()) {
        if(shouldStop()) return;
        const key=prefix+item.name;
        if(item.kind==='directory') await visit(item,key+'/');
        else if(valid(key) || item.name.toLowerCase()==='project.json') map.set(key.toLowerCase(),item);
      }
    }
    if(folder.kind==='directory') await visit(folder,'');
    else for(const file of folder) {
      const path=(file.webkitRelativePath||file.name).replace(/^[^/]+\//,'');
      if(valid(path) || /(^|\/)project\.json$/i.test(path)) map.set(path.toLowerCase(),file);
    }
    return map;
  }
  async function catalog(folder,shouldStop) {
    const files=await enumerate(folder,shouldStop);
    const items=[], projectDirs=new Set();
    for (const [path,ref] of files) {
      if (shouldStop()) return [];
      if (!/(^|\/)project\.json$/.test(path)) continue;
      const dir=path.slice(0,-12);
      const lookup=name=>{
        if (typeof name!=='string') return;
        const clean=name.replaceAll('\\','/').replace(/^(\.\/)+/,'').toLowerCase();
        if (!valid(clean) || clean.startsWith('/') || clean.includes(':') || clean.split('/').includes('..')) return;
        return files.get(dir+clean);
      };
      try {
        const meta=JSON.parse(await (await read(ref)).text());
        const type=String(meta.type||'').toLowerCase();
        if (type==='web'||type==='scene') {projectDirs.add(dir);continue;}
        const main=lookup(meta.file), preview=lookup(meta.preview);
        if(!main){projectDirs.add(dir);continue;}
        const source=main || preview;
        if (!source) continue;
        const label=typeof meta.title==='string' && meta.title.trim() || dir.split('/').at(-2) || folder.name || base(source.name);
        const kind=video.test(main.name)?'视频':'图片';
        const folderId=dir.split('/').at(-2) || folder.name || folder[0]?.webkitRelativePath?.split('/')[0] || label;
        const tags=[...new Set([meta.tags].flat().filter(t=>typeof t==='string' && t.trim()).map(t=>t.trim().slice(0,45)))];
        const id='we:'+(String(folderId).match(/^\d+$/)?folderId:meta.workshopid || folderId);
        const format=video.test(source.name)?'VIDEO':'IMAGE';
        items.push({id,format,tags:tags.length?tags:['Unspecified'],label,source,preview:preview||source,kind,posterOnly:!main});
        projectDirs.add(dir);
      } catch { /* Malformed metadata: offer plain image and video files instead. */ }
    }
    for(const [path,source] of files) {
      if(!valid(path)) continue;
      let dir=path.slice(0,path.lastIndexOf('/')+1);
      while(dir && !projectDirs.has(dir)) dir=dir.slice(0,dir.lastIndexOf('/',dir.length-2)+1);
      if(projectDirs.has(dir)) continue;
      items.push({id:'file:'+(folder.name||folder[0]?.webkitRelativePath?.split('/')[0]||'')+'/'+path,local:true,tags:[],
        format:video.test(path)?'VIDEO':'IMAGE',label:base(source.name),source,preview:source,kind:video.test(path)?'视频':'图片'});
    }
    return items.sort((a,b)=>a.label.localeCompare(b.label,'zh-CN',{numeric:true}));
  }
  return {video,image,valid,bytes,read,picture,thumbnail,store,catalog,base};
})();
