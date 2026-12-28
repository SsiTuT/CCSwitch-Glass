function CCGGallery({$,onApply,save,status,state}) {
  const F=CCGFiles;
  let items=[],filter='all',favorite=new Set(),revision=0,showMore=false,queryTimer;
  const cards=$('#thumbs'), chips=$('#chips'), scroll=$('#shelf');
  const counts=new Map(), cache=new WeakMap(), elements=new WeakMap();
  const busy=new WeakSet();
  const starSvg='<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 3.05 6.37 7 .93-5.14 4.86L18.2 21 12 17.61 5.8 21l1.29-6.84L1.95 9.3l7-.93L12 2Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  const create=(type,cls,parent,txt)=>{
    const el=document.createElement(type);
    if(cls) el.className=cls;
    if(txt!==undefined) el.textContent=txt;
    if(type==='button') el.type='button';
    parent.append(el);return el;
  };
  const ready=F.store('favoriteIds').then(ids=>{
    if(!revision && Array.isArray(ids)) favorite=new Set(ids.filter(s=>typeof s==='string'));
  }).catch(()=>{});
  let running=0;
  const waiting=new Set();
  const observer=new IntersectionObserver(changes=>{
    for(const event of changes) {
      if(event.isIntersecting) waiting.add(event.target);
      else waiting.delete(event.target);
    }
    pump();
  },{root:scroll,rootMargin:'240px 0px'});
  function pump() {
    while(running<2 && waiting.size){
      const img=waiting.values().next().value;
      waiting.delete(img);
      if(!img.isConnected || img.hasAttribute('src') || busy.has(img)) continue;
      const item=elements.get(img);
      if(!item) continue;
      if(item.cover || cache.has(item)) {
        img.src=item.cover||cache.get(item);observer.unobserve(img);continue;
      }
      running++;busy.add(img);
      F.thumbnail(item.preview).then(url=>{
        cache.set(item,url);
        if(img.isConnected)img.src=url;
      }).catch(()=>{img.alt='无预览';}).finally(()=>{
        busy.delete(img);observer.unobserve(img);running--;pump();
      });
    }
  }
  function matches(e){
    switch(filter) {
      case 'all':return true;
      case 'stars':return favorite.has(e.id);
      case 'local':return e.local;
      case 'covers':return e.posterOnly;
      default:return filter.startsWith('#')?e.tags.includes(filter.slice(1)):e.format===filter;
    }
  }
  function renderChips() {
    chips.replaceChildren();
    function chip(value,label,total){
      const button=create('button','chip',chips,label);
      button.dataset.filter=value;
      if(total!==undefined)create('span','total',button,'('+total+')');
      button.setAttribute('aria-pressed',String(value===filter));
      button.onclick=()=>{filter=value;draw();};
      return button;
    }
    chip('all','全部',items.length);
    chip('stars','★  收藏',items.filter(e=>favorite.has(e.id)).length);
    chip('VIDEO','视频');
    if(items.some(e=>e.format==='IMAGE')) chip('IMAGE','图片');
    if(items.some(e=>e.local)) chip('local','本地');
    const add=chip('import','本地导入');
    add.onclick=()=>$('#multi-import').click();
    const tags=[...counts.keys()].sort((a,b)=>counts.get(b)-counts.get(a)||a.localeCompare(b));
    for(const name of tags.slice(0,showMore?undefined:5)){
      const btn=chip('#'+name,'#'+name);
      btn.title=name+' · '+counts.get(name);
    }
    if(tags.length>5) {
      const more=chip('more',showMore?'收起':'+'+(tags.length-5));
      more.onclick=()=>{showMore=!showMore;renderChips();};
    }
  }
  function starStyle(star,item) {
    const yes=favorite.has(item.id);
    star.setAttribute('aria-pressed',String(yes));
    star.title=yes?'取消收藏':'收藏';
    star.setAttribute('aria-label',star.title+' '+item.label);
  }
  function draw(reset=true) {
    renderChips();
    const query=$('#search').value.trim().toLowerCase();
    const list=items.filter(e=>matches(e) && (!query || [e.label,e.kind,...e.tags].join(' ').toLowerCase().includes(query)));
    const top=reset?0:scroll.scrollTop;
    observer.disconnect();waiting.clear();cards.replaceChildren();
    $('#count').textContent=list.length+' 项';
    $('#empty').hidden=!!list.length;
    if(!list.length) $('#empty').textContent=items.length?
      filter==='stars'&&!query?'还没有收藏。点封面右上角的星标即可收藏。':'没有匹配的壁纸，试试其他分类或关键词。':
      '选择 Wallpaper Engine 目录或导入本地图片和视频。';
    const group=document.createDocumentFragment();
    for(const item of list){
      const tile=create('article','tile',group);
      tile.dataset.id=item.id;
      const pick=create('button','pick',tile);
      pick.title=item.label+(item.posterOnly?' · 仅使用静态预览图':item.cover?' · 首次播放需连接目录':'');
      pick.setAttribute('aria-label',pick.title);
      const photo=create('img','poster',pick);
      photo.alt='';photo.decoding='async';photo.draggable=false;
      elements.set(photo,item);
      const legend=create('div','legend',pick);
      create('span','caption',legend,item.label);
      const tag=create('small','type',legend,item.format);
      tag.dataset.type=item.format;
      pick.onclick=()=>onApply(item);
      const star=create('button','star',tile);
      star.innerHTML=starSvg;starStyle(star,item);
      star.onclick=()=>{
        if(favorite.has(item.id))favorite.delete(item.id);else favorite.add(item.id);
        revision++;
        save('favoriteIds',[...favorite]).catch(()=>status('收藏保存失败，当前窗口仍可使用',true));
        if(filter==='stars')draw(false);
        else {starStyle(star,item);renderChips();}
      };
    }
    cards.append(group);
    scroll.scrollTop=top;
    for(const img of cards.querySelectorAll('img'))observer.observe(img);
    highlight();
  }
  function highlight(){
    for(const el of cards.children)el.classList.toggle('selected',el.dataset.id===state().media?.key);
  }
  function set(list,preferred='all'){
    items=list.filter(e=>['VIDEO','IMAGE'].includes(e.format) && !e.posterOnly);counts.clear();showMore=false;filter=preferred;
    for(const entry of items)for(const tag of entry.tags)counts.set(tag,(counts.get(tag)||0)+1);
    $('#search').value='';draw();
  }
  $('#search').oninput=()=>{clearTimeout(queryTimer);queryTimer=setTimeout(draw,140);};
  $('#multi-import').onchange=e=>{
    const added=[];
    for(const source of e.target.files){
      if(!F.valid(source.name))continue;
      const isVideo=F.video.test(source.name);
      const entry={id:'import:'+source.name+'-'+source.size+'-'+source.lastModified,label:F.base(source.name),
        format:isVideo?'VIDEO':'IMAGE',kind:isVideo?'视频':'图片',local:true,tags:[],source,preview:source};
      added.push(entry);
    }
    e.target.value='';
    if(!added.length)return;
    const keys=new Set(added.map(i=>i.id));
    set([...added,...items.filter(i=>!keys.has(i.id))],'local');
    status('已加入 '+added.length+' 项 · 仅当前窗口');
  };
  return {set,ready,highlight,get count(){return items.length;}};
}
