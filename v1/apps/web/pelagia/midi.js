// Standard MIDI File type 1. Preserve free timing, with independent parts for
// hands, replies and accompaniment. A tempo change does not shift earlier events.
const activeNotes=new Set();
let captured=[],tempi=[],midiURL='';
function tempoMark(when){
 const micro=Math.round(songs[scene].beat*2e6);
 if(tempi.length&&micro===tempi.at(-1).micro)return;
 const prev=tempi.at(-1);
 const ticks=prev?prev.ticks+(when-prev.when)*480e6/prev.micro:0;
 tempi.push({when,ticks,micro});
}
function exportMidi(){
 const bytes=(n,k=4)=>Array.from({length:k},(_,i)=>(n>>>((k-i-1)*8))&255);
 const ascii=s=>Array.from(s,c=>c.charCodeAt(0));
 const vlq=n=>{let v=[n&127];while(n>>=7)v.unshift(128|(n&127));return v};
 const limit=beginTime+frames/audio.sampleRate;
 const tick=t=>{
    const p=tempi.findLast(m=>m.when<=t)||tempi[0];
    return Math.max(0,Math.round(p.ticks+(t-p.when)*480e6/p.micro));
 };
 const parts=new Map(),programs=[8,0,24,48,42],names=['Glass','Felt piano','Pluck','Strings','Bass'];
 for(let n of captured){
   const a=Math.max(beginTime,n.t),b=Math.min(n.end,n.bus.stopAt??Infinity,limit);
   if(b-a<=.01||n.t<beginTime-.18&&n.kind<3)continue;
   const ch=n.group*3+n.kind;
   if(!parts.has(ch))parts.set(ch,[]);
   parts.get(ch).push({a:tick(a),b:Math.max(tick(a)+1,tick(b)),key:n.key,
      vel:clamp(Math.round(Math.sqrt(n.amp)*167),1,125),kind:n.kind,group:n.group});
 }
 captured=[];
 if(midiURL)URL.revokeObjectURL(midiURL);
 $('midi').hidden=!parts.size;
 if(!parts.size)return;
 const out=[new Uint8Array([...ascii('MThd'),...bytes(6),0,1,0,parts.size+1,...bytes(480,2)])];
 function track(name,events){
   const block=[0,255,3,name.length,...ascii(name)];let last=0;
   for(let [t,data] of events.sort((a,b)=>a[0]-b[0])){
     block.push(...vlq(t-last),...data);last=t;
   }
   block.push(...vlq(Math.max(0,tick(limit)-last)),255,47,0);
   out.push(new Uint8Array([...ascii('MTrk'),...bytes(block.length)]),new Uint8Array(block));
 }
 track('Pelagia',tempi.filter(m=>m.when<limit).map(m=>[tick(m.when),[255,81,3,...bytes(m.micro,3)]]));
 for(let [ch,seq] of [...parts].sort(([a],[b])=>a-b)){
   if(ch>=9)ch++; // Leave the percussion channel free.
   const {group,kind}=seq[0],events=[[0,[192|ch,programs[kind]]]],held={};
   for(const note of seq.sort((a,b)=>a.a-b.a)){
     const {a,b,key,vel}=note;
     if(held[key]&&held[key][0]>a)held[key][0]=a;
     events.push([a,[144|ch,key,vel]]);
     held[key]=[b,[128|ch,key,0]];events.push(held[key]);
   }
   track(['Player','Jellyfish','Accompaniment'][group]+' - '+names[kind],events);
 }
 midiURL=URL.createObjectURL(new Blob(out,{type:'audio/midi'}));
 $('midi').href=midiURL;$('midi').download=$('download').download.replace('.wav','.mid');
}
