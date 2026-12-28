(async()=>{
  const signal=msg=>document.body.dataset.test=msg;
  const items = new DataTransfer();
  function file(path,data,type) {
    const f=new File([data],path.split('/').at(-1),{type});
    Object.defineProperty(f,'webkitRelativePath',{value:'wallpaper/'+path});
    items.items.add(f);
  }
  const c=document.createElement('canvas');
  c.width=480;c.height=280;
  const ctx=c.getContext('2d');
  function draw(t){
    const gradient=ctx.createLinearGradient(0,0,480,280);
    gradient.addColorStop(0,'hsl('+((t*4+185)%360)+',75%,66%)');
    gradient.addColorStop(1,'hsl('+((t*4+245)%360)+',76%,76%)');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,480,280);
    ctx.fillStyle='#ffe7a0';ctx.beginPath();ctx.arc(220+Math.sin(t/5)*110,128,58,0,Math.PI*2);ctx.fill();
  }
  const blob=()=>new Promise(r=>c.toBlob(r));
  draw(24);
  const clip=new Blob([window.sampleBytes],{type:'video/webm'});
  window.testClip=clip;
  file('001/project.json',JSON.stringify({type:'VIDEO',file:'../not-allowed.mp4',preview:'preview.png',title:'云层剪影'}),'application/json');
  file('001/preview.png',await blob(),'image/png');
  file('002/project.json',JSON.stringify({type:'Video',file:'test.webm',preview:'preview.png',title:'晨曦 · 循环视频'}),'application/json');
  file('002/test.webm',clip,clip.type);
  file('002/preview.png',await blob(),'image/png');
  file('003/project.json',JSON.stringify({type:'Scene',file:'scene.json',preview:'preview.png',title:'山谷'}),'application/json');
  file('003/preview.png',await blob(),'image/png');
  file('004/project.json',JSON.stringify({type:'web',file:'index.html',preview:'preview.png',title:'清晨海岸'}),'application/json');
  file('004/index.html','<script>document.body.dataset.insecure=1</script>','text/html');
  file('004/preview.png',await blob(),'image/png');
  for(let i=0;i<4;i++){draw(i*12);file('照片/'+['月光','暖色','流云','水色'][i]+'.png',await blob(),'image/png');}
  const input=q('#dir-input');
  // The test-only synthetic file list keeps relative paths in the page world.
  input.files=items.files;
  input.dispatchEvent(new Event('change'));
  signal('ready');
})().catch(err=>{document.body.dataset.test=String(err)})
