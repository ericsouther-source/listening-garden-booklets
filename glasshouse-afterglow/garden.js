'use strict';
const $=id=>document.getElementById(id), root=window.catalog;
window.pairData={};window.fieldData={};
const cache=new Map(), loads=new Map(), hidden=new Set();
const copy=[
'The four-bar question keeps its gait. Switch as the refrain arrives and hear how the changed harmony makes the familiar line keep calling.',
'The three-bar hook leans across the beat. Listen for how the lower replies and longer endings change what you expect to hear next.',
'The octave leap still flashes through the arcade. In the long-note middle, notice what the sustained tones do to that restless momentum.',
'A longer note leaves you time to hear its body. Follow the melody as the interlude gives it to another voice.',
'The familiar material loosens into grains. Follow the bass and pulse while the upper line starts to come apart.',
'The main hook continues while what supports it changes. Listen for the counterline dropping and the space left by the withdrawing accompaniment.',
'Listen for the upper answers arriving at the second refrain. A small bit of warmth changes what the quieter space afterwards means.',
'The rising gesture carries into the coda. In the shadow arrangement, listen for the bass arrival that never comes.'
];
const ap=new Audio(); ap.preload='metadata';
const castCache=new Map();let rawButton,rawHover=false,hoverEnabled=false,hoverTimer,castVoice=null,castToken=0;
let t=0,e=0,mode='full',ctx,master,sources=[],gains=[],running=false,off=0,started=0,loop=false,serial=0;
let inspectVoice='hook', rememberedVolume=.8, viewerFallback=false, inViewer=false;
let closeView=true, cameraZoom=1;
let yaw=0.58,pitch=.21,displayTime=0,dirty=true,lastDraw=0,drag=null,seekDown=false;
const canvas=$('sphere'), g=canvas.getContext('2d'), radio=$('follow');
const name=k=>k.replace(/-/g,' '), short=f=>Math.floor(f/60)+':'+String(Math.floor(f%60)).padStart(2,'0');
const tr=()=>root.tracks[t], color=(k)=>{
const list=['kick','snare','hat','bass','hook','reply','arp','pad-left','pad-right','grain','grains'];
const colors=e?['#e6ce77','#ff9a80','#efbe8f','#b1df9e','#ff9ec4','#a5bfff','#cbb0f8','#8fe0d3','#a5e0f2','#efb6e9','#efb6e9']:['#63540c','#ad381e','#745425','#376120','#b82550','#294794','#664399','#0c6f63','#1f6080','#7d3a78','#7d3a78'];
const i=list.indexOf(k);return colors[i<0?((k.charCodeAt(0)+k.length)%colors.length):i];
};
function script(src){if(!loads.has(src)){loads.set(src,new Promise((yes,no)=>{const s=document.createElement('script');s.src=src;s.onload=yes;s.onerror=()=>{s.remove();loads.delete(src);no(new Error(src));};document.head.append(s);}));}return loads.get(src);}
function loadField(n){return fieldData[n]?Promise.resolve():script('assets/pairs/'+n+'-field.js');}
async function contextReady(){
 ctx ||= new (window.AudioContext||window.webkitAudioContext)();
 if(!master){master=ctx.createGain();master.gain.value=Number($('volume').value);master.connect(ctx.destination);}
 if(ctx.state!=='running')await ctx.resume();
}
async function buffers(n){
 await contextReady();
 if(!cache.has(n)) {
   if(!pairData[n])await script('assets/pairs/'+n+'.js');
   const bb=await Promise.all(pairData[n].map(s=>ctx.decodeAudioData(Uint8Array.from(atob(s),x=>x.charCodeAt(0)).buffer)));
   cache.set(n,bb);
 }
 return cache.get(n);
}
function length(){return mode==='pair'?tr().duration:tr().editions[e].seconds;}
function pos(){if(mode==='full')return ap.currentTime||off;
 const z=off+(running?Math.max(0,ctx.currentTime-started):0);
 return running&&loop?z%length():Math.min(length(),z);}
function absTime(){return mode==='pair'?tr().start+pos():pos();}
function update(){
 const p=pos(),x=absTime();
 if(!seekDown)$('seek').value=p;$('seek').setAttribute('aria-valuetext',short(x));$('time').textContent=short(x);
 if(radio.checked){displayTime=x;dirty=true;}
}
function clearCastButton(){
 if(rawButton){rawButton.textContent=rawButton.dataset.idle||'Play '+rawButton.dataset.role;rawButton.setAttribute('aria-pressed','false');rawButton=null;}
 rawHover=false;
}
function stopRaw(){
 ++castToken;
 const voice=castVoice;castVoice=null;voice?.cursor?.setAttribute('opacity','0');clearCastButton();
 if(!voice)return;
 const now=ctx.currentTime;
 if(now<voice.start){voice.source.stop(now);return;}
 const end=Math.min(now+.021,voice.end);
 if(end<=now)return;
 const gain=voice.gain.gain;
 const age=now-voice.start,left=voice.end-now;
 const instantaneous=.8*Math.min(1,Math.max(0,age/voice.attack),Math.max(0,left/voice.release));
 if(gain.cancelAndHoldAtTime)gain.cancelAndHoldAtTime(now);
 else {gain.cancelScheduledValues(now);gain.setValueAtTime(instantaneous,now);}
 gain.linearRampToValueAtTime(0,end);voice.source.stop(end);
}
function haltPair(keep=true){if(keep&&mode==='pair')off=pos();for(const s of sources){s.onended=null;s.stop();}sources=[];gains=[];running=false;}
function audioOff(){++serial;haltPair();ap.pause();stopRaw();$('play').textContent='Play';}
function runAt(bb,p){
 stopRaw();haltPair(false);off=p>=length()?0:p;started=ctx.currentTime+.035;
 bb.forEach((b,i)=>{const s=ctx.createBufferSource(),v=ctx.createGain();s.buffer=b;s.loop=loop;s.loopEnd=length();v.gain.value=+(i===e);s.connect(v).connect(master);s.start(started,off);sources.push(s);gains.push(v);
 if(!i)s.onended=()=>{if(sources[0]===s){haltPair(false);off=length();$('play').textContent='Play';update();}};});
 running=true;$('play').textContent='Pause';update();
}
function trackStyle(){
 const a=tr().editions, picker=$('viewer-track');
 $('viewer-playlist-name').textContent=e?'What the Light Left Behind':'Glasshouse Afterglow';
 picker.replaceChildren(...root.tracks.map((r,k)=>{
  const li=document.createElement('li'),button=document.createElement('button');button.textContent=r.n+' / '+r.editions[e].title;button.setAttribute('aria-current',String(k===t));
  button.onclick=()=>{if(k===t){if(ap.paused)activation();}else full(k,e,0,true);picker.children[k].firstElementChild?.focus({preventScroll:true});};
  li.append(button);return li;
 }));
 $('previous-track').disabled=t===0;$('next-track').disabled=t===root.tracks.length-1;

 document.body.classList.toggle('shadow',e===1);document.querySelector('.sleeve figcaption span').textContent=(e?'02':'01')+' / 02';$('cover').src='assets/cover-'+e+'.jpg';$('cover').alt=e?'What the Light Left Behind cover':'Glasshouse Afterglow cover';
 $('piece').textContent=a[e].title;$('prompt').textContent=copy[t];$('kicker').textContent='Bay '+tr().n+' / '+tr().label;
 ['light','shadow'].forEach((id,i)=>$(id).setAttribute('aria-pressed',String(i===e)));
 document.querySelectorAll('[data-full]').forEach(el=>el.setAttribute('aria-current',String(mode==='full'&&el.dataset.full===t+'-'+e)));
 $('scope-note').textContent=mode==='pair'?'Matched passage / switch without restarting':'Full track / '+(e?'What the Light Left Behind':'Afterglow');
 $('range').textContent=mode==='pair'?short(tr().start)+'–'+short(tr().start+tr().duration):short(length());
 $('seek').max=length();$('sections').replaceChildren(...a[e].sections.map(s=>{
  const b=document.createElement('button');b.textContent=short(s.start_s)+' '+name(s.id);b.title='Open this section in the full track';b.onclick=()=>full(t,e,s.start_s,false);return b;
 }));
 const current=tr().n;$('voices').replaceChildren();$('status').textContent='';
 loadField(current).then(()=>{if(tr().n===current){voiceControls();dirty=true;}}).catch(()=>{$('status').textContent='The field file could not be opened.';});
 update();dirty=true;
}
function voiceControls(){
 const f=fieldData[tr().n]?.[e]||{};
 $('voices').replaceChildren(...Object.keys(f).map(k=>{
  const el=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.checked=!hidden.has(k);box.onchange=()=>{if(box.checked)hidden.delete(k);else hidden.add(k);dirty=true;};const inspect=document.createElement('button');inspect.type='button';inspect.textContent=name(k);inspect.style.color=color(k);inspect.title='Inspect authored coordinates for '+name(k);inspect.onclick=()=>{inspectVoice=k;dirty=true;};el.append(box,inspect);return el;
 }));
}
function choose(k){full(k,e,0,false);if(!inViewer)$('listen').scrollIntoView({block:'start'});}
function full(k,n,at=0,go=true){audioOff();t=k;e=n;mode='full';off=at;displayTime=at;ap.src=tr().editions[e].file;
 ap.currentTime=at; ap.loop=loop; ap.volume=Number($('volume').value);trackStyle();
 if(go)ap.play().catch(()=>{$('status').textContent='Press Play to start the full track.';});
}
async function activation(){
 stopRaw();if(mode==='full'){if(ap.paused)await ap.play();else ap.pause();return;}
 if(running){++serial;haltPair();$('play').textContent='Play';update();return;}
 const token=++serial,n=tr().n;
 $('status').textContent='Opening both arrangements…';
 try{const bb=await buffers(n);if(token!==serial)return;runAt(bb,off);$('status').textContent='';}
 catch{$('status').textContent='Audio could not open. Keep the Full Review folder together when opening this page.';}
}
function edition(n){
 if(n===e)return;
 if(mode==='full'){full(t,n,ap.currentTime,!ap.paused);return;}
 e=n;trackStyle();
 if(running)gains.forEach((v,i)=>{const p=v.gain,time=ctx.currentTime;if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(time);else{const x=p.value;p.cancelScheduledValues(time);p.setValueAtTime(x,time);}
 p.linearRampToValueAtTime(+(i===e),time+.025);});
}
function seekTo(p){if(mode==='full'){ap.currentTime=p;off=p;}else if(running){if(p>=length()){haltPair(false);off=length();$('play').textContent='Play';}else runAt(cache.get(tr().n),p);}else off=p;update();}
$('play').onclick=()=>activation().catch(()=>{$('status').textContent='The track could not play.';});
$('back').onclick=()=>seekTo(0);
$('light').onclick=()=>edition(0);$('shadow').onclick=()=>edition(1);
$('loop').onclick=()=>{const p=pos();loop=!loop;$('loop').setAttribute('aria-pressed',String(loop));if(mode==='full')ap.loop=loop;else if(running)runAt(cache.get(tr().n),p);};
$('seek').onpointerdown=()=>seekDown=true;
$('seek').onpointerup=$('seek').onpointercancel=()=>seekDown=false;
$('seek').oninput=()=>seekTo(Number($('seek').value));
function setVolume(x){
 $('volume').value=x;if(master)master.gain.value=x;ap.volume=x;
 $('mute-viewer').textContent=x?'Mute':'Unmute';$('mute-viewer').setAttribute('aria-pressed',String(!x));
}
$('volume').oninput=()=>{const x=Number($('volume').value);if(x)rememberedVolume=x;setVolume(x);};
$('mute-viewer').onclick=()=>{const x=Number($('volume').value);if(x)rememberedVolume=x;setVolume(x?0:rememberedVolume||.8);};
function viewerTrack(n){
 if(n===t||n<0||n>=root.tracks.length)return;
 if(mode==='full')full(n,e,0,!ap.paused);
 else {const keepPlaying=running;choose(n);if(keepPlaying)activation();}
}
$('previous-track').onclick=()=>viewerTrack(t-1);
$('next-track').onclick=()=>viewerTrack(t+1);
function closeScale(){return Math.min(3,Math.max(2.25,(canvas.width/Math.max(1,canvas.height))*1.6));}
function renderZoomControl(){
 const b=$('field-zoom');b.textContent=closeView?'Whole sphere':'Close up';b.setAttribute('aria-pressed',String(closeView));b.title=closeView?'Show the entire sphere':'Move closer to the listener';
}
function toggleFieldZoom(){if(!inViewer)return;closeView=!closeView;renderZoomControl();dirty=true;}
$('field-zoom').onclick=toggleFieldZoom;
function viewerState(v){
 const wasViewer=inViewer;inViewer=v;if(v&&!wasViewer){closeView=true;cameraZoom=closeScale();}if(!v)cameraZoom=1;renderZoomControl();const shell=$('listen'),b=$('field-full');shell.classList.toggle('viewer-expanded',v);
 document.body.classList.toggle('viewer-fallback-page',v&&viewerFallback);
 b.textContent=v?'Exit full screen':'⛶ Full screen';b.setAttribute('aria-pressed',String(v));resizeField();dirty=true;
}
$('field-full').onclick=async()=>{
 const shell=$('listen');
 if(inViewer){
   if(document.fullscreenElement===shell&&document.exitFullscreen){try{await document.exitFullscreen();}catch{}}
   viewerFallback=false;viewerState(false);$('field-full').focus({preventScroll:true});return;
 }
 if(shell.requestFullscreen){
   try {await shell.requestFullscreen();viewerState(true);return;}catch{}
 }
 viewerFallback=true;viewerState(true);$('field-full').focus();
};
document.addEventListener('fullscreenchange',()=>{
 if(!viewerFallback)viewerState(document.fullscreenElement===$('listen'));
});
document.addEventListener('keydown',ev=>{
 if(ev.key==='Escape'&&viewerFallback){viewerFallback=false;viewerState(false);$('field-full').focus({preventScroll:true});}
});

ap.onplay=()=>{$('play').textContent='Pause';update();};
ap.onpause=()=>{if(mode==='full')$('play').textContent='Play';update();};
ap.onended=()=>{if(mode==='full'&&t<7&&!loop)full(t+1,e);};
ap.onerror=()=>{if(mode==='full')$('status').textContent='The full-track audio file could not be opened.';};
async function castPlay(a,b,hover=false){
 if(hover&&(running||!ap.paused||rawButton&&!rawHover))return;
 if(rawButton===b){if(!hover)stopRaw();return;}
 if(hover)stopRaw();else audioOff();
 const ticket=++castToken;rawButton=b;rawHover=hover;
 b.textContent=b.dataset.compact||'Stop '+a.role;b.setAttribute('aria-pressed','true');
 try{
  await contextReady();
  if(!a.bytes&&!window.castAudio)await script('assets/cast-audio.js');
  if(ticket!==castToken)return;
  if(!castCache.has(a.audio)){
   const bytes=Uint8Array.from(atob(a.bytes||window.castAudio[a.audio]),x=>x.charCodeAt(0)).buffer;
   castCache.set(a.audio,ctx.decodeAudioData(bytes).catch(error=>{castCache.delete(a.audio);throw error;}));
  }
  const buffer=await castCache.get(a.audio);
  if(ticket!==castToken)return;
  if(hover&&(running||!ap.paused)){stopRaw();return;}
  const source=ctx.createBufferSource(),gain=ctx.createGain();
  source.buffer=buffer;source.connect(gain).connect(master);
  const start=ctx.currentTime+.015, end=start+buffer.duration;
  const attack=Math.min(.008,buffer.duration/8),release=Math.min(.022,buffer.duration/5);
  gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(.8,start+attack);
  gain.gain.setValueAtTime(.8,end-release);gain.gain.linearRampToValueAtTime(0,end);
  const voice={source,gain,start,end,attack,release,asset:a.audio,cursor:a.cursor};castVoice=voice;
  source.onended=()=>{source.disconnect();gain.disconnect();if(castVoice===voice){voice.cursor?.setAttribute('opacity','0');castVoice=null;clearCastButton();}};
  source.start(start);
 }catch{if(ticket===castToken){stopRaw();if(!hover)$('status').textContent='The source audition could not be opened.';}}
}
$('hover-cast').onclick=()=>{
 hoverEnabled=!hoverEnabled;clearTimeout(hoverTimer);
 $('hover-cast').setAttribute('aria-pressed',String(hoverEnabled));$('hover-cast').textContent='Hover previews: '+(hoverEnabled?'on':'off');
 if(!hoverEnabled&&rawHover)stopRaw();
 if(hoverEnabled)contextReady().then(()=>script('assets/cast-audio.js')).catch(()=>{});
};

const make=(tag,txt)=>{const el=document.createElement(tag);if(txt)el.textContent=txt;return el;};
const NS='http://www.w3.org/2000/svg';
function Wave(peaks,label,marks=[]){
 const svg=document.createElementNS(NS,'svg');svg.setAttribute('viewBox','0 0 360 60');svg.setAttribute('role','img');svg.setAttribute('aria-label',label);
 const makeShape=(type,attrs)=>{const el=document.createElementNS(NS,type);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el;};
 const max=Math.max(.00001,...peaks.map(([lo,hi])=>Math.max(-lo,hi)));
 svg.append(makeShape('line',{x1:0,x2:360,y1:30,y2:30,class:'zero'}));
 const d=peaks.map(([lo,hi],k)=>{const x=(k+.5)*360/peaks.length;return 'M'+x.toFixed(2)+' '+(30-hi/max*25).toFixed(2)+'V'+(30-lo/max*25).toFixed(2);}).join(' ');
 svg.append(makeShape('path',{d,class:'signal'}));
 for(const [a,b] of marks){
  const x=a*360,y=b*360;
  svg.append(makeShape('rect',{x,y:0,width:Math.max(.02,y-x),height:60,class:'crop-band'}));
  svg.append(makeShape('line',{x1:x,x2:x,y1:0,y2:60,class:'crop-tick'}));
  if(y-x>1)svg.append(makeShape('line',{x1:y,x2:y,y1:0,y2:60,class:'crop-tick'}));
 }
 return svg;
}
function phraseCursor(svg){
 const el=document.createElementNS(NS,'line');
 for(const [k,v] of Object.entries({x1:0,x2:0,y1:0,y2:60,class:'phrase-cursor',opacity:0}))el.setAttribute(k,v);
 svg.append(el);return el;
}
function phraseNotes(edition,duration){
 const svg=document.createElementNS(NS,'svg');svg.setAttribute('viewBox','0 0 360 60');
 svg.setAttribute('role','img');svg.setAttribute('aria-label',edition.name+' scored notes. Horizontal is time, vertical is pitch.');
 const add=(type,attrs)=>{const el=document.createElementNS(NS,type);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);svg.append(el);};
 for(let i=1;i<4;i++)add('line',{x1:i*90,x2:i*90,y1:0,y2:60,class:'phrase-bar'});
 const peer=window.phraseDemo.editions[edition.id==='afterglow'?1:0];let i=0;
 for(const [start,span,pitch] of edition.notes){
  const x=360*start/duration, y=52-(pitch-59)*3.15;
  add('rect',{x,y,width:Math.min(360-x,Math.max(3,360*span/duration)),height:3.8,rx:1.9,class:peer.notes[i++][2]===pitch?'phrase-note':'phrase-note shifted'});
 }
 return svg;
}
if(window.phraseDemo&&$('phrase-demos')&&window.castWaveforms?.C01?.auditions[window.phraseDemo.asset]){
 const d=window.phraseDemo,src=window.castWaveforms.C01.auditions[d.asset];
 const addDemo=(title,sub,svg,item,jump)=>{
  const card=make('article'),b=make('button','Play');card.className='phrase-card';
  b.type='button';b.dataset.idle='Play';b.dataset.role='phrase';b.setAttribute('aria-label','Play '+title);b.setAttribute('aria-pressed','false');
  const cursor=phraseCursor(svg);b.onclick=()=>castPlay({...item,cursor},b);
  const row=make('div');row.className='phrase-controls';row.append(b);
  if(jump!==undefined){
   const j=make('button','Hear in the track');j.type='button';j.onclick=()=>{full(0,jump,d.cue);$('listen').scrollIntoView({block:'start'});$('play').focus({preventScroll:true});};row.append(j);
  }
  card.append(make('h4',title),make('small',sub),svg,row);$('phrase-demos').append(card);
 };
 addDemo(d.source,'Source cut · 0.8 sec',Wave(src.crop_wave,'Waveform of the original synth cut'),{audio:src.crop_audio,role:'source'});
 d.editions.forEach((v,i)=>addDemo(v.name,'Isolated hook · 4 bars from 0:58',phraseNotes(v,d.seconds),{audio:v.audio,bytes:d.audio[v.audio],role:'hook'},i));
}
for(const c of root.cast){
 const card=make('article'),title=make('h3',c.name);card.className='cast-card';
 card.append(title,make('small',c.track_title+' / '+c.roles.join(', ')));
 const info=window.castWaveforms?.[c.id];
 if(info){
  const view=make('div');view.className='source-wave';
  const crops=Object.values(info.auditions).map(a=>[a.crop_at/info.original_seconds,(a.crop_at+a.crop_seconds)/info.original_seconds]);
  view.append(make('small','Full recording · '+short(info.original_seconds)),Wave(info.overview,'Waveform of the full source recording, with all selected ranges marked',crops));card.append(view);
 }
 const zoom=make('div');zoom.className='cover-crop';card.append(zoom);
 const controls=make('div');controls.className='crop-transport direct-crops';controls.dataset.count=String(c.auditions.length);card.append(controls);
 const more=make('details'),summary=make('summary','Hear the surrounding recordings');more.className='crop-more';more.append(summary);
 function show(a,crop){
   const time=crop?Math.floor(crop.crop_at/60)+':'+(crop.crop_at%60).toFixed(2).padStart(5,'0'):short(a.source_excerpt_start_seconds);
   const seconds=crop?crop.crop_seconds:a.seconds;
   zoom.replaceChildren(make('small',a.role+' / '+time+' · '+seconds.toFixed(2)+' s'),
      Wave(crop?crop.crop_wave:a.waveform.map(v=>[-v,v]),'Waveform of the '+a.role+(crop?' crop':' context')));
 }
 c.auditions.forEach((a,i)=>{
  const crop=info?.auditions[a.asset_id];if(!i)show(a,crop);
  const b=make('button',a.role);b.className='cast-play';b.dataset.role=a.role;b.dataset.idle=a.role;b.dataset.compact=a.role;b.setAttribute('aria-label','Play '+a.role+' crop from '+c.name);
  b.title='Play the '+a.role+' crop from '+c.name;b.setAttribute('aria-pressed','false');
  const audition=crop?{...a,audio:crop.crop_audio}:a;
  b.onclick=()=>{clearTimeout(hoverTimer);show(a,crop);return castPlay(audition,b);};
  b.onpointerenter=ev=>{
   if(!hoverEnabled||ev.pointerType!=='mouse')return;
   clearTimeout(hoverTimer);hoverTimer=setTimeout(()=>{
    if(!hoverEnabled||running||!ap.paused||rawButton&&!rawHover)return;
    show(a,crop);return castPlay(audition,b,true);
   },160);
  };
  b.onpointerleave=()=>{clearTimeout(hoverTimer);if(rawHover&&rawButton===b)stopRaw();};
  controls.append(b);
  const around=make('button',a.role+' context');around.className='crop-context';
  around.dataset.role='context';around.dataset.idle=a.role+' context';around.setAttribute('aria-pressed','false');
  around.onclick=()=>castPlay(a,around);more.append(around);
 });
 card.append(more);$('cast-grid').append(card);
}
for(let n=0;n<2;n++){
 const div=make('article'),pic=make('img'),list=make('ol');div.className='album';pic.src='assets/cover-'+n+'.jpg';pic.alt='';
 div.append(pic,make('h3',n?'What the Light Left Behind':'Glasshouse Afterglow'),make('p','Eight tracks · 35:03'),list);
 root.tracks.forEach((r,k)=>{const li=make('li'),b=make('button',r.n+' / '+r.editions[n].title+' · '+short(r.editions[n].seconds));b.dataset.full=k+'-'+n;b.onclick=()=>{full(k,n);$('listen').scrollIntoView({block:'start'});$('play').focus({preventScroll:true});};li.append(b);list.append(li);});
 $('album-grid').append(div);
}
// Renderer trajectory is in native 48 kHz sample frames. The angular interpolation is the native shortest arc with quintic easing.
const TAU=Math.PI*2, mix=(a,b,u)=>a+(b-a)*u, clamp=x=>Math.min(1,Math.max(0,x));
function point(points,frame){
 if(frame<=points[0][0])return points[0];let hi=points.length-1;if(frame>=points[hi][0])return points[hi];
 let lo=0;while(hi-lo>1){const m=(hi+lo)>>1;if(points[m][0]>frame)hi=m;else lo=m;}
 const a=points[lo],b=points[hi],u=clamp((frame-a[0])/(b[0]-a[0])),s=u*u*u*(u*(6*u-15)+10);
 const delta=((b[1]-a[1]+3*Math.PI)%TAU)-Math.PI;
 return [frame,a[1]+delta*s,mix(a[2],b[2],s),mix(a[3],b[3],s),mix(a[4],b[4],s)];
}
function xyz(az,el,r){return [Math.sin(az)*Math.cos(el)*r,Math.sin(el)*r,Math.cos(az)*Math.cos(el)*r];}
function project([x,y,z]){
 const X=x*Math.cos(yaw)-z*Math.sin(yaw),Z=x*Math.sin(yaw)+z*Math.cos(yaw);
 const Y=y*Math.cos(pitch)-Z*Math.sin(pitch),P=y*Math.sin(pitch)+Z*Math.cos(pitch),s=1+P*.18;
 const zoom=inViewer?cameraZoom:1;
 return [360+X*220*s*zoom,290-Y*220*s*zoom,P];
}
function curve(xyzs,stroke,w=1){g.beginPath();xyzs.forEach((v,i)=>{const [x,y]=project(v);if(i)g.lineTo(x,y);else g.moveTo(x,y);});g.strokeStyle=stroke;g.lineWidth=w;g.stroke();}
let drawScale=1,drawX=0,drawY=0;
function resizeField(){
 if(!canvas.getBoundingClientRect)return;
 const r=canvas.getBoundingClientRect();
 if(!r.width||!r.height)return;
 const d=Math.min(3,window.devicePixelRatio||1),w=Math.round(r.width*d),h=Math.round(r.height*d);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 drawScale=Math.min(w/720,h/600);drawX=(w-720*drawScale)/2;drawY=(h-600*drawScale)/2;dirty=true;
}
if(typeof ResizeObserver!=='undefined')new ResizeObserver(resizeField).observe(canvas);
window.addEventListener?.('resize',resizeField);
// Canvas port of Spore's ink ribbon and TailWake drawing. Both use the
// recorded score trajectory (not live RMS or an invented particle path).
const wakeFrames=Math.round(3.4*48000), ribbonHistory=3.2*48000, durations=new WeakMap();
function noteInk(events,f){
 let lo=0,hi=events.length;
 while(lo<hi){const mid=(lo+hi)>>1;if(events[mid][0]<=f)lo=mid+1;else hi=mid;}
 let note=null;const tails=[];
 if(!durations.has(events))durations.set(events,events.reduce((d,[a,b])=>Math.max(d,b-a),0));
 const earliest=f-wakeFrames-durations.get(events);
 for(let i=lo-1;i>=0&&events[i][0]>=earliest;i--){
  const ev=events[i];
  if(ev[1]>f){if(!note)note=ev;}
  else if(f-ev[1]<wakeFrames)tails.push(ev);
 }
 tails.sort((a,b)=>b[1]-a[1]);
 return {note,tails};
}
function ribbonPoints(points,start,end,scale){
 if(end<=start||points.length<2)return [];
 const pts=[];
 for(let i=0;i<16;i++){
  const [,a,b,r]=point(points,mix(Math.max(0,start),end,i/15));
  const p=project(xyz(a,b,r/scale)),last=pts[pts.length-1];
  if(!last||Math.hypot(p[0]-last[0],p[1]-last[1])>=.42)pts.push(p);
 }
 if(pts.length<2)return [];
 return pts;
}
const midpoint=(a,b)=>[(a[0]+b[0])*.5,(a[1]+b[1])*.5];
function ribbonSpan(pts,i){
 const a=i===1?pts[0]:midpoint(pts[i-2],pts[i-1]),b=i===pts.length-1?pts[i]:midpoint(pts[i-1],pts[i]);
 g.moveTo(a[0],a[1]);g.quadraticCurveTo(pts[i-1][0],pts[i-1][1],b[0],b[1]);
}
function drawRibbon(pts,hex){
 if(pts.length<2)return;
 g.save();g.lineCap='round';g.lineJoin='round';
 const depth=1.28*Math.min(1.23,Math.max(.81,1+pts[pts.length-1][2]*.16));
 for(let band=0;band<3;band++){
  g.beginPath();let has=false;
  for(let i=1;i<pts.length;i++){
   const u=i/pts.length,b=u<.36?0:u<.72?1:2;
   if(b===band){ribbonSpan(pts,i);has=true;}
  }
  if(!has)continue;
  const k=[.26,.56,.88][band];
  g.lineWidth=(2.1+k*2.8)*depth;g.globalAlpha=k*.78;g.strokeStyle=e?'#05070b':'#f5fffa';g.stroke();
  g.lineWidth=(1+k*1.6)*depth;g.globalAlpha=k*.95;g.strokeStyle=hex;g.stroke();
 }
 g.restore();
}
function drawWake(pts,hex,life){
 if(pts.length<2||life<.04)return;
 g.save();g.lineCap='round';g.strokeStyle=hex;g.setLineDash([5,4]);
 g.beginPath();g.moveTo(pts[0][0],pts[0][1]);
 for(let i=1;i<pts.length-1;i++){const [x,y]=midpoint(pts[i],pts[i+1]);g.quadraticCurveTo(pts[i][0],pts[i][1],x,y);}
 g.lineTo(pts[pts.length-1][0],pts[pts.length-1][1]);g.globalAlpha=life*.66;
 g.lineWidth=e?1.5:1.7;g.stroke();
 g.setLineDash([]);g.beginPath();
 for(let i=2;i+1<pts.length;i+=4){
  const [x,y]=pts[i],dx=x-pts[i-1][0],dy=y-pts[i-1][1],len=Math.hypot(dx,dy);
  if(len<1.6)continue;
  const amp=4.6*life*i/pts.length,nx=-dy/len*amp,ny=dx/len*amp;
  g.moveTo(x-nx*.6,y-ny*.6);g.lineTo(x+nx,y+ny);
 }
 g.lineWidth=.95;g.globalAlpha=life*.62;g.stroke();g.restore();
}
function scoreRibbons(k,r,f,scale,notes){
 const {note,tails}=notes,hex=color(k);
 // Keep recent moving voices as dashed wakes, in their old positions,
 // even after the bright head has moved or another note has begun.
 let kept=0;
 for(const tail of tails){
  const pts=ribbonPoints(r.p,Math.max(tail[0],tail[1]-ribbonHistory),tail[1],scale);
  if(pts.length<2)continue;
  drawWake(pts,hex,1-(f-tail[1])/wakeFrames);
  if(++kept>=2)break;
 }
 if(note)drawRibbon(ribbonPoints(r.p,Math.max(note[0],f-ribbonHistory),f,scale),hex);
}
function drawListener(){
 // Fixed origin of the field, never a source or a camera-facing head icon.
 const [x,y]=project([0,0,0]);
 g.save();g.lineCap='round';g.strokeStyle=e?'#e5dff4':'#315a52';g.globalAlpha=.68;g.lineWidth=1.35;
 g.beginPath();g.arc(x,y,10,-.65,.65);g.moveTo(x-10*Math.cos(.65),y+10*Math.sin(.65));g.arc(x,y,10,Math.PI-.65,Math.PI+.65);g.stroke();
 g.restore();
}
// A wash from the stereo programme envelope. It does not assign level to
// a voice, point in space, or an ambisonic channel we don't have on the web.
const energyCache=new Map();
function energyAt(n,edition,time){
 const source=window.fieldEnergy,key=edition+'-'+n;
 if(!source?.tracks[key])return {body:0,attack:0};
 if(!energyCache.has(key))energyCache.set(key,atob(source.tracks[key]));
 const x=energyCache.get(key),p=Math.max(0,time/source.step),max=x.length/2-1;
 if(p>max+1)return {body:0,attack:0};
 const read=(bin,ch)=>x.charCodeAt(Math.min(max,Math.max(0,bin))*2+ch)/255;
 const j=Math.floor(p),f=p-j;
 const interp=(bin,ch)=>mix(read(bin,ch),read(bin+1,ch),f);
 // Read only the present and recent samples: strong attack, slower recession.
 const now=interp(j,0),recent=.37*interp(j-1,0)+.38*interp(j-2,0)+.25*interp(j-4,0);
 const body=clamp((.64*now+.36*recent-.34)/.51)**1.4;
 const dbRise=Math.max(0,now-interp(j-2,0)),crest=Math.max(0,interp(j,1)-now-.06);
 return {body,attack:clamp((dbRise*2.7+crest*.73)*body)};
}
function paintEnergy(seconds){
 const {body,attack}=energyAt(tr().n,e,seconds);
 if(body<.018)return;
 const [x,y]=project([0,0,0]),reach=173+207*body+65*attack;
 const rgba=(rgb,a)=>'rgba('+rgb+','+a.toFixed(3)+')';
 const amber=e?'241,106,96':'239,99,31',aqua=e?'119,95,228':'0,144,133';
 const wash=g.createRadialGradient(x,y,6,x,y,reach);
 wash.addColorStop(0,rgba(amber,(e ? .35 : .61)*body+(e ? .25 : .36)*attack));
 wash.addColorStop(.39,rgba(amber,(e ? .13 : .25)*body+(e ? .078 : .16)*attack));
 wash.addColorStop(.63,rgba(aqua,(e ? .13 : .23)*body+(e ? .03 : .09)*attack));
 wash.addColorStop(1,rgba(aqua,0));
 g.fillStyle=wash;g.fillRect(x-reach,y-reach,reach*2,reach*2);
 // A finer transient layer gives the sound a crisp centre, not a whole-screen flash.
 if(attack>.045){
  const r=36+attack*88,bloom=g.createRadialGradient(x,y,1,x,y,r);
  bloom.addColorStop(0,rgba(e?'255,202,160':'255,169,41',attack*(e ? .48 : .66)));
  bloom.addColorStop(1,rgba(amber,0));
  g.fillStyle=bloom;g.fillRect(x-r,y-r,r*2,r*2);
 }
}
// Compact signal drawings retain their original rendering.
function frameDraw(){
 g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,canvas.width||720,canvas.height||600);g.setTransform(drawScale,0,0,drawScale,drawX,drawY);
 const halo=g.createRadialGradient(350,275,12,350,275,255);halo.addColorStop(0,e?'#a9a0e537':'#75cdb75a');halo.addColorStop(1,'#ffffff00');g.fillStyle=halo;g.fillRect(0,0,720,600);
 if(inViewer)paintEnergy(displayTime);
 if(inViewer)g.globalAlpha=mix(1,.46,clamp((cameraZoom-1)/1.65));
 for(let j=0;j<8;j++){const a=j*Math.PI/4;curve(Array.from({length:49},(_,i)=>xyz(a,i*Math.PI/48-Math.PI/2,1)),(e?'#b9afe55e':'#1a6e624a'));}
 for(const l of [-.9,-.45,0,.45,.9])curve(Array.from({length:65},(_,i)=>xyz(i*TAU/64,l,1)),l===0?(e?'#c3b7f0ba':'#13635199'):(e?'#b9afe55e':'#1a6e624a'),1.3);
 if(inViewer)g.globalAlpha=1;
 const scene=fieldData[tr().n]?.[e];const f=Math.round(displayTime*48000);const markers=[];
 const scale=root.radiusScale||3;
 const selected=scene?.[inspectVoice];
 if(selected){const [,a,b,r,d]=point(selected.p,f),deg=x=>(x*180/Math.PI).toFixed(1)+'°';$('voice-detail').textContent=name(inspectVoice)+' · azimuth '+deg(a)+' · elevation '+deg(b)+' · '+r.toFixed(2)+' m · depth '+d.toFixed(2);}else $('voice-detail').textContent='Select a role to see its authored coordinates.';
 if(scene)for(const [k,r] of Object.entries(scene)){
  if(hidden.has(k))continue;
  const [,az,el,rad]=point(r.p,f),p=project(xyz(az,el,rad/scale)),notes=inViewer?noteInk(r.events,f):null,active=notes?Boolean(notes.note):r.events.some(([a,b])=>a<=f&&b>f);
  if(!inViewer&&active&&r.p.length>2){const trail=Array.from({length:13},(_,i)=>{const [,a,b,radius]=point(r.p,Math.max(0,f-57600+i*4800));return xyz(a,b,radius/scale);});curve(trail,color(k)+'85',2);}
  markers.push({k,p,active,rad,r,notes});
 }
 markers.sort((a,b)=>a.p[2]-b.p[2]).forEach(({k,p,active,r,notes})=>{
   const [x,y]=p;
   if(inViewer)scoreRibbons(k,r,f,scale,notes);
   g.fillStyle=g.strokeStyle=color(k);g.lineWidth=2;g.beginPath();g.arc(x,y,inViewer?(active?5.6:3.0):(active?7:4),0,TAU);if(active)g.fill();else g.stroke();
   if(inViewer&&active){g.fillStyle=e?"#fff5de":"#f9fffa";g.beginPath();g.arc(x,y,2.1,0,TAU);g.fill();}
 });
 if(inViewer)drawListener();
 $('field-time').textContent=short(displayTime);
}
canvas.onpointerdown=ev=>{if(ev.button>0)return;drag={x:ev.clientX,y:ev.clientY,startX:ev.clientX,startY:ev.clientY,moved:false};canvas.setPointerCapture(ev.pointerId);};
canvas.onpointermove=ev=>{
 if(!drag)return;
 if(inViewer&&!drag.moved&&Math.hypot(ev.clientX-drag.startX,ev.clientY-drag.startY)<=5)return;
 drag.moved=true;yaw+=(ev.clientX-drag.x)*.011;pitch=Math.max(-1.3,Math.min(1.3,pitch+(ev.clientY-drag.y)*.011));drag.x=ev.clientX;drag.y=ev.clientY;dirty=true;
};
canvas.onpointerup=()=>{if(drag&&!drag.moved)toggleFieldZoom();drag=null;};
canvas.onpointercancel=()=>{drag=null;};
function reset(){yaw=.58;pitch=.21;dirty=true;}
$('reset-view').onclick=reset;radio.onchange=()=>{if(radio.checked)update();dirty=true;};
canvas.onkeydown=ev=>{const k=ev.key;if(inViewer&&k.toLowerCase()==='z'){ev.preventDefault();toggleFieldZoom();return;}if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(k))return;ev.preventDefault();
 if(k==='Home')reset();else if(k==='ArrowLeft')yaw-=.16;else if(k==='ArrowRight')yaw+=.16;else pitch=Math.max(-1.3,Math.min(1.3,pitch+(k==='ArrowUp'?.16:-.16)));dirty=true;};
function refresh(ms){
 const v=castVoice;
 if(v?.cursor){const x=360*clamp((ctx.currentTime-v.start)/(v.end-v.start));v.cursor.setAttribute('x1',x);v.cursor.setAttribute('x2',x);v.cursor.setAttribute('opacity','1');}

 if(inViewer){const target=closeView?closeScale():1;if(Math.abs(target-cameraZoom)>.001){cameraZoom=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?target:mix(cameraZoom,target,.19);if(Math.abs(target-cameraZoom)<.002)cameraZoom=target;dirty=true;}}
 if(running||mode==='full'&&!ap.paused)update();if(dirty&&ms-lastDraw>(inViewer?15:32)){frameDraw();dirty=false;lastDraw=ms;}requestAnimationFrame(refresh);}
full(0,0,0,false);resizeField();frameDraw();requestAnimationFrame(refresh);
