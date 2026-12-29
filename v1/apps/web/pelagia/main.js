const $=id=>document.getElementById(id), labels='ASDFGHJKL';
const keys=[...labels].map((v,i)=>{
 let e=document.createElement('button');
 e.innerHTML='<b>'+v+'</b><i></i><small></small>';
 e.className='key';e.dataset.key=i;e.setAttribute('aria-keyshortcuts',v);
 $('keys').append(e);return e;
});
const wave=$('wave'),ctxWave=wave.getContext('2d'), spark=$('spark'),fx=spark.getContext('2d');
const icon=(e,name)=>{e.querySelector('use').setAttribute('href','#'+name)};
const label=(e,value)=>{e.title=value;e.setAttribute('aria-label',value)};
const clockText=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0');
let lastVolume=72,lastT=0,stillTimer,toastTimer,dragging=false;
function toast(msg){
 $('note').textContent=msg;$('note').style.opacity='1';
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('note').style.opacity='0',1900);
}
function redraw(){
 spark.width=width;spark.height=height;
 const d=devicePixelRatio||1;
 wave.width=wave.clientWidth*d;wave.height=wave.clientHeight*d;
 timeLine();
}
function timeLine(){
 let s=songs[scene],w=wave.width,h=wave.height;
 let current=clamp(musicTime(),0,s.length);
 let ratio=current/s.length,d=devicePixelRatio||1;
 ctxWave.clearRect(0,0,w,h);
 let count=Math.floor(w/(4*d));
 for(let j=0;j<count;j++){
   let f=j/count;
   let a=clamp(.21+s.envelope[Math.round(f*144)]*.86+.143*Math.sin(j*2.12+scene)+.065*Math.cos(j*4.27));
   let y=h*(.13+.67*a*(.5+.5*Math.sin(f*Math.PI)));
   ctxWave.fillStyle=f<ratio?s.accent:'#c4e6f0ac';
   ctxWave.fillRect(Math.round(j*w/count),Math.round((h-y)/2),Math.max(1.25,1.6*d),y);
 }
 let time=clockText(current>0||playing?current:s.length);
 if($('time').textContent!==time)$('time').textContent=time;
 wave.setAttribute('aria-valuenow',Math.round(100*ratio));wave.setAttribute('aria-valuetext',clockText(current));
}
function updatePlayer(){
 icon($('play'),playing?'pause':'go');label($('play'),(playing?'暂停':'播放乐章')+' · 空格');
 timeLine();
}
function updateScene(){
 const s=songs[scene];
 document.title=s.name+' · Pelagia 深海乐器';
 $('title').textContent=s.name;$('number').textContent='0'+(scene+1);$('scale').textContent=s.scale;
 document.documentElement.style.setProperty('--sun',s.accent);
 keys.forEach((e,i)=>{
   let pitch=pitchName(midi(s,i));
   e.lastChild.textContent=pitch;label(e,labels[i]+' · '+pitch)
 });
 updatePlayer();
}
function next(n){
 const resume=playing;pause(true);resetResponse();
 scene=(scene+n+3)%3;updateScene();
 $('title').animate([{opacity:.1,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:690,easing:'ease-out'});
 if(resume)play();
}
function setVolume(){
 let v=+$('volume').value;
 if(v>0)lastVolume=v;
 $('volume').style.setProperty('--vol',v+'%');
 icon($('mute'),v?'speaker':'quiet');label($('mute'),v?'静音':'打开声音');
 if(master)master.gain.setTargetAtTime(v/100*1.06,audio.currentTime,.021);
}
$('volume').oninput=setVolume;
$('mute').onclick=()=>{$('volume').value=+$('volume').value?0:lastVolume;setVolume()};
$('play').onclick=()=>playing?pause():play();
$('forward').onclick=()=>next(1);$('back').onclick=()=>next(-1);
$('reply').onclick=()=>{
 replyMode=!replyMode;
 $('reply').setAttribute('aria-checked',replyMode);
 if(!replyMode)resetResponse()
};
function updateRec(){
 $('clock').hidden=!recording;$('clock').textContent='00:00';
 $('rec').classList.toggle('on',recording);
 $('rec').querySelector('span').textContent=recording?'停止':'录音';
 $('rec').title=recording?'停止录音':'录制乐器与伴奏，不使用麦克风';
 $('recent').hidden=recording||!lastURL;
}
$('rec').onclick=capture;
$('recent').onclick=()=>{if(playing)pause();resetResponse();$('take').showModal()};
$('help').onclick=()=>$('guide').showModal();
for(let dialog of document.querySelectorAll('dialog')){
 dialog.querySelector('button').onclick=()=>dialog.close();
 dialog.onclick=e=>{const r=dialog.getBoundingClientRect();if(e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dialog.close()};
}
$('take').onclose=()=>{$('file').pause()};
function showTools(){
 clearTimeout(stillTimer);document.body.classList.remove('still');
 if(document.body.classList.contains('focus'))stillTimer=setTimeout(()=>document.body.classList.add('still'),2700);
}
function immersion(){
 let hide=document.body.classList.toggle('focus');
 document.querySelectorAll('header,#instrument,#intro').forEach(e=>e.inert=hide);
 $('show').tabIndex=hide?0:-1;showTools();
}
$('show').tabIndex=-1;
$('focus').onclick=$('show').onclick=immersion;
if(!document.fullscreenEnabled)$('full').hidden=true;
$('full').onclick=async()=>{
 try{
   if(document.fullscreenElement)await document.exitFullscreen();
   else await document.documentElement.requestFullscreen();
 }catch{toast('浏览器暂不支持全屏')}
};
document.onfullscreenchange=()=>{
 let full=!!document.fullscreenElement;
 icon($('full'),full?'contract':'expand');label($('full'),full?'退出全屏':'全屏');
};
function menu(open){$('tones').hidden=!open;$('tone').setAttribute('aria-expanded',open)}
function changeTone(n){
 toneIndex=n;$('tone').querySelector('span').textContent=tones[n];
 [...$('tones').children].forEach((e,i)=>{e.setAttribute('aria-pressed',i===n);e.querySelector('svg').style.opacity=i===n?1:0});
 menu(false);
}
tones.forEach((name,i)=>{
 let e=document.createElement('button');
 e.innerHTML=name+'<svg><use href="#check"/></svg>';e.onclick=()=>{changeTone(i);$('tone').focus({preventScroll:true})};$('tones').append(e);
});
$('tone').onclick=()=>menu($('tones').hidden);
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.timbre'))menu(false);showTools()});
function seek(r){
 const resume=playing;
 if(resume)pause();
 offset=clamp(r,0,.999)*songs[scene].length;
 if(resume)play();else timeLine()
}
function ratioAt(evt){let q=wave.getBoundingClientRect();return clamp((evt.clientX-q.left)/q.width)}
wave.onpointerdown=e=>{dragging=true;wave.setPointerCapture(e.pointerId);seek(ratioAt(e))};
wave.onpointermove=e=>{if(dragging){let r=ratioAt(e);if(Math.abs(r-musicTime()/songs[scene].length)>.024)seek(r)}};
wave.onlostpointercapture=()=>dragging=false;
let pointers=new Map();
function slide(e){
 let p=pointers.get(e.pointerId);
 if(!p)return;
 let x=e.clientX/innerWidth,y=e.clientY/innerHeight;
 let i;
 if(p.keys){
   let rect=$('keys').getBoundingClientRect();
   if(e.clientY<rect.top-18||e.clientY>rect.bottom+18)return;
   i=clamp(Math.floor((e.clientX-rect.left)*9/rect.width),0,8);
 }else i=clamp(Math.floor(x*9),0,8);
 if(i===p.last)return;
 p.last=i;
 perform(i,p.keys?.38:.205+.285*clamp(y),p.keys?null:x,p.keys?null:y);
}
for(let e of [$('ocean'),$('keys')]){
 e.onpointerdown=evt=>{
  if(evt.button!==0)return;
  evt.preventDefault();
  e.setPointerCapture(evt.pointerId);
  pointers.set(evt.pointerId,{keys:e.id==='keys',last:-1});slide(evt)
 };
 e.onpointermove=slide;
 e.onlostpointercapture=evt=>pointers.delete(evt.pointerId)
}
$('keys').onclick=e=>{let k=e.target.closest('.key');if(e.detail===0&&k)perform(+k.dataset.key)};
document.addEventListener('pointermove',e=>{
 targetX=e.clientX/innerWidth*2-1;targetY=e.clientY/innerHeight*2-1;showTools()
});
window.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing||document.querySelector('dialog[open]'))return;
 if(e.code==='Escape'){
   if(!$('tones').hidden)menu(false);else if(document.body.classList.contains('focus'))immersion();return
 }
 if(e.repeat){if(e.code==='Space')e.preventDefault();return}
 if(e.code==='Space'){e.preventDefault();$('play').click();return}
 if(e.code==='KeyI'){immersion();return}
 if(e.code==='ArrowRight'||e.code==='ArrowLeft'){
    let n=e.code==='ArrowRight'?1:-1;
    if(e.target===$('volume'))return;
    if(e.target===wave){e.preventDefault();seek((musicTime()+n*3)/songs[scene].length)}else next(n);
    return
 }
 let i=e.code.startsWith('Key')?labels.indexOf(e.code.slice(3)):-1;
 if(i>=0){e.preventDefault();perform(i)}
});
function strike(i,who,x=null,y=null){
 let reply=who==='reply',auto=who==='piece';
 if(!reply){kick=Math.min(1,kick+(auto?.49:.96));pulseStart=T}
 else{blueStart=T;autoPulse=1}
 let key=keys[i],tint=reply?['#8ce8ff','#ffb8eb','#ffaca4'][scene]:songs[scene].accent;
 key.style.setProperty('--tint',tint);
 clearTimeout(key.timeout);key.classList.add('active');
 key.timeout=setTimeout(()=>key.classList.remove('active'),auto?230:346);
 let r=key.getBoundingClientRect(),o=swarm()[reply?i%2+1:0];
 if(x===null){
   if(document.body.classList.contains('focus')||reply){
    x=o.x+Math.cos((i-4)*.33-1.88)*o.size/width;
    y=o.y+Math.sin((i-4)*.33-1.88)*o.size*.73/height;
   }else{x=(r.left+r.width/2)/innerWidth;y=r.top/innerHeight}
 }
 live.push({i,x,y,tint,reply,auto,at:T,toX:o.x,toY:o.y});
 if(live.length>27)live.shift();
}
function paintFX(){
 const k=height/900;
 fx.clearRect(0,0,width,height);
 fx.globalCompositeOperation='lighter';
 live=live.filter(p=>T-p.at<2.12);
 for(let p of live){
   let a=(T-p.at)/2.12,x=p.x*width,y=p.y*height,r=k*(5+122*(1-(1-a)**3));
   let grd=fx.createRadialGradient(x,y,0,x,y,Math.max(r,1));
   grd.addColorStop(0,p.tint+'50');grd.addColorStop(1,p.tint+'00');
   fx.globalAlpha=(1-a)**2*(p.auto?.42:1);
   fx.fillStyle=grd;fx.fillRect(x-r,y-r,r*2,r*2);
   fx.lineWidth=k;fx.strokeStyle=p.tint+'88';
   for(let rr of [r,r*.77]){fx.beginPath();fx.arc(x,y,rr,0,TAU);fx.stroke()}
   fx.fillStyle=p.tint;
   for(let j=0;j<27;j++){
     let d=Math.sin(47*j+7*p.i),f=Math.cos(16*j+p.i);
     let b=clamp(a*1.48-j*.01);
     let q=1-(1-b)**2;
     let X=mix(x,p.toX*width,(p.reply?.02:.93)*q)+k*(d*58*Math.sin(q*Math.PI)+38*f*b);
     let Y=mix(y,p.toY*height,(p.reply?.12:.93)*q)-k*(f*58*Math.sin(q*Math.PI)+64*b);
     fx.globalAlpha=Math.sin(Math.PI*b)*(.63+.32*d);
     fx.beginPath();fx.arc(X,Y,k*(1.28+.84*d),0,TAU);fx.fill();
   }
 }
 fx.globalAlpha=1;
}
let lastDraw=0;
function frame(ms){
 const dt=Math.min((ms-lastT)/1000,.12);
 lastT=ms;
 if(audio&&scheduled.length){
  let keep=[];
  for(let event of scheduled){
    if(event.at>audio.currentTime+.005)keep.push(event);
    else if(audio.currentTime-event.at<.19)strike(event.i,event.who);
  }
  scheduled=keep;
 }
 if(ms-lastDraw>=48){
   if(playing)timeLine();
   if(recording)$('clock').textContent=clockText(audio.currentTime-beginTime);
   lastDraw=ms;
 }
 waterFrame(dt);paintFX();
 requestAnimationFrame(frame);
}
window.addEventListener('resize',redraw);
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();drawSea=null});
canvas.addEventListener('webglcontextrestored',()=>{drawSea=renderer(gl)});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing&&!recording)pause()});
updateScene();changeTone(0);setVolume();redraw();requestAnimationFrame(frame);
