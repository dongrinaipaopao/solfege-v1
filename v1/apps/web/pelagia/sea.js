// Floe • analytic swimming surfaces, drawn in a right-handed local coordinate system.
// +Y follows the wake. A point farther down a tentacle follows an earlier stroke.
const canvas = document.querySelector('#sea');
const TAU=Math.PI*2, clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)), mix=(a,b,t)=>a+(b-a)*t;
const themes=[
  {water:[.026,.42,.54], deep:[.004,.044,.088], light:[.48,.98,1.0], body:[1,.154,.125], edge:[1,.59,.29], other:[.13,.68,1],tip:[.53,1,1]},
  {water:[.105,.203,.503],deep:[.027,.018,.081],light:[.64,.52,1],body:[.19,.53,1],edge:[.32,1,.94],other:[.87,.32,.75],tip:[1,.74,.94]},
  {water:[.095,.39,.379],deep:[.013,.06,.08],light:[.82,1,.75],body:[.84,.38,.076],edge:[1,.91,.39],other:[.68,.25,.31],tip:[1,.74,.36]}
];
let palette=structuredClone(themes[0]), scene=0, T=0, power=0, kick=0, targetX=0,targetY=0,px=0,py=0, width=0,height=0, live=[], autoPulse=0;
const gl=canvas.getContext('webgl2',{alpha:false,powerPreference:'default',antialias:false,preserveDrawingBuffer:false,depth:false});
const common=`
precision highp float;
precision highp int;
uniform vec2 res;
uniform float time,energy;
uniform vec3 water,deep,light;
uniform sampler2D tex;
#define PI 3.14159265
#define TAU 6.2831853
#define sat(x) clamp(x,0.,1.)
float rnd(float n){return fract(52.982*fract(n*.06711056+n*.00583715));}
float hsh(vec2 p) {
 vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){return texture(tex,(p+.5)/256.).r;}
float sq(float x){return x*x;}
float fine(float a,float b,float x){return 1.-smoothstep(a,b,x);}
`;
const screen=`
out vec2 uv;
void main(){
 vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 uv=p;
 gl_Position=vec4(p*2.-1.,0.,1.);
}`;
const seaFrag=`
in vec2 uv;
out vec4 col;
uniform vec2 m;
uniform vec2 heart;
uniform vec3 hue;
void main(){
 vec2 p=vec2(uv.x,1.-uv.y);
 float a=res.x/res.y;
 vec2 q=(p-vec2(.64,-.16))*vec2(a,1.);
 float t=time*.081;
 // A rippling sun shaft, fan of dappled rays and caustics at the surface.
 float n=noise(p*vec2(4.,6.)+t*.5)+.5*noise(p*vec2(9.,9.)-t);
 float r=(q.x-.22+m.x*.013)/(.71+q.y);
 float u=r*8.+t*.35+.05*n;
 float c=noise(vec2(u,1.+t*.76))*.48+noise(vec2(u*3.8,4.-t))*.32+
         noise(vec2(u*13.,t+8.))*.14+noise(vec2(u*21.,t*1.6))*.06;
 float beam=smoothstep(.18,.97,c)*exp(-sq(r+.32)*2.3);
 float cloud=exp(-dot(q*vec2(.94,1.35),q*vec2(.94,1.35))*2.48);
 float well=exp(-sq((p.x-.57)*a)*.65);
 vec3 rgb=deep*(.81+.38*n)+water*(.070*well+.46*cloud+(.35*cloud+.07)*beam+.03*n)*(.8+.2*n);
 rgb+=light*(.15*beam+.138*cloud)*exp(-3.65*p.y);
 // Refracted, almost horizontal streaks.
 vec2 w=vec2(q.x*13./(q.y+.31),7./(q.y+.045));
 float d=noise(w+vec2(t,0.))*.63+noise(w*2.-t)*.37;
 rgb+=light*(.31*smoothstep(.49,.97,d)*(.2+beam)+beam*.45)*exp(-p.y*15.-sq(r+.4)*2.);
 vec2 rel=(p-heart)*vec2(a,1.);
 rgb+=hue*cloud*(.061+.12*energy)*exp(-dot(rel,rel)*9.);
 rgb*=1.-.36*smoothstep(.42,.97,length((p-.51)*vec2(1.45,1.2)));
 rgb*=1.-smoothstep(.52,1.07,p.y)*.7;
 col=vec4(rgb,1.);
}`;
const jellyVert=`
layout(location=0) in vec2 param;
layout(location=1) in float index;
uniform vec2 center;
uniform float radius,pitch,tilt,seed,age,hit;
uniform int part;
out vec3 pos;
out vec3 st;
out float id;
out float yaw;
float bend(float t){return .56*sin(t)+.24*sin(2.*t-.94)+.09*sin(3.*t-1.78);}
vec2 bell(float a,float v,float phase){
 float pulse=bend(phase-1.38*v);
 float f=v*1.85;
 float l= .62*cos(16.*a)+.26*cos(32.*a)+.12*cos(48.*a);
 float skirt=pow(v,7.);
 float rib=cos(a*16.+.4*sin(4.*a))*sin(v*3.14159);
 float R=sin(f)*(1.+.116*pulse*v+.015*rib+.016*sin(a*3.+phase)*v+.035*l*skirt+.024*hit);
 float Y=-.86*cos(f)*(1.-.095*pulse)+.06*pulse*v-.08 +skirt*(-.082*l+.034*sin(a*7.+phase)+.052*cos(a*3.+1.)+.015*sin(a*39.+phase*3.));
 return vec2(R,Y);
}
vec3 polar(float a,vec2 p){return vec3(p.x*cos(a),p.y,p.x*sin(a));}
vec3 jelly(float a,float v,float phase){
 vec2 b=bell(a,v,phase);
 if(part==1){
   b.x*=.94;
   b.y+=.208*(1.-v*v)+.039;
 }
 if(part==2){
   float f=v*PI;
   float petal=.6+.17*cos(a*4.)+.04*cos(a*8.);
   b=vec2(sin(f)*petal*(1.+.07*sin(a*13.+age)+.12*bend(phase)),.09-.435*cos(f)+.1*cos(4.*a)*sin(f)+.052*cos(12.*a+.6*age)*sin(f));
 }
 return polar(a,b);
}
vec3 wake(float v, float t){
 return vec3((.21+.16*sin(t*.76-v*2.+seed))*v+.15*sin(v*3.+t)*v,0.,.12*sin(t-v*3.)*v);
}
vec3 cord(float a,float v,float num,float phase){
 float k=hsh(vec2(num,8.)), j=hsh(vec2(num,24.));
 float f=v*(.88+2.84*k);
 float lag=phase-f*1.8;
 vec2 b=bell(a,1.,lag);
 float p=a+f*.28*sin(lag*.43+a*2.);
 float R=b.x*(1.-.21*sin(f*1.77)*min(1.,f*2.))+.075*f*sin(f*3.2-age+a*4.)+.08*sin(7.*f+num+age)*min(1.,f);
 vec3 s=polar(p,vec2(R,b.y+f*(.78+j*.26)));
 s.xz+=vec2(cos(f*9.+lag+num),sin(f*10.+lag+num))*(.008+.043*j)*min(1.,f*1.8);
 return s+wake(f,age*.61);
}
vec3 frill(float a,float w,float v,float phase,float num){
 float j=hsh(vec2(num,3.));
 float l=v*(1.32+1.28*j);
 float t=age*.81;
 float p=a+l*.57+.7*sin(3.*l-t+a);
 float wid=(.084+.084*j)*(.35+.65*sin(pow(v,.66)*PI))*(1.-pow(v,5.));
 float spin=l*(4.+j*3.)-t*1.35+a*3.5+.77*sin(l*8.+a);
 float ruffle=sin(l*24.+a*3.+.82*sin(12.*l-t)+t)+.54*sin(49.*l+t*1.4-a)+.28*sin(107.*l-t*3.+a*.32)+.14*cos(173.*l+a);
 float heft=1.-.4*v;
 float flap=wid*(w*(1.16+.24*ruffle));
 float R=(.25+.154*sin(l*3.1+a*4.-t)+.055*cos(6.*l+a+t))*(.69+.56*v);
 vec3 s=polar(p,vec2(R,.17+l*(.91+.06*sin(a+l*5.-t))+.06*bend(phase-l*2.)));
 vec2 e=vec2(cos(spin),sin(spin));
 s.xz+=flap*e+wid*(.44*ruffle*w*w+.24*sin(8.*l-t))*vec2(-e.y,e.x);
 s.y+=heft*.049*ruffle*w*w+.067*sin(9.*l-t+a)*w;
 return s+wake(l,age*.61);
}
void main(){
 float phase=age*1.46+seed;
 float turn=seed+.17*sin(age*.37+seed);
 float u=param.x,v=param.y;
 float a=u*TAU+turn;
 vec3 s;
 id=index;
 yaw=turn;
 if(part<3) s=jelly(a,v,phase);
 else if(part==3){
    a=index*2.3999632+turn;
    s=frill(a,u*2.-1.,v,phase,index);
 }
 else {
    a=index*2.3999632+turn;
    if(mod(index,3.)==1.)a=(index-1.)*2.3999632+turn+.032;
    s=cord(a,v,index,phase);
    float k=hsh(vec2(index,6.5));
    float wid=max(.0034+.0036*k*k,1.15/radius);
    s.x+=(2.*u-1.)*wid;
 }
 float c=cos(pitch),f=sin(pitch);
 pos=vec3(s.x,s.y*c-s.z*f,s.y*f+s.z*c);
 st=vec3(u,v,a);
 vec2 q=center+mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt))*pos.xy*radius;
 gl_Position=vec4((2.*q/res-1.)*vec2(1,-1),0.,1.);
}`;
const jellyFrag=`
in vec3 pos;
in vec3 st;
in float id;
in float yaw;
out vec4 col;
uniform vec3 body,edge;
uniform int part;
uniform float age,hit,brightness,radius,ring;
float dots(vec2 uv,float sz){
 vec2 i=floor(uv), p=fract(uv)-.5;
 float k=hsh(i);
 float r=length(p-.46*(vec2(k,hsh(i+64.))-.5));
 return fine(sz*k*.57,sz*k+.036,r)*k*k;
}
void main(){
 float u=st.x,v=st.y,a=st.z,t=age;
 float depth=smoothstep(-.88,.65,pos.z);
 vec3 rgb;
 float opacity=0.;
 vec3 whiten=mix(edge,vec3(1.),.67);
 vec3 coral=mix(body,edge,.16+hit*.39);
 if(part==4){
   float w=1.-2.*abs(u-.5);
   float k=hsh(vec2(id,37.));
   float bead=pow(max(0.,cos(187.*v+id*87.+t*3.)),10.);
   rgb=mix(coral,whiten,k*k*.86)*
       ((.22+.65*k)*(.4+.6*depth)+.27*bead+.035);
   rgb*=w*pow(1.-v,.95)*(.80+.31*sin(v*19.+a*4.-t*1.7)+.25*hit);
   col=vec4(rgb*brightness,0.);
   return;
 }
 vec3 norm=normalize(cross(dFdx(pos),dFdy(pos)));
 float ndv=abs(norm.z);
 float fres=pow(1.-ndv,2.6);
 float f=noise(vec2(29.*u,14.*v)+.35*t);
 float g=noise(vec2(77.*u,51.*v)-.52*t);
 float b=noise(vec2(140.*u,141.*v)+.63*t);
 float caustic=.55*f+.27*g+.18*b;
 if(part==0){
   // Radial canals and interlaced anastomosing veins.
   float A=a*16.+.28*sin(18.*v+a*8.+.55*t)*v+.7*sin(a*4.)+.14*sin(v*27.+a*26.)*v;
   float rib=.5+.5*cos(A);
   float root=sin(v*PI*.75);
   float meander=.4*sin(A*3.+v*7.-t)+.64*sin(19.*v+A+t*.42)+.08*sin(A*23.+v*31.);
   float thin=cos(A*3.+meander*1.7+v*5.);
   float cap=fine(.1,.47,v);
   float canals=(.044*pow(rib,7.)+.109*pow(rib,86.)+
               .076*smoothstep(.92,.999,thin)*v);
   float web=abs(sin(58.*u+sin(v*33.+a*7.)*.6+sin(a*34.+v*9.+f)*.7+v*14.)*.45+
       sin(39.*v+meander*.8+4.*a)*.55+.56*(caustic-.5));
   float lace=fine(.0,.069,web)*.3*smoothstep(.36,.94,v);
   float flecks=dots(vec2(u*92.,v*33.),.225)*.37+dots(vec2(u*181.,v*64.),.193)*.43;
   float diff=max(0.,dot(norm,vec3(-.3,-.85,.4)));
   float silk=.45+.82*caustic;
   float grain=.15*pow( .5+.5*cos(a*142.+v*6.+f*7.),3.);
   float lip=pow(v,47.)*.36+.64*smoothstep(.988,1.,v);
   float rim=pow(.5+.5*cos(v*199.+a*2.+meander*.52),6.)*pow(v,9.)*.28;
   vec3 pearl=mix(coral,whiten,.22+.64*fres+.14*f);
   rgb=coral*(.119+.159*cap+.036*grain+.096*sq(1.-rib)+.056*diff)*silk+
       pearl*(canals+lace+(.19+.51*cap)*fres+.045*grain)*silk+
       whiten*(flecks*(.2+root)+.116*pow(1.-ndv,9.)+.09*cap*cap);
   rgb+=mix(edge,whiten,.54)*((lip*(.64+.38*sin(a*59.+v*6.)+.43*b)+rim)*(.39+.79*depth));
   float band=exp(-sq((v-ring)*7.));
   rgb+=whiten*.22*band*(.41+caustic)+edge*.081*smoothstep(.83,.98,v);
   rgb*=.53+.55*depth;
   opacity=(.14+.25*fres+.25*cap)*depth;
 }else if(part==1){
    float stria=(.5+.5*cos(a*64.+v*24.+f*4.));
    rgb=coral*(.06+.072*stria+.16*fres)*(.23+.74*v)*(.26+caustic)
       +edge*(.54*pow(v,42.)+dots(vec2(150.*u,31.*v),.29)*.48)*(.32+.68*depth);
 }else if(part==2){
    float w=sin(a*8.+v*4.+sin(v*16.+t)*.35);
    rgb=mix(coral,edge,.46+.3*w)*(.143+.137*w+.46*fres)*(.65+.55*caustic);
    rgb+=whiten*(.13*smoothstep(.85,.99,cos(a*48.+f*3.))+.14*fres)*sin(v*PI);
 }else{
    float fold=.5+.5*sin(v*111.+id+4.*f);
    float mist=.48+.71*caustic;
    float rim=pow(abs(2.*u-1.),7.);
    float silk=.5+.5*sin(u*42.+v*9.+t+g*3.);
    float band=.35+.65*smoothstep(-.48,.48,pos.z);
    rgb=coral*(.084+.057*silk+.048*fold+.13*fres)+
         mix(edge,whiten,.38)*(.176*rim+.121*fres+.035*silk*silk+.133*pow(fold,6.)*rim);
    rgb*=1.27*mist*band*pow(1.-v,.54);
    opacity=.093*band*(1.-v);
 }
 col=vec4(rgb*brightness*(.93+.22*hit),opacity*brightness);
}`;
const dustVert=`
uniform vec2 m;
uniform vec3 hue;
out vec3 tint;
out float blur;
void main(){
 float j=float(gl_VertexID)+1.;
 vec2 seed=vec2(j,hsh(vec2(j,17.)));
 float z=hsh(seed);
 vec2 p=vec2(hsh(seed+1.),hsh(seed+3.));
 float t=time*(.05+.17*z);
 p+=vec2(.014*sin(t+j)+.033*t,.019*sin(t*1.3+j*1.5)+t*.083);
 p=fract(p+.024*z*m);
 gl_Position=vec4(p*2.1-1.05,0.,1.);
 float hot=hsh(seed+24.);
 float k=pow(hot,6.);
 blur=smoothstep(.975,1.,z);
 gl_PointSize=max(1.4,(1.28+z*z*2.4+k*6.+blur*27.)*res.y/1000.);
 float sparkle=sq(sin(t*4.+j));
 tint=mix(light,hue,step(.85,hsh(seed-1.)))*(.15+.85*z)*(.29+.91*k)*(.35+.8*sparkle)*(1.+energy);
}`;
const dustFrag=`
in vec3 tint;
in float blur;
out vec4 col;
void main(){
 float r=length(gl_PointCoord-.5)*2.;
 float val=exp(-r*r*3.)*.28+exp(-r*r*14.)*.97;
 col=vec4(tint*mix(val,.061*fine(.66,1.,r),blur),0.);
}`;
const downFrag=`
in vec2 uv;
out vec4 col;
uniform sampler2D source;
uniform vec2 stepUV;
void main(){
 vec2 b=stepUV, c=b*vec2(-1,1);
 col=texture(source,uv)*.36+.16*(texture(source,uv+b)+texture(source,uv-b)+texture(source,uv+c)+texture(source,uv-c));
}`;
const finalFrag=`
in vec2 uv;
uniform sampler2D source,s1,s2,s3,s4,s5;
out vec4 col;
void main(){
 vec3 raw=texture(source,uv).rgb;
 vec3 glow=texture(s1,uv).rgb*.08+texture(s2,uv).rgb*.12+texture(s3,uv).rgb*.16+texture(s4,uv).rgb*.23+texture(s5,uv).rgb*.34;
 vec3 c=raw+glow*glow*.765+.276*glow;
 c=c/(.94+c*.73);
 c*=1.20;
 c+=.017*(hsh(uv*res)-.5);
 col=vec4(c,1.);
}`;
function renderer(g){
 const hdr=g.getExtension('EXT_color_buffer_float');
 function program(v,f){
   let p=g.createProgram(),loc={};
   for(let [s,type] of [[v,g.VERTEX_SHADER],[f,g.FRAGMENT_SHADER]]){
    let sh=g.createShader(type);
    g.shaderSource(sh,'#version 300 es\n'+common+s);g.compileShader(sh);
    if(!g.getShaderParameter(sh,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(sh));
    g.attachShader(p,sh);g.deleteShader(sh);
   }
   g.linkProgram(p);
   if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));
   return values=>{
    g.useProgram(p);
    for(let [k,x] of Object.entries(values)){
      let l=loc[k]??=g.getUniformLocation(p,k);
      if(Array.isArray(x)) (x.length==3?g.uniform3fv:g.uniform2fv).call(g,l,x);
      else if(typeof x==='number') (['part','tex','source','s1','s2','s3','s4','s5'].includes(k)?g.uniform1i:g.uniform1f).call(g,l,x);
    }
   }
 }
 const bg=program(screen,seaFrag),jelly=program(jellyVert,jellyFrag),dust=program(dustVert,dustFrag),down=program(screen,downFrag),composite=program(screen,finalFrag);
 function texture(w,h,noise=false){
   let t=g.createTexture();
   g.bindTexture(g.TEXTURE_2D,t);
   let src=null;
   if(noise){
     src=new Uint8Array(w*h);
     let k=38571;
     for(let i=0;i<src.length;i++)src[i]=(k=Math.imul(k,16807)>>>0)>>>24;
   }
   g.texImage2D(g.TEXTURE_2D,0,noise?g.R8:hdr?g.RGBA16F:g.RGBA8,w,h,0,noise?g.RED:g.RGBA,noise||!hdr?g.UNSIGNED_BYTE:g.HALF_FLOAT,src);
   for(let key of [g.TEXTURE_MAG_FILTER,g.TEXTURE_MIN_FILTER])g.texParameteri(g.TEXTURE_2D,key,g.LINEAR);
   for(let key of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,key,noise?g.REPEAT:g.CLAMP_TO_EDGE);
   return t;
 }
 function bind(slot,t){g.activeTexture(g.TEXTURE0+slot);g.bindTexture(g.TEXTURE_2D,t)}
 const noise=texture(256,256,true);
 let targets=[];
 function prepare(w,h){
   for(let b of targets){g.deleteTexture(b.t);g.deleteFramebuffer(b.f)}
   targets=[];
   for(let i=0;i<=5;i++){
     let t=texture(w,h),f=g.createFramebuffer();
     g.bindFramebuffer(g.FRAMEBUFFER,f);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,t,0);
     targets.push({w,h,t,f});
     w=Math.max(1,w>>1);h=Math.max(1,h>>1);
   }
 }
 function target(b){g.bindFramebuffer(g.FRAMEBUFFER,b?.f||null);g.viewport(0,0,b?.w||width,b?.h||height)}
 function mesh(U,V,count=1){
   let pts=[],inds=[],vao=g.createVertexArray();
   for(let j=0;j<count;j++){
     for(let y=0;y<=V;y++){
       for(let x=0;x<=U;x++){
         let i=pts.length/3;
         pts.push(x/U,y/V,j);
         if(x&&y)inds.push(i-U-2,i-U-1,i,i,i-1,i-U-2);
       }
     }
   }
   g.bindVertexArray(vao);
   g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array(pts),g.STATIC_DRAW);
   g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,12,0);
   g.enableVertexAttribArray(1);g.vertexAttribPointer(1,1,g.FLOAT,false,12,8);
   g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ELEMENT_ARRAY_BUFFER,new Uint32Array(inds),g.STATIC_DRAW);
   return ()=>{g.bindVertexArray(vao);g.drawElements(g.TRIANGLES,inds.length,g.UNSIGNED_INT,0)};
 }
 const hero=[mesh(256,76),mesh(192,52),mesh(152,45),mesh(13,310,9),mesh(1,144,76)];
 const mid=[mesh(112,32),mesh(80,18),mesh(64,20),mesh(5,85,7),mesh(1,64,38)];
 const far=[mesh(64,16),mesh(40,9),mesh(32,10),mesh(3,32,5),mesh(1,30,24)];
 let quad=()=>{g.bindVertexArray(null);g.drawArrays(g.TRIANGLES,0,3)};
 return function render(){
   if(targets[0]?.w!==width||targets[0]?.h!==height)prepare(width,height);
   const pal=palette, params={time:T,res:[width,height],tex:0,water:pal.water,deep:pal.deep,light:pal.light,energy:power,m:[px,py],hue:pal.edge};
   let creatures=swarm(),lead=creatures[0];
   target(targets[0]);bind(0,noise);
   g.disable(g.BLEND);
   bg({...params,heart:[lead.x,lead.y]});quad();
   g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);
   for(let o of creatures.reverse()){
     let {x,y,size:radius,tilt,pitch,age,seed,hit,brightness,primary}=o;
     let meshes=primary?hero:brightness>.35?mid:far;
     jelly({res:params.res,tex:0,center:[x*width,y*height],radius,tilt,pitch,age,seed,hit,brightness,ring:Math.min(2,(T-(primary?pulseStart:blueStart))*1.6-.16),body:primary?pal.body:pal.other,edge:primary?pal.edge:pal.tip});
     for(let part of [4,3,2,1,0]){jelly({part});meshes[part]()}
   }
   dust(params);g.bindVertexArray(null);g.drawArrays(g.POINTS,0,Math.floor(1550*width/height)+400);
   g.disable(g.BLEND);
   for(let i=1;i<targets.length;i++){
     let b=targets[i-1];target(targets[i]);bind(0,b.t);
     down({source:0,stepUV:[1.23/b.w,1.23/b.h]});quad();
   }
   target(null);targets.forEach((b,i)=>bind(i,b.t));
   composite({source:0,s1:1,s2:2,s3:3,s4:4,s5:5,res:params.res});quad();
 }
}
function swarm(){
 let narrow=width/height<=.97||(innerWidth<=740&&innerHeight>=530);
 const swim=[
   [narrow?.608:.635,narrow?.293:.355,1,.42,.3,1,1.1],
   [narrow?.135:.44,narrow?(innerHeight<700?.264:.333):.657,.287,-.46,-.18,.69,3.8],
   [narrow?.855:.915,narrow?.142:.221,.196,-.39,.18,.49,2.6],
   [.88,.49,.092,.52,-.12,.22,9.7],
   [.329,.151,.105,.33,.21,.21,5.3],
   [.26,.19,.056,.44,.18,.13,5.9],
   [.963,.358,.059,-.25,.3,.17,1.6],
   [.077,.721,.15,-.52,.14,.16,7.9]
 ];
 return swim.map(([x,y,s,tilt,pitch,b,seed],i)=>{
   let a=T*(i===0?.63:.66+.041*i)+seed*4.1,h=i?autoPulse:power;
   let drift=Math.sin(a*.34+seed);
   let k=Math.sin(a*1.46+seed-.7);
   x+=.02*drift+.025*s*px+.004*k;
   y+=.03*Math.cos(a*.39)+.012*k+py*.024*s-.013*h;
   return {x,y,size:Math.min(width*(narrow?.277:.188),height*.245)*s,
     tilt:tilt+.16*Math.cos(a*.46+seed)+.075*px*s, pitch:pitch+.12*Math.sin(a*.42+seed)+.047*py*s,
     age:a,seed,hit:h,brightness:b*(1+(i?.6*autoPulse:0)),primary:i===0};
 });
}
let pulseStart=-4,blueStart=-4;
// A lightweight line drawing for browsers where WebGL 2 is unavailable.
function ink(){
 const fallback=document.createElement('canvas');
 fallback.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
 canvas.after(fallback);
 const c=fallback.getContext('2d'),color=(v,a)=>'rgba('+v.map(x=>Math.round(x*255)).join(',')+','+clamp(a)+')';
 function path(n,point,fill,stroke,w){
  c.beginPath();
  for(let i=0;i<=n;i++)c.lineTo(...point(i/n));
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke()}
 }
 return ()=>{
  if(fallback.width!==width||fallback.height!==height){fallback.width=width;fallback.height=height}
  c.clearRect(0,0,width,height);
  let water=c.createRadialGradient(width*.65,-height*.05,0,width*.65,0,Math.max(height,width*.67));
  water.addColorStop(0,color(palette.water,.94));water.addColorStop(.86,color(palette.deep,1));
  c.fillStyle=water;c.fillRect(0,0,width,height);
  c.globalCompositeOperation='lighter';
  for(let i=0;i<1100;i++){
   let x=(i*113.567+T*(i%6+1))%width,y=height-((i*37.698+T*(i%13))%height);
   c.fillStyle=color(palette.light,.1+.12*(1+Math.sin(37*i+T)));
   let r=height*(.0008+.00025*(i%8));c.fillRect(x,y,r,r);
  }
  for(let o of swarm().reverse()){
   const s=o.size,t=o.age,base=o.primary?palette.body:palette.other,edge=o.primary?palette.edge:palette.tip;
   const b=o.brightness,hit=o.hit,r=1+.068*Math.sin(1.53*t+o.seed)+.025*hit;
   c.save();c.translate(o.x*width,o.y*height);c.rotate(-o.tilt);c.scale(s*r,s/r);
   let halo=c.createRadialGradient(0,-.07,0,0,0,1.67);
   halo.addColorStop(0,color(edge,(.35+.25*hit)*b));halo.addColorStop(1,color(base,0));
   c.fillStyle=halo;c.fillRect(-1.7,-1.8,3.4,3.6);
   for(let j=0;j<(o.primary?90:26);j++){
    let a=j*2.4,d=Math.cos(a),z=Math.sin(a);
    let stretch=1.21+2.3*(.5+.5*Math.sin(a*3.1));
    let grad=c.createLinearGradient(0,0,0,stretch);
    grad.addColorStop(0,color(j%3?edge:base,b*(.18+.1*z)));grad.addColorStop(1,color(base,0));
    path(o.primary?55:22,u=>{
     let v=u*stretch;
     return [d*(j%2===0?.35:1)*(.96-.14*Math.sin(v*3))+.16*v*Math.sin(t-v*2)+.18*v+.09*v*Math.sin(a+3*v+.83*t)+.062*Math.sin(v*13+a+t)*Math.min(1,v*7),v+.19-.24*z];
    },null,grad,Math.max(j%2?.005:.027,.81/s));
   }
   const skirt=a=>[Math.cos(a),.16-.26*Math.sin(a)-.045*Math.cos(18*a+t*.59)];
   let glow=c.createLinearGradient(0,-.94,0,.4);
   glow.addColorStop(0,color(edge,b*.59));glow.addColorStop(.54,color(base,b*.17));glow.addColorStop(1,color(edge,b*.35));
   path(250,u=>u<.5?[-Math.cos(u*TAU),.116-1.04*Math.sin(u*TAU)]:skirt((u-.5)*TAU),glow,color(edge,b*.65),.009);
   path(260,u=>skirt(TAU*u),color(base,b*.105),color(edge,b*.6),.013);
   for(let j=0;j<84;j++){
    let a=j/84*TAU,[x,y]=skirt(a);
    path(26,u=>[x*Math.sin(u*1.62)+.02*Math.sin(a*7+t+u*9)*u,y-(.93+y)*Math.cos(u*Math.PI*.5)],null,color(edge,(j%4?.041:.107)*b),.008);
   }
   for(let j=0;j<(o.primary?1050:92);j++){
    let x=Math.sin(58*j),v=.44+.44*Math.cos(5.81*j),y=.11-v;
    if(x*x+v*v>1)continue;
    c.beginPath();c.arc(x,y,.003+.003*Math.cos(16*j),0,TAU);
    c.fillStyle=color(edge,b*(.45+.29*Math.sin(t+j)));c.fill();
   }
   c.restore();
  }
  c.globalCompositeOperation='source-over';
 };
}
let drawSea;
try{drawSea=gl?renderer(gl):ink()}catch(e){console.warn(e);drawSea=ink()}
function resize(){
 const d=Math.min(devicePixelRatio||1,2,Math.sqrt(3850000/(innerWidth*innerHeight)));
 width=canvas.width=Math.round(innerWidth*d);
 height=canvas.height=Math.round(innerHeight*d);
}
function waterFrame(dt){
 T+=dt;
 power=mix(power,kick,1-Math.exp(-dt*18));kick*=Math.exp(-dt*2.3);autoPulse*=Math.exp(-dt*1.9);
 px=mix(px,targetX,1-Math.exp(-dt*1.95));py=mix(py,targetY,1-Math.exp(-dt*1.95));
 for(let k in palette)for(let j=0;j<3;j++)palette[k][j]=mix(palette[k][j],themes[scene][k][j],1-Math.exp(-dt*2.3));
 drawSea?.();
}
resize();
window.addEventListener('resize',resize);
