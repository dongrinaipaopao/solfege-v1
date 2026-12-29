// Each character is an eighth note. Dots let the resonances decay.
// Chords are voiced from the bass up. The lowest note has its own long envelope.
const songs=[
 {name:'浮光',root:62,scale:'D 大调五声音阶',intervals:[0,2,4,7,9],beat:60/144,accent:'#ffc9aa',tone:0,
  harmony:{
    D:[38,50,57,61,66],G:[43,50,54,59,62],B:[35,47,54,57,62],A:[33,45,52,59,62],
    E:[40,52,55,59,66],F:[42,50,57,62,66],d:[38,50,57,62,66]
  }, changes:'DGBAGFEADGBAGEAd',
  melody:[
   '2..3.5..','4...31..','0..2.4.3','1.....0.',
   '4..5.7..','6.5.32..','1.2.4..2','3....1.3',
   '5..7.8..','7.5..4.5','3.2.0..2','1...3.6.',
   '7..5.4..','3.2.1..0','1...3.2.','0.......'
  ]},
 {name:'夜航',root:57,scale:'A 小调五声音阶',intervals:[0,3,5,7,10],beat:60/162,accent:'#aff3fc',tone:1,
  harmony:{a:[33,45,52,55,60],F:[41,48,52,57,60],C:[36,48,55,60,64],G:[31,43,50,57,60],D:[38,50,53,57,60],e:[40,47,55,59,62],A:[33,45,52,60,64]},
  changes:'aFCGaFDeaFCGDFeA',
  melody:[
   '5.4.3.','1..0..','..1.3.','2....3',
   '5.6.8.','7..5.3','2.1..0','3.....',
   '8.7.6.','5...43','4..3.1','2....0',
   '1.2.5.','6.5.4.','3...1.','0.....'
  ]},
 {name:'晨潮',root:65,scale:'F 大调五声音阶',intervals:[0,2,4,7,9],beat:60/184,accent:'#ffdf94',tone:2,
  harmony:{F:[41,48,53,57,64],C:[36,48,55,60,64],D:[38,45,53,57,60],B:[34,46,53,57,62],G:[43,50,53,58,62],f:[41,48,53,57,60],A:[33,45,52,60,64]},
  changes:'FCDBFABCFABGDCBFFCDBGCff',
  melody:[
   '023.2.','1..30.','2.4.53','4.....','5.32..','3..16.','5.4.20','1.....',
   '3.578.','7..53.','4.5.74','6..4..','3.2.04','3..12.','0.2.1.','0.....',
   '2..35.','6.3.1.','4.32..','0.2.4.','5.42..','1..3.1','0.....','......'
  ]}
];
const tones=['玻璃琴','毡音钢琴','木弦琴'];
function midi(s,i){return s.root+s.intervals[(i%5+5)%5]+Math.floor(i/5)*12}
function pitchName(m){return ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','B♭','B'][m%12]+(Math.floor(m/12)-1)}
function writeScore(s,n){
 const notes=[], beat=s.beat, N=s.melody[0].length;
 let add=(time,key,sound,gain,len,step=-1)=>notes.push({t:time*beat,key,sound,gain,len:len*beat,step});
 s.melody.forEach((bar,b)=>{
   let chord=s.harmony[s.changes[b]],end=b===s.melody.length-1;
   let q=b*N,volume=(b<4?.85:b<8?.94:b<12?1.03:.92);
   // A low bowed fifth under a changing four-note field.
   add(q,chord[0],4,.26*volume,N+.9);
   for(let j=1;j<=4;j++)add(q+.029*j,chord[j],3,(j===1?.11:.077)*volume,N+1.16);
   let p=[
    [[1,2,3,4,2,3,4,3],[1,2,4,3,2,-1,3,2]],
    [[1,3,4,2,3,4],[1,2,4,3,-1,2]],
    [[1,2,3,4,-1,2],[1,3,4,2,3,4]]
   ][n][b%2];
   p.forEach((j,k)=>{
    if(j<0||end&&k>2||(q===0&&k===1))return;
    const a=k===0?.205:k===3?.144:.097;
    add(q+k+.03*Math.sin(b*47+k*2),chord[j],n===1?2:1,a*volume*(1+.13*Math.cos(5*q+k*4)),4.8);
   });
   for(let k=0;k<N;k++){
    if(bar[k]==='.')continue;
    let i=+bar[k],m=midi(s,i);
    add(q+k+.052+.024*Math.sin(b*4+k),m,s.tone,(k==0?.302:.239)*volume*(i>=6?.84:1),8,i);
    if((b>=8&&b<13||n===2)&&k===0)add(q+k+.09,m-12,n===1?0:1,.111,6);
   }
   if(!end&&(b%4===3||b%4===1)){
    let j=+(s.melody[b+1][0]==='.'?'3':s.melody[b+1][0]);
    add(q+N-1.47,midi(s,j>4?j:j+5),0,.065,5);
   }
 });
 s.score=notes.sort((a,b)=>a.t-b.t);
 s.length=N*s.melody.length*beat+3.8;
 s.envelope=Array.from({length:144},(_,i)=>{
  const pos=s.length*i/144;
  return s.score.reduce((sum,n)=>n.t>pos+.11||pos-n.t>3?sum:sum+n.gain*(n.sound>2?.24:1)*Math.exp(-Math.max(0,pos-n.t)*2.6),0);
 });
}
songs.forEach(writeScore);
let audio,output,master,compressor,tap,convolver;
const buffers=new Map();
let seedAudio=137831;
function randAudio(){seedAudio^=seedAudio<<13;seedAudio^=seedAudio>>>17;seedAudio^=seedAudio<<5;return (seedAudio>>>0)/2147483648-1}
function gainNode(ctx,x){const g=ctx.createGain();g.gain.value=x;return g}
function boot(){
 if(audio){if(audio.state!=='running')audio.resume();return}
 audio=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
 let ctx=audio;
 let dry=gainNode(ctx,.79),wet=gainNode(ctx,.32),feed=gainNode(ctx,.245),echo=ctx.createDelay(1);
 echo.delayTime.value=.393;
 output=gainNode(ctx,1);
 let filter=ctx.createBiquadFilter();
 filter.type='lowpass';filter.frequency.value=2780;filter.Q.value=-2;
 output.connect(filter).connect(echo).connect(feed).connect(filter);
 let reverb=ctx.createConvolver(),ir=ctx.createBuffer(2,Math.ceil(4.6*ctx.sampleRate),ctx.sampleRate);
 for(let c=0;c<2;c++){
   let data=ir.getChannelData(c),z=0;
   for(let i=0;i<data.length;i++){
     let t=i/ctx.sampleRate;
     z+=((.35-.26*(t/4.6))*(randAudio()-z));
     data[i]=z*Math.exp(-t*1.52)*Math.min(1,Math.max(0,(t-.018)*15));
   }
 }
 reverb.buffer=ir;
 compressor=ctx.createDynamicsCompressor();
 compressor.threshold.value=-17;compressor.ratio.value=3.4;compressor.attack.value=.004;compressor.knee.value=14;compressor.release.value=.27;
 master=gainNode(ctx,.87);
 output.connect(dry).connect(compressor);
 output.connect(reverb).connect(wet).connect(compressor);
 echo.connect(gainNode(ctx,.142)).connect(compressor);echo.connect(gainNode(ctx,.25)).connect(reverb);
 tap=gainNode(ctx,1);
 compressor.connect(tap).connect(master).connect(ctx.destination);
 setVolume();
 if(ctx.state!=='running')ctx.resume();
}
// Build modal samples once per region with damped complex oscillators.
// Per-mode detuning, inharmonicity, hammer noise and two-stage decays give each key its own colour.
function sample(kind,root){
 let token=kind+'_'+root;
 if(buffers.has(token))return buffers.get(token);
 const pad=kind>=3, rate=32000, hz=440*Math.pow(2,(root-69)/12);
 const duration=[5.5,5.1,3.75,7,6][kind],len=Math.floor(rate*duration);
 let buf=audio.createBuffer(1,len,rate),data=buf.getChannelData(0);
 const modes=[
  [[1,.6,1.44],[1.0022,.21,1.24],[2.003,.216,.71],[3.005,.061,.49],[4.015,.043,.27],[5.43,.069,.21],[8.11,.023,.116],[10.58,.017,.055]],
  [[1,.53,1.03],[.9986,.24,1.28],[2.0005,.287,.64],[2.003,.105,.95],[3.002,.145,.42],[4.008,.083,.22],[5.012,.047,.21],[6.024,.034,.16],[7.044,.019,.14],[8.07,.013,.12]],
  [[1,.67,.76],[.997,.13,.52],[2.002,.28,.32],[3.003,.18,.32],[4.006,.075,.18],[5.009,.085,.133],[6.012,.083,.105],[7.024,.057,.061],[9.042,.04,.044],[12.05,.02,.029]],
  [[1,.39,7],[1.0032,.277,6],[.9974,.254,7],[2,.132,4],[1.994,.099,6],[3.008,.064,5],[4.005,.02,4]],
  [[1,.62,5],[.998,.14,5],[2,.25,3.9],[2.997,.071,3.1],[4.01,.024,2.6]]
 ][kind];
 for(let [ratio,amp,tau] of modes){
   const freq=hz*ratio;
   if(freq>13800)continue;
   let atten=Math.exp(-1/(rate*tau*(pad?1:clamp((380/hz)**.32,.69,1.45))));
   let step=TAU*freq/rate,c=Math.cos(step)*atten,d=Math.sin(step)*atten;
   let v=amp,w=0;
   if(pad){let phase=randAudio()*Math.PI;v=amp*Math.cos(phase);w=amp*Math.sin(phase)}
   for(let i=0;i<len;i++){data[i]+=w;const a=v*c-w*d;w=w*c+v*d;v=a}
 }
 let last=0;
 for(let i=0;i<len;i++){
   let t=i/rate;
   if(!pad&&t<.113){
     last+=.28*(randAudio()-last);
     data[i]+=last*(kind===0?.032:.137)*Math.exp(-t*67);
   }
   data[i]*=Math.min(1,(duration-t)/.11)*Math.min(1,t/[.007,.004,.002,.18,.08][kind]);
 }
 buffers.set(token,buf);
 return buf;
}
function voice(bus,key,kind,amp,t,len=4,pan=0){
 const root=3*Math.round(key/3),buf=sample(kind,root);
 const src=audio.createBufferSource(),g=gainNode(audio,0),space=audio.createStereoPanner();
 src.buffer=buf;src.playbackRate.value=2**((key-root)/12);
 space.pan.value=clamp(pan,-.8,.8);
 let a=[.004,.003,.002,.52,.16][kind],r=kind===3?.91:kind===4?.63:.35;
 t=Math.max(t,audio.currentTime);
 let end=t+Math.max(len,a+.05);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(amp,t+a);
 g.gain.setValueAtTime(amp,end);g.gain.linearRampToValueAtTime(0,end+r);
 src.connect(g).connect(space).connect(bus);
 src.start(t);src.stop(end+r+.01);
 const event={t,end:Math.min(end,t+[1.22,1.09,.74,6,5][kind]),kind,key,amp,bus,group:bus===output?0:bus===replyBus?1:2};
 activeNotes.add(event);if(recording)captured.push(event);
 src.onended=()=>{activeNotes.delete(event);src.disconnect();space.disconnect();g.disconnect()};
}
let playing=false, start=0,offset=0, cursor=0, backing=null;
let scheduled=[],replyBus=null, inputLine=[],replyMode=true, awaitingReply=false, nextReply=0, toneIndex=0;
function musicTime(){return playing?Math.max(0,audio.currentTime-start):offset}
function stopBus(bus,fade=.112){
 if(!bus)return;
 let t=audio.currentTime;bus.stopAt=t;bus.gain.setTargetAtTime(0,t,fade/4);
 setTimeout(()=>bus.disconnect(),(fade+.1)*1000);
}
function resetResponse(){
 inputLine=[];awaitingReply=false;
 if(replyBus){stopBus(replyBus,.21);replyBus=null}
 scheduled=scheduled.filter(n=>n.who!=='reply');
}
function perform(i,v=.36,x=null,y=null){
 boot();let now=audio.currentTime;
 if(replyBus)resetResponse();
 voice(output,midi(songs[scene],i),toneIndex,v,now,4.15,(i-4)*.1);
 strike(i,'me',x,y);
 if(replyMode){
   if(inputLine.length&&now-inputLine.at(-1).at<.085)inputLine.pop();
   inputLine.push({i,at:now});
   inputLine=inputLine.slice(-7);
   awaitingReply=true;
   nextReply=now+.83;
 }
}
function answer(){
 awaitingReply=false;
 let phrase=inputLine;inputLine=[];
 if(!replyMode||!phrase.length)return;
 let delay=.04, last=phrase.at(-1).i, dir=last>=4?-1:1;
 let center=last+dir*2;
 let ans=phrase.map((n,i)=>{
    let interval=(n.i-phrase[0].i);
    let p=center-interval;
    while(p>8)p-=5;while(p<0)p+=5;
    if(i>0&&i===phrase.length-1)p=[0,3,5,8].sort((a,b)=>Math.abs(p-a)-Math.abs(p-b))[0];
    return {i:p,d:i?clamp(n.at-phrase[i-1].at,.14,.68):0}
 });
 if(ans.length===1)ans.push({i:last>=4?5:3,d:.385});
 const bus=replyBus=gainNode(audio,1);bus.connect(output);
 for(let {i,d} of ans){
   delay+=d;
   let when=audio.currentTime+delay;
   voice(bus,midi(songs[scene],i),toneIndex===0?1:0,.256-.034*delay,when,3.8,-.31+(i-4)*.052);
   scheduled.push({at:when,i,who:'reply'});
 }
}
function play(){
 boot();
 let s=songs[scene];
 if(offset>s.length-.025)offset=0;
 start=audio.currentTime+.045-offset;playing=true;
 if(recording)tempoMark(audio.currentTime);
 backing=gainNode(audio,1);backing.connect(output);
 cursor=s.score.findIndex(n=>n.t>=offset-.011);
 if(cursor<0)cursor=s.score.length;
 if(offset>.2){
  for(let n of s.score)if(n.sound>=3&&n.t<offset-.011&&n.t+n.len>offset+.2)
   voice(backing,n.key,n.sound,n.gain,start+offset,n.t+n.len-offset,0);
 }
 schedule();updatePlayer()
}
function pause(reset=false){
 offset=reset?0:musicTime();playing=false;
 stopBus(backing);backing=null;
 scheduled=scheduled.filter(n=>n.who!=='piece');
 updatePlayer();
}
function schedule(){
 if(!audio)return;
 let now=audio.currentTime;
 if(awaitingReply&&now>=nextReply)answer();
 if(!playing)return;
 const s=songs[scene];
 while(cursor<s.score.length&&s.score[cursor].t+start<now+.26){
    const n=s.score[cursor++],at=n.t+start;
    if(at<now-.1)continue;
    voice(backing,n.key,n.sound,n.gain,at,n.len,clamp((n.key-62)*.014,-.35,.35)+.16*Math.sin(n.t));
    if(n.step>=0)scheduled.push({at,i:n.step,who:'piece'});
 }
 if(now-start>=s.length)pause(true);
}
setInterval(schedule,35);
// Record the internal stereo bus before monitor gain. No microphone permission required.
let recNode,recording=false,opening=false,chunks=[],frames=0,beginTime=0,lastURL='',silent;
function pack(left,right,n){
 let data=new Int16Array(n*2);
 for(let i=0;i<n;i++){
   data[i*2]=Math.max(-1,Math.min(1,left[i]))*32767;
   data[i*2+1]=Math.max(-1,Math.min(1,right[i]))*32767;
 }
 return data;
}
function newPart(data){
 if(!data?.length||!recording)return;
 let n=Math.min(data.length/2,180*audio.sampleRate-frames);
 if(n>0)chunks.push(n*2===data.length?data:data.slice(0,n*2));
 frames+=n;
 if(frames>=audio.sampleRate*180)endCapture();
}
async function capture(){
 if(opening)return;
 if(recording){endCapture();return}
 boot();opening=true;
 if(!silent){silent=gainNode(audio,0);silent.connect(audio.destination)}
 try{
   if(!recNode&&audio.audioWorklet){
    let url='data:text/javascript;charset=utf-8,'+encodeURIComponent(pack.toString()+`
    class Recorder extends AudioWorkletProcessor{
      constructor(){super();this.run=false;this.at=0;this.buf=new Int16Array(4096);
       this.port.onmessage=e=>{
         this.run=e.data;
         if(!this.run){this.port.postMessage(this.buf.slice(0,this.at));this.port.postMessage('end')}
         this.at=0;
       }
      }
      process(input){
       if(this.run&&input[0]?.length){
        let a=input[0],v=pack(a[0],a[1]||a[0],a[0].length);
        this.buf.set(v,this.at);this.at+=v.length;
        if(this.at>=4096){this.port.postMessage(this.buf);this.at=0}
       }
       return true;
      }
    }
    registerProcessor('pelagia-tap',Recorder);
    `);
    try{
     await audio.audioWorklet.addModule(url);
     recNode=new AudioWorkletNode(audio,'pelagia-tap',{numberOfInputs:1,numberOfOutputs:1,channelCount:2});
     recNode.port.onmessage=({data})=>data==='end'?finishCapture():newPart(data);
    }catch(err){console.warn('Using legacy recorder',err)}

   }
   if(!recNode){
    recNode=audio.createScriptProcessor(2048,2,2);
    recNode.onaudioprocess=({inputBuffer:b})=>{if(recording)newPart(pack(b.getChannelData(0),b.getChannelData(1),b.length))};
   }
   chunks=[];frames=0;beginTime=audio.currentTime;
   captured=[...activeNotes];tempi=[];tempoMark(beginTime);
   recording=true;
   tap.connect(recNode);recNode.connect(silent);recNode.port?.postMessage(true);
   updateRec();
 }catch(err){recording=false;toast('当前浏览器无法录音');console.warn(err)}
 finally{opening=false}
}
function endCapture(){
 if(!recording||opening)return;
 opening=true;
 if(recNode.port)recNode.port.postMessage(false);else finishCapture();
}
function finishCapture(){
 recording=false;opening=false;
 tap.disconnect(recNode);recNode.disconnect();updateRec();
 if(!frames){toast('录音太短，请再试一次');return}
 let size=frames*4,rate=audio.sampleRate;
 let header=new DataView(new ArrayBuffer(44));
 let u32=(i,n)=>header.setUint32(i,n,true),u16=(i,n)=>header.setUint16(i,n,true);
 let id=(i,s)=>[...s].forEach((c,k)=>header.setUint8(i+k,c.charCodeAt(0)));
 id(0,'RIFF');u32(4,36+size);id(8,'WAVEfmt ');u32(16,16);u16(20,1);u16(22,2);
 u32(24,rate);u32(28,rate*4);u16(32,4);u16(34,16);id(36,'data');u32(40,size);
 if(lastURL)URL.revokeObjectURL(lastURL);
 lastURL=URL.createObjectURL(new Blob([header,...chunks],{type:'audio/wav'}));chunks=[];
 if(playing)pause();resetResponse();
 if(document.body.classList.contains('focus'))immersion();
 $('file').src=lastURL;$('download').href=lastURL;
 $('download').download='Pelagia-'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'.wav';
 $('detail').textContent=clockText(frames/rate)+'　·　立体声　·　'+rate/1000+' kHz';
 exportMidi();$('guide').close();$('take').showModal();
}
