// Bundled locally. Decode the video track only; no media URL or audio output.
import { Input, MP4, WEBM, MATROSKA, QTFF, BlobSource, VideoSampleSink } from 'mediabunny';

export async function openMovie(file, maxEdge = 2560) {
  if (typeof VideoDecoder !== 'function') throw Error('当前 WebView2 不支持视频解码');
  const input = new Input({
    formats:[MP4, WEBM, MATROSKA, QTFF],
    source:new BlobSource(file,{maxCacheSize:8*1024*1024})
  });
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d',{alpha:false});
  let sink, frames, disposed=false, playing=false, raf=0, pending=false;
  let clock=0, started=0, previous=0, due=0, duration=1/30;
  let onFailure=()=>{};
  const queue=[];
  function stop() {
    if(playing) clock+=performance.now()-started;
    playing=false;
    cancelAnimationFrame(raf);
  }
  function dispose() {
    if(disposed)return;
    disposed=true;stop();
    for(const frame of queue)frame.sample.close();
    queue.length=0;
    frames?.return().catch(()=>{});
    input.dispose();
  }
  function paint(sample) {
    sample.draw(context,0,0,canvas.width,canvas.height);
  }
  function failed() {
    if(!disposed){dispose();onFailure();}
  }
  // Decode a bounded number of samples independently of the display refresh rate.
  async function fill() {
    if(pending||disposed||!playing||queue.length>=3)return;
    pending=true;
    try {
      while(playing&&!disposed&&queue.length<3) {
        let frame=await frames.next();
        const loop=frame.done;
        if(loop&&!disposed){frames=sink.samples();frame=await frames.next();}
        if(disposed){frame.value?.close();return;}
        if(frame.done)throw Error('视频没有画面');
        const sample=frame.value;
        const delta=loop?duration:sample.timestamp-previous;
        due+=(delta>0?delta:duration)*1000;
        previous=sample.timestamp;
        if(sample.duration>0)duration=sample.duration;
        queue.push({sample,due});
      }
    } catch {failed();} finally {pending=false;}
  }
  function tick(now) {
    if(!playing||disposed)return;
    let elapsed=clock+now-started;
    // A stalled renderer must not build up unbounded decoder debt.
    if(elapsed-due>150){clock=elapsed=due;started=now;}
    let latest=null;
    while(queue.length && queue[0].due<=elapsed+1.5){
      latest?.close();
      latest=queue.shift().sample;
    }
    if(latest) {
      try {paint(latest);} catch {failed();return;} finally {latest.close();}
      fill();
    }
    raf=requestAnimationFrame(tick);
  }
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) throw Error('当前系统无法解码此视频，请尝试 H.264 或 VP9');
    const w = await track.getDisplayWidth(), h = await track.getDisplayHeight();
    const target=Math.min(maxEdge,Math.max(1280,Math.ceil(Math.max(innerWidth,innerHeight)*devicePixelRatio)));
    const scale = Math.min(1,target/Math.max(w,h));
    canvas.width = Math.max(1,Math.round(w*scale));
    canvas.height = Math.max(1,Math.round(h*scale));
    sink = new VideoSampleSink(track);
    frames = sink.samples();
    const first = await frames.next();
    if (first.done) throw Error('视频没有可读取的画面');
    try { previous=first.value.timestamp;duration=first.value.duration||1/30;paint(first.value); } finally { first.value.close(); }
    return {
      canvas, dispose, pause:stop,
      play(failed) {
        if (disposed || playing) return;
        playing=true;
        started=performance.now();
        onFailure=failed;
        fill();raf=requestAnimationFrame(tick);
      }
    };
  } catch(error) { dispose(); throw error; }
}
