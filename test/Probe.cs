using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Text.Json;
using System.IO;
class Probe {
  [STAThread] static int Main(string[] args) {
    ApplicationConfiguration.Initialize();
    var win = new Form { Opacity=0,ShowInTaskbar=false,ClientSize=new Size(1140,720),AutoScaleMode=AutoScaleMode.None };
    var view = new WebView2{Dock = DockStyle.Fill};
    win.Controls.Add(view);
    int result=1;
    win.Shown+=async (_,_)=>{
      try {
        var dir=Path.GetFullPath(args[0]);
        var ext=args.Contains("staged")?Path.GetFullPath("preflight"):Path.Combine(dir,"extension");
        if(!args.Contains("file") && !args.Contains("policy") && !args.Contains("off"))
          Environment.SetEnvironmentVariable("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", "--embedded-browser-webview-enable-extension --load-extension=\""+ext+"\"");
        var env=await CoreWebView2Environment.CreateAsync(null,Path.GetFullPath("test-profile"));
        await view.EnsureCoreWebView2Async(env);
        var w=view.CoreWebView2; view.ZoomFactor=96.0/win.DeviceDpi;
        w.WebResourceRequested+=(_,e)=>{
          if(e.Request.Uri=="http://tauri.localhost/test/demo.js"){
            e.Response=env.CreateWebResourceResponse(new MemoryStream(File.ReadAllBytes(Path.Combine(dir,"test","demo.js"))),200,"OK","Content-Type: application/javascript; charset=utf-8");
            return;
          }
          if(e.ResourceContext!=CoreWebView2WebResourceContext.Document)return;
          string h=File.ReadAllText(Path.Combine(dir,"Preview.html")).Replace("<link rel=\"stylesheet\" href=\"extension/glass.css\">","");
          e.Response=env.CreateWebResourceResponse(new MemoryStream(System.Text.Encoding.UTF8.GetBytes(h)),200,"OK","Content-Type: text/html; charset=utf-8");
        };
        w.AddWebResourceRequestedFilter("http://tauri.localhost/*",CoreWebView2WebResourceContext.All);
        Task<string> js(string code)=>w.ExecuteScriptAsync(code);
        async Task check(string code){
          var ok=await js(code);
          Console.WriteLine((ok=="true"?"PASS ":"FAIL "+ok+" ")+code);
          if (ok!="true") throw new Exception(code);
        }
        async Task snap(string name) {
          await Task.Delay(280);
          using var f=File.Create(name+".png");
          await w.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
        }
        w.Navigate(args.Contains("file")?new Uri(Path.Combine(dir,args.Contains("offline")?"Gallery.html":"Preview.html")).AbsoluteUri:"http://tauri.localhost/");
        await Task.Delay(1000);
        await js(@"window.$ = x => document.querySelector(x);window.q=x=>$('#ccg-editor').shadowRoot.querySelector(x);
          window.slide=(id,n)=>{q(id).value=n;q(id).dispatchEvent(new Event('input'));q(id).dispatchEvent(new Event('change'))};
          window.card=()=>getComputedStyle($('[data-tour=provider-card]'));window.root=document.documentElement;");
        Console.WriteLine(await js("[location.href,root.dataset.ccg,!!$('#cards'),innerWidth,innerHeight]"));
        if(args.Contains("off")){ await check("!$('#ccg-open')");result=0;return; }
        await check("!!$('#ccg-open')");
        Console.WriteLine(await js("q('#status').textContent"));
        async Task selectFiles(string id,string path) {
          var value=await w.CallDevToolsProtocolMethodAsync("Runtime.evaluate",JsonSerializer.Serialize(new{expression="q('"+id+"')"}));
          using var parsed=JsonDocument.Parse(value);
          var objectId=parsed.RootElement.GetProperty("result").GetProperty("objectId").GetString();
          await w.CallDevToolsProtocolMethodAsync("DOM.setFileInputFiles",JsonSerializer.Serialize(new{objectId,files=new[]{path}}));
        }
        async Task waitFor(string code,int timeout=6000){
          for(int j=0;j<timeout/100;j++){if(await js(code)=="true")return;await Task.Delay(100);}
          Console.WriteLine(await js("[q('#status').textContent,q('#count').textContent,document.body.dataset.test,q('#media-note').textContent]"));
          await check(code);
        }
        if(args.Contains("profile")){
          await js(@"q('#reset').click();const orig=CanvasRenderingContext2D.prototype.drawImage;
          window.draws=[];
          CanvasRenderingContext2D.prototype.drawImage=function(...args){
            if(this.canvas.parentElement?.id==='ccg-film')draws.push(performance.now());
            return orig.apply(this,args);
          };");
          foreach(var mode in new[]{"static","glass","plain","paused"}){
            if(mode=="glass"){
              await selectFiles("#photo",args[Array.IndexOf(args,"profile")+1]);
              await waitFor("draws.length>6");
            }
            if(mode=="plain")await js("window.styleOff=document.createElement('style');styleOff.textContent='*{backdrop-filter:none!important}';document.head.append(styleOff)");
            if(mode=="paused")await js("styleOff.remove();q('#play').click()");
            await Task.Delay(1400);
            File.WriteAllText("profile-mode.txt",mode+" "+string.Join(",",env.GetProcessInfos().Select(p=>p.ProcessId).Append(Environment.ProcessId)));
            await js("draws.length=0");
            await Task.Delay(5700);
            Console.WriteLine(mode+await js(@"(()=>{const gaps=draws.slice(1).map((d,i)=>d-draws[i]).sort((a,b)=>a-b);return {fps:draws.length/5.7,p95:gaps[Math.floor(gaps.length*.95)],max:gaps.at(-1)}})()"));
            File.WriteAllText("profile-mode.txt","wait");
          }
          await js("q('#reset').click()");await Task.Delay(300);result=0;return;
        }
        if(args.Contains("bench")){
          await js(@"q('#reset').click();const orig=CanvasRenderingContext2D.prototype.drawImage;
          window.draws=[];window.costs=[];window.ticks=[];
          requestAnimationFrame(function frame(now){ticks.push(now);requestAnimationFrame(frame)});
          CanvasRenderingContext2D.prototype.drawImage=function(...args){
            const begin=performance.now();const r=orig.apply(this,args);
            if(this.canvas.parentElement?.id==='ccg-film'){draws.push(begin);costs.push(performance.now()-begin)}return r;
          };");
          await selectFiles("#photo",args[Array.IndexOf(args,"bench")+1]);
          await waitFor("draws.length>5");
          foreach(var mode in new[]{"glass","plain"}){
            if(mode=="plain")await js("let css=document.createElement('style');css.textContent='*{backdrop-filter:none!important}';document.head.append(css)");
            await js("draws.length=costs.length=ticks.length=0");
            await Task.Delay(3100);
            Console.WriteLine(mode+await js(@"(()=>{const duration=(ticks.at(-1)-ticks[0])/1000;const gaps=draws.slice(1).map((d,i)=>d-draws[i]).sort((a,b)=>a-b);return {fps:Math.round(draws.length/duration),raf:Math.round(ticks.length/duration),p95:gaps[Math.floor(gaps.length*.95)],avgCost:costs.reduce((x,y)=>x+y,0)/costs.length}})()"));
          }
          await js("q('#reset').click()");await Task.Delay(300);result=0;return;
        }
        if(args.Contains("large")){
          await js("let f=document.createElement('input');f.type='file';f.id='large-test';q('#library').append(f)");
          await selectFiles("#large-test",args[Array.IndexOf(args,"large")+1]);
          await js(@"(async()=>{
            const sample=q('#large-test').files[0];
            const movie=await CCGVideo.openMovie(sample);
            const test=()=>movie.canvas.toDataURL('image/webp',.2).slice(-300);
            const first=test();
            movie.play(()=>document.body.dataset.error='decode');
            await new Promise(r=>setTimeout(r,1200));
            document.body.dataset.test=String(test()!==first);
            movie.dispose();
          })().catch(e=>document.body.dataset.error=e.name)");
          await waitFor("!!document.body.dataset.test || !!document.body.dataset.error",10000);
          Console.WriteLine(await js("[q('#large-test').files[0].size,document.body.dataset.test,document.body.dataset.error]"));
          await check("document.body.dataset.test==='true' && !document.body.dataset.error");
          result=0;return;
        }
        if(args.Contains("readmovie")){
          await waitFor("!!$('#ccg-film canvas')");
          await check("$('#ccg-film').dataset.playing==='true'");
          await js("q('#reset').click()");await Task.Delay(300);
          result=0;return;
        }
        if(args.Contains("index")){
          if(!args.Contains("offline")) await js("$('#ccg-open').click();q('[data-pane=library]').click()");
          await waitFor("q('#thumbs').childElementCount===93",4500);
          await waitFor("q('#thumbs img').naturalWidth===480");
          await check("q('#chips [data-filter=all]').innerText.includes('93')");
          await check("q('#thumbs .tile').offsetWidth>200 && q('#shelf').scrollHeight>q('#shelf').clientHeight");
          await js("q('#chips [data-filter=VIDEO]').click()");
          await check("q('#thumbs').childElementCount===93");
          await check("!q('[data-filter=WEB]') && !q('[data-filter=SCENE]') && !q('[data-type=WEB]') && !q('[data-type=SCENE]')");
          await js("q('#chips [data-filter=all]').click();q('#thumbs .star').click();q('#chips [data-filter=stars]').click()");
          await check("q('#thumbs').childElementCount==="+(args.Contains("unstar")?"0":"1"));
          await Task.Delay(300);
          result=0;return;
        }
        if(args.Contains("actual")){
          await js("q('#reset').click();$('#ccg-open').click();q('[data-pane=library]').click()");
          await selectFiles("#dir-input",args[Array.IndexOf(args,"actual")+1]);
          await waitFor("q('#count').textContent.startsWith('93 ')",12000);
          await waitFor("!q('#refresh').hidden");
          await js("q('#chips [data-filter=VIDEO]').click()");
          await check("q('#count').textContent.startsWith('93 ')");
          await check("!q('[data-filter=WEB]') && !q('[data-filter=SCENE]')");
          await js("q('#forget').click();q('#wall-tab').click()");
          await selectFiles("#photo",args[Array.IndexOf(args,"actual")+2]);
          await waitFor("!!$('#ccg-film canvas')",12000);
          await Task.Delay(900);
          await check("$('#ccg-film').dataset.playing==='true' && q('#media-note').textContent.includes('静音')");
          Console.WriteLine(await js("q('#media-note').textContent"));
          await waitFor("q('#status').textContent.includes('已缓存')",14000);
          result=0;return;
        }
        if(args.Contains("movie")){
          await js("q('#reset').click();$('#ccg-open').click();q('[data-pane=library]').click()");
          await check("!q('#library').hidden && q('#wall').hidden");
          var fixture=Convert.ToBase64String(File.ReadAllBytes(Path.Combine(dir,"test","sample.webm")));
          await js("window.sampleBytes=Uint8Array.from(atob('"+fixture+"'),c=>c.charCodeAt(0))");
          await js(File.ReadAllText(Path.Combine(dir,"test","media-test.js")));
          await waitFor("document.body.dataset.test==='ready'");
          await Task.Delay(350);
          Console.WriteLine(await js("[q('#count').textContent, q('#thumbs').childElementCount]"));
          if(args.Contains("file")){
            await check("q('#count').textContent.startsWith('5 ') && !document.body.dataset.insecure");
            await snap("library");
            await js("q('#chips [data-filter=VIDEO]').click()");
            await check("q('#thumbs').childElementCount===1");
            await js("q('#thumbs .pick').click()");
          } else {
            await js("let dt=new DataTransfer();dt.items.add(new File([testClip],'test.webm',{type:'video/webm'}));q('#photo').files=dt.files;q('#photo').dispatchEvent(new Event('change'))");
          }
          await waitFor("!!$('#ccg-film canvas')");
          await check("q('#wall-tab').getAttribute('aria-pressed')==='true' && getComputedStyle($('#ccg-film')).display==='block'");
          await js("window.paint=()=>$('#ccg-film canvas').toDataURL('image/webp').slice(-250);window.first=paint()");
          await Task.Delay(420);
          await check("paint()!==first");
          await snap("film");
          await js("q('#play').click(); window.paused=paint()");
          await Task.Delay(480);
          await check("paint()===paused && $('#ccg-film').dataset.playing==='false'");
          await js("q('#play').click()");
          await Task.Delay(1600);
          await js("window.first=paint()");
          await Task.Delay(340);
          await check("paint()!==first && $('#ccg-film').dataset.playing==='true'");
          view.Visible=false;
          await Task.Delay(400);
          await check("document.hidden && $('#ccg-film').dataset.playing==='false'");
          view.Visible=true;
          await Task.Delay(400);
          await check("!document.hidden && $('#ccg-film').dataset.playing==='true'");
          await js("q('#switch').click()");
          await check("getComputedStyle($('#ccg-film')).display==='none' && $('#ccg-film').dataset.playing==='false'");
          await js("q('#switch').click()");
          await Task.Delay(400);
          result=0;return;
        }
        if(args.Contains("read")){
          await check("q('#gap').value==='21' && q('#blur').value==='9' && q('#local').getAttribute('aria-pressed')==='true'");
          result=0;return;
        }
        await js("q('#reset').click()");
        await Task.Delay(100);
        await check("card().backdropFilter.includes('18px') && card().borderRadius==='18px'");
        await js("slide('#blur',0)");
        await check("card().backdropFilter==='none'");
        await js("slide('#blur',18)");
        await check("getComputedStyle($('.h-screen')).backgroundImage.includes('data:image/svg')");
        await check("getComputedStyle($('#cards').children[1]).marginTop==='12px'");
        await check("getComputedStyle($('[data-tour=apps]')).rowGap==='3px'");
        await snap("day");
        await js("$('#ccg-open').click()");
        await check("q('dialog').open && q('dialog').scrollHeight<=q('dialog').clientHeight+1");
        await snap("panel");
        await js("q('[data-scene=\"1\"]').click();q('[data-pane=shape]').click();slide('#gap',21);slide('#pill',12);slide('#round',30);slide('#segment',9);slide('#nav',5);slide('#pad',15);");
        await check("getComputedStyle($('#cards').children[1]).marginTop==='21px' && card().borderRadius==='30px' && getComputedStyle($('.neutral')).borderRadius==='12px'");
        await check("getComputedStyle($('[data-tour=mode-tabs]')).columnGap==='9px' && getComputedStyle($('.min-h-card')).paddingTop==='15px'");
        await js("q('#close').click();$('#demo-theme').click();$('#ccg-open').click()");
        await snap("shape");
        await js("q('#switch').click()");
        await check("root.dataset.ccg==='off' && card().backdropFilter==='none'");
        await js("q('#switch').click();q('[data-pane=wall]').click();slide('#blur',9);slide('#veil',28);slide('#fill',63);slide('#y',71);");
        await check("card().backdropFilter.includes('9px')");
        await js(@"(function(){const c=document.createElement('canvas');c.width=640;c.height=480;const ctx=c.getContext('2d');let g=ctx.createLinearGradient(100,100,500,400);g.addColorStop(0,'#a486e5');g.addColorStop(1,'#8febda');ctx.fillStyle=g;ctx.fillRect(0,0,640,480);c.toBlob(b=>{let f=new File([b, new Uint8Array(26*1024*1024)],'test.png',{type:'image/png'});let d=new DataTransfer();d.items.add(f);q('#photo').files=d.files;q('#photo').dispatchEvent(new Event('change'))})})()");
        await Task.Delay(460);
        await check("getComputedStyle($('.h-screen')).backgroundImage.includes('blob:')");
        await check("!q('#status').classList.contains('error')");
        await js("q('#close').click()");
        await snap("photo");
        if(!args.Contains("file")){
          w.Navigate("http://tauri.localhost/Preview.html?tray");
          await Task.Delay(550);
          await check("!!document.querySelector('#cards') && !document.querySelector('#ccg-open')");
        }
        result=0;
      } catch(Exception e) {Console.WriteLine(e);}
      finally {win.Close();}
    };
    Application.Run(win);return result;
  }
}
