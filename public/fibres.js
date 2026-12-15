/* تَساق: محرّك الألياف الذهبية. مسرح ثابت، والتمرير يشغّل قصة وحدة: مروحة، جدار، فرشاة، شعاع، ساعة رملية، أنبوب، قزحية.
   WebGL2 بدون مكتبات. لو ما فيه WebGL2 يبقى النص شغّال فوق لون المسرح. */
(() => {
"use strict";
const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
const story = document.getElementById("story");
const stage = document.getElementById("stage");
const cv = document.getElementById("fx");
if (!story || !stage) return;
const MIR = document.documentElement.dir === "rtl" ? -1 : 1;

/* ---------- المسارات: منحنى تكعيبي رتيب (فريتش-كارلسون)، أطراف مسطحة، بدون تجاوز ---------- */
function T(ts, vs) {
  const n = ts.length, d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d[i] = (vs[i + 1] - vs[i]) / (ts[i + 1] - ts[i]);
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b;
    if (h > 9) { const k = 3 / Math.sqrt(h); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  return t => {
    if (t <= ts[0]) return vs[0];
    if (t >= ts[n - 1]) return vs[n - 1];
    let i = 0; while (t > ts[i + 1]) i++;
    const h = ts[i + 1] - ts[i], s = (t - ts[i]) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * vs[i] + (s3 - 2 * s2 + s) * h * m[i] + (-2 * s3 + 3 * s2) * vs[i + 1] + (s3 - s2) * h * m[i + 1];
  };
}
const SK = [0, 2.5, 3.0, 10.5, 11.1, 18.0], TK = [3.2, 5.7, 7.0, 14.5, 15.7, 22.6];
function tauOf(s) {
  if (s <= 0) return TK[0];
  for (let i = 0; i < SK.length - 1; i++) if (s <= SK[i + 1]) return TK[i] + (s - SK[i]) / (SK[i + 1] - SK[i]) * (TK[i + 1] - TK[i]);
  return TK[TK.length - 1];
}
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const prog = (x, a, b) => clamp((x - a) / (b - a), 0, 1);
const ease = p => p * p * (3 - 2 * p);

/* intro (seconds since load) */
const I = {
  len: T([0.2, 0.4, 0.6, 1.0, 1.5, 2.1], [0, .26, .43, .72, .9, 1]),
  fill: T([0.3, 2.0], [0.3, 1]),
  settle: T([1.9, 3.0], [0, 1]),
  bokeh: T([0.9, 1.8], [0, 1])
};
/* story (τ) */
const S = {
  dolly: T([3.2, 3.6, 4.0, 4.4, 5.4], [0, .5, 2.4, 3.2, 3.5]),
  yaw: T([3.2, 4.4], [0, .18]),
  drop: T([3.2, 4.4], [0, .25]),
  waveAdd: T([3.2, 4.4, 7.0, 8.4], [.012, .23, .23, .03]),
  waveMul: T([7.0, 8.4], [1, .4]),
  curl: T([3.2, 4.4], [0, .35]),
  wallX: T([3.2, 3.6, 4.6, 7.0], [.47, .48, .53, .55]),
  wallBeads: T([3.2, 3.4, 7.2, 8.2], [0, 1, 1, 0]),
  hSpread: T([7.0, 8.4], [1, .38]), hDens: T([7.0, 8.4], [1, .3]),
  hA: T([7.0, 8.4, 9.6, 11.6], [1, .75, .75, 0]), hShift: T([9.2, 11.6], [0, .25]),
  bokehOut: T([3.3, 4.6], [1, 0]),
  line: T([4.15, 4.6], [0, 1]),
  bRev: T([4.6, 4.7, 4.85, 5.0, 5.2, 5.5, 5.9], [0, .2, .38, .52, .68, .86, 1]),
  node: T([4.45, 4.65, 9.6, 10.4], [0, 1, 1, 0]),
  bW: T([7.0, 8.2], [2.8, 1.9]), bFoc: T([7.0, 8.0], [2.8, 0]),
  droop: T([4.6, 7.0, 7.6, 8.2, 9.2], [2.2, 2.0, .9, .2, .1]),
  bSpread: T([4.6, 7.0, 8.0, 9.2], [1.0, 1.1, 1.8, 2.2]),
  nodeX: T([7.0, 9.8], [.605, 1.08]), nodeY: T([7.0, 9.8], [.5, .18]),
  w2x: T([8.5, 9.05, 9.1, 9.25, 9.8, 10.5, 11.5], [.38, .47, .49, .52, .58, .62, .7]),
  w2soft: T([8.5, 9.05], [.2, .02]), w2on: T([8.4, 8.6], [0, 1]), w2dim: T([8.5, 9.05], [.9, .18]),
  w2beads: T([8.55, 9.0, 10.4, 11.2], [0, 1, 1, 0]),
  bA: T([10.6, 12.0], [1, 0]),
  beRev: T([9.0, 9.3, 9.6, 10.0, 10.4], [0, .2, .45, .8, 1]),
  anchorX: T([9.0, 9.8, 10.5, 11.5, 12.4], [.52, .58, .62, .66, .5]),
  R: T([9.0, 10.4, 12.0, 12.8, 13.4, 14.0, 14.5, 15.7, 16.4], [.04, .4, .09, .2, .62, 1.0, 1.35, 1.35, .03]),
  roll: T([9.0, 12.0, 12.4, 12.8, 13.1, 13.4, 13.7, 14.0, 14.5], [0, -.35, -.52, -.7, -1.15, -1.8, -2.62, -3.1, -Math.PI]),
  hour: T([13.4, 14.2], [0, 1]), twist: T([13.4, 14.5], [.6, 2.75]), snap: T([13.6, 14.3], [0, 1]),
  beW: T([9.0, 12.8, 14.0, 16.0, 16.6], [1.6, 1.9, 3.6, 3.6, 2.2]),
  beFoc: T([12.9, 13.3, 13.5, 13.9], [0, 9, 9, 0]),
  bYaw: T([13.4, 14.4, 16.0, 16.6], [0, .5, .5, 0]),
  bLen: T([9.0, 12.0, 13.4, 14.2], [1.25, 1.4, 1.2, .9]),
  cen: T([11.4, 13.0], [0, 1]),
  tube: T([16.0, 16.6], [0, 1]),
  tScale: T([16.0, 16.4, 16.8, 17.2, 17.6, 18.0, 18.4], [.7, .82, .98, 1.08, 1.22, 1.5, 1.9]),
  tZ: T([16.0, 16.6, 17.0, 17.6, 18.0, 18.4], [0, .6, .9, 1.4, 3.0, 4.4]),
  tDx: T([16.0, 18.4], [0, .7]), tTilt: T([16.0, 18.4], [0, .9]), tR: T([16.0, 18.4], [.045, .05]),
  beA: T([9.0, 9.1, 18.2, 18.6], [0, 1, 1, 0]),
  ri: T([18.6, 18.8, 19.2, 19.6, 20.2], [.03, .04, .09, .16, .32]),
  ro: T([18.6, 18.8, 19.2, 19.6, 20.2], [.05, .09, .19, .45, .95]),
  iTilt: T([18.6, 20.2], [.8, .5]), iY: T([18.6, 20.2], [.5, .4]), iA: T([18.55, 18.8], [0, 1]),
  end: T([19.3, 20.2, 21.4, 22.6], [0, .45, .85, 1])
};
/* tube path: enters low left, loops up, curls down, exits right (screen units) */
const PATH = [[-.15, .86], [.04, .8], [.19, .7], [.3, .55], [.37, .38], [.45, .24], [.55, .19], [.63, .26], [.65, .41], [.58, .52], [.48, .5], [.45, .38], [.53, .3], [.68, .37], [.86, .5], [1.18, .6]];

/* ---------- النصوص: ظهور بالحروف العشوائية ---------- */
const AR = "ابتثجحخدذرزسشصضطظعغفقكلمنهوي";
const beats = {};
document.querySelectorAll("[data-beat]").forEach(el => {
  const lines = [...el.querySelectorAll(".scr")].map(n => {
    const txt = n.textContent.trim();
    n.textContent = "";
    const sr = document.createElement("span"); sr.className = "sr"; sr.textContent = txt + " ";
    const vis = document.createElement("span"); vis.setAttribute("aria-hidden", "true");
    n.append(sr, vis);
    return { n, vis, txt, last: "" };
  });
  beats[el.dataset.beat] = { el, lines, on: false, t0: 0, fades: [...el.querySelectorAll(".fade")], wipe: el.querySelector(".wipe"), late: el.querySelector(".late") };
});
function scramble(b, now) {
  const el = (now - b.t0) / 1000;
  let done = true;
  b.lines.forEach((L, li) => {
    const t = el - li * 0.27;
    const k = RM ? L.txt.length : clamp(Math.floor(t / 0.028), 0, L.txt.length);
    if (k < L.txt.length) done = false;
    let rest = "";
    if (t > 0) for (let i = k; i < L.txt.length; i++) { const c = L.txt[i]; rest += c === " " ? " " : AR[(Math.random() * AR.length) | 0]; }
    const key = k + "|" + (t > 0 ? 1 : 0);
    if (key === L.last && Math.random() > .35) return;
    L.last = key;
    const a = L.txt.slice(0, k);
    L.vis.innerHTML = "";
    L.vis.append(a);
    if (rest) { const r = document.createElement("span"); r.className = "u"; r.textContent = rest; L.vis.append(r); }
  });
  return done;
}
function beatOn(b, now) { if (!b.on) { b.on = true; b.t0 = now; b.el.classList.add("on"); } }
function beatOff(b) { if (b.on) { b.on = false; b.el.classList.remove("on"); b.lines.forEach(L => { L.vis.textContent = ""; L.last = ""; }); } }

/* ---------- WebGL2 ---------- */
let gl = null;
try { gl = cv && cv.getContext("webgl2", { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: "high-performance" }); } catch (e) { gl = null; }
if (!gl) document.documentElement.classList.add("nogl");

const HASH = `
uniform float uSeed;
vec4 h4(float n){ vec4 p=fract(vec4(n*.1031+uSeed,n*.1030+.37,n*.0973+.71,n*.1099+.13)); p+=dot(p,p.wzxy+33.33); return fract((p.xxyz+p.yzzw)*p.zywx); }
`;
const FAN = `
uniform vec2 uOrigin; uniform vec3 uStem; uniform float uLen,uSpread,uDroop,uWave,uWaveAdd,uCurl,uReveal,uLate,uLayers,uLens,uTime,uHW,uOuterBias;
uniform vec4 uWall;
float fanTheta(float s,float L,vec4 A,vec4 B,float tgt){
  float s0=L*(.10+.22*A.y); float x=s/s0;
  float bend=mix(1.-exp(-x),1.-exp(-x*x),uLate*B.x);
  float th=tgt*bend*(1.+.22*(s/L)*B.y);
  float amp=(.06+.14*A.z)*uWave+uWaveAdd;
  th+=amp*smoothstep(0.,.35,s/L)*sin(s*(1.6+2.*A.w)+B.z*6.2832-uTime*(.55+.9*B.w)*1.4);
  th+=B.w*(1.-B.z)*tgt*.55*uCurl*2.*(s/L);
  th-=uDroop*(s/L)*(s/L);
  return max(th,-1.62);
}
void fanSetup(float id,out vec4 A,out vec4 B,out vec4 C,out float tgt,out float az){
  A=h4(id); B=h4(id+31.7); C=h4(id+77.3);
  float q=C.x*2.-1.; float a=sign(q)*pow(abs(q),.6);
  if(C.y<uLayers) a=floor(a*3.+.5)/3.+(C.z-.5)*.06;
  tgt=a*uSpread*.5; az=(B.y-.5)*1.4;
}
vec3 fanPos(float s,float L,vec4 A,vec4 B,vec4 C,float tgt,float az){
  if(uStem.z>0.){ if(s<=uStem.z) return vec3(mix(uStem.xy,uOrigin,s/uStem.z),0.); s-=uStem.z; }
  vec2 p=uOrigin; float z=0.; float ds=s/14.;
  for(int i=0;i<14;i++){
    float th=fanTheta((float(i)+.5)*ds,L,A,B,tgt);
    vec2 d=vec2(-cos(th),sin(th));
    p+=vec2(d.x*cos(az),d.y)*ds; z+=abs(d.x)*sin(az)*ds*.6;
  }
  if(C.w<uLens) z+=3.2*smoothstep(0.,1.,s/L);
  return vec3(p,z);
}
vec3 fanDir(float s,float L,vec4 A,vec4 B,float tgt,float az){
  if(uStem.z>0.){ if(s<=uStem.z) return vec3(normalize(uOrigin-uStem.xy+1e-6),0.); s-=uStem.z; }
  float th=fanTheta(s,L,A,B,tgt); vec2 d=vec2(-cos(th),sin(th));
  return vec3(d.x*cos(az),d.y,abs(d.x)*sin(az)*.6);
}
`;
const VS_STRAND = `#version 300 es
precision highp float;
uniform mat4 uVP; uniform vec2 uRes; uniform float uDPR,uMir,uN,uFill,uAlpha,uWidth,uFocus,uDof,uHH,uSeg; uniform int uMode;
uniform vec2 uAnchor,uC; uniform float uCen,uBLen,uR,uRoll,uHour,uTwist,uSnap,uTube,uBYaw,uH;
uniform vec2 uPath[16]; uniform vec4 uTubeX; uniform vec2 uTubeO;
uniform vec4 uIris;
${HASH}${FAN}
out vec2 vX; out float vA; out vec3 vCol; out float vCore;
const vec3 HL=vec3(.9447,.7853,.5379), GD=vec3(.8169,.5476,.1530), DP=vec3(.4182,.1897,.0447);
vec2 cr(vec2 a,vec2 b,vec2 c,vec2 d,float t){ float t2=t*t,t3=t2*t; return .5*((2.*b)+(-a+c)*t+(2.*a-5.*b+4.*c-d)*t2+(-a+3.*b-3.*c+d)*t3); }
vec2 pathAt(float u){ float f=clamp(u,0.,1.)*15.; int i=int(min(floor(f),14.)); float t=f-float(i);
  vec2 a=uPath[max(i-1,0)],b=uPath[i],c=uPath[i+1],d=uPath[min(i+2,15)]; return cr(a,b,c,d,t); }
vec3 bundlePos(float u,vec4 A,vec4 B){
  float ph=mix(A.x*6.2832,(floor(A.x*72.)+.5)/72.*6.2832,uSnap);
  float jr=.72+.28*A.y;
  vec2 ax=vec2(-cos(uRoll),-sin(uRoll)); vec2 pe=vec2(-ax.y,ax.x);
  vec3 r1=vec3(pe*cos(ph),sin(ph));
  float rh=uR*jr*pow(u,1.25)+.003;
  rh=mix(rh,uR*jr*(.55+.45*sin(u*3.1416)),uCen);
  vec2 an=mix(uAnchor,uC+vec2(uBLen*.5,0.),uCen);
  vec3 horn=vec3(an+vec2(-u*uBLen,0.),0.)+vec3(0.,cos(ph),sin(ph))*rh;
  horn.y+=sin(u*6.+B.x*6.28-uTime*1.1)*.035*u*(1.-uHour);
  vec2 dh=horn.xy-uC; float cR=cos(uRoll),sR=sin(uRoll); horn.xy=uC+vec2(dh.x*cR-dh.y*sR,dh.x*sR+dh.y*cR);
  vec3 r2=vec3(pe*cos(ph+uTwist),sin(ph+uTwist));
  vec3 e1=vec3(uC-ax*uH,0.)+r1*uR*jr, e2=vec3(uC+ax*uH,0.)+r2*uR*jr;
  vec3 hg=mix(e1,e2,u);
  vec3 p=mix(horn,hg,uHour);
  vec3 cc=vec3(uC,0.);
  vec3 q=p-cc; float cy=cos(uBYaw),sy=sin(uBYaw); q=vec3(q.x*cy+q.z*sy,q.y,-q.x*sy+q.z*cy); p=cc+q;
  if(uTube>0.){
    vec2 a=pathAt(u), b2=pathAt(u+.004); vec2 tg=normalize(b2-a+1e-6); vec2 nn=vec2(-tg.y,tg.x);
    vec3 tp=vec3(a,0.)+vec3(nn*cos(ph),sin(ph))*uR*jr*.55;
    tp.xy=(tp.xy-uTubeO)*uTubeX.x+uTubeO; tp.x+=uTubeX.z;
    float c=cos(uTubeX.w),s=sin(uTubeX.w); tp=vec3(tp.x,tp.y*c-tp.z*s,tp.y*s+tp.z*c); tp.z+=uTubeX.y;
    p=mix(p,tp,uTube);
  }
  return p;
}
vec3 irisPos(float u,float id,vec4 A){
  float ph=(id+A.x*.7)/uN*6.2832; float k=.86+.24*A.y;
  float r=mix(uIris.x,uIris.y*k,u)*uHH;
  vec3 p=vec3(cos(ph)*r,sin(ph)*r,-r*.35);
  float c=cos(uIris.z),s=sin(uIris.z); p=vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);
  p.y+=uIris.w; return p;
}
void main(){
  float id=float(gl_InstanceID); int vid=gl_VertexID;
  float u=float(vid/2)/uSeg; float side=float(vid%2)*2.-1.; float du=1./uSeg;
  if(id>=uN*uFill){ gl_Position=vec4(2.,2.,2.,1.); vX=vec2(0.); vA=0.; vCol=vec3(0.); vCore=0.; return; }
  vec4 A,B,C; float tgt=0.,az=0.;
  vec3 P0,P1,P2; float a=uAlpha; vec3 col; float core=1.;
  if(uMode==0){
    fanSetup(id,A,B,C,tgt,az);
    float L=uLen*(.82+.36*B.z);
    float sh=(uStem.z+L)*uReveal;
    P1=fanPos(u*sh,L,A,B,C,tgt,az); vec3 D3=fanDir(u*sh,L,A,B,tgt,az)*.02; P0=P1-D3; P2=P1+D3;
    a*=smoothstep(1.,.94,u)*step(.0001,uReveal);
    float wx=uWall.x+(C.w-.5)*.035*uHW;
    a*=mix(1.,uWall.y,uWall.w*smoothstep(wx+uWall.z,wx-uWall.z,P1.x));
    float outer=clamp(abs(tgt)/max(uSpread*.5,.001),0.,1.);
    float sOn=u*sh; float along=clamp((sOn-uStem.z)/L,0.,1.);
    col=mix(GD,DP,clamp(along*.85+outer*uOuterBias,0.,1.));
    a*=.6+.7*B.z;
  } else if(uMode==1){
    A=h4(id); B=h4(id+31.7);
    float uu=u*uReveal;
    P0=bundlePos(max(uu-du,0.),A,B); P1=bundlePos(uu,A,B); P2=bundlePos(min(uu+du,1.),A,B);
    a*=smoothstep(1.,.94,u)*step(.0001,uReveal);
    col=mix(GD,DP,clamp(u*.7+(1.-uTube)*uHour*.2,0.,1.));
    float ph=mix(A.x*6.2832,(floor(A.x*72.)+.5)/72.*6.2832,uSnap);
    float rim=pow(cos(ph),2.);
    a*=mix(1.,mix(1.5,.12,rim),uTube)*(.6+.7*B.z);
  } else {
    A=h4(id); B=h4(id+31.7);
    P0=irisPos(max(u-du,0.),id,A); P1=irisPos(u,id,A); P2=irisPos(min(u+du,1.),id,A);
    col=mix(HL*1.25,mix(GD,DP,u),smoothstep(0.,.55,u));
    a*=mix(1.1,.7,u)*(.6+.7*B.z);
  }
  if(id>=uN*uFill) a=0.;
  vec4 c0=uVP*vec4(P0,1.),c1=uVP*vec4(P1,1.),c2=uVP*vec4(P2,1.);
  c0.x*=uMir; c1.x*=uMir; c2.x*=uMir;
  vec2 s0=c0.xy/max(c0.w,.01)*uRes*.5, s2=c2.xy/max(c2.w,.01)*uRes*.5;
  vec2 t=s2-s0; t=length(t)>1e-4?normalize(t):vec2(1.,0.); vec2 n=vec2(-t.y,t.x);
  float w=max(c1.w,.05);
  float base=uWidth*uDPR*(6./w)*(.55+.9*B.y);
  float blur=abs(w-uFocus)*uDof*uDPR;
  float hw=(base+blur)*.5+1.;
  a*=base/(base+blur);
  c1.xy+=n*side*hw/(uRes*.5)*c1.w;
  gl_Position=c1;
  vX=vec2(side*hw/max((base+blur)*.5,.5),u); vA=a; vCol=col; vCore=core;
}`;
const FS_STRAND = `#version 300 es
precision highp float;
in vec2 vX; in float vA; in vec3 vCol; in float vCore; out vec4 o;
const vec3 HL=vec3(.9447,.7853,.5379);
void main(){ float x=vX.x; float body=exp(-x*x*2.4), core=exp(-x*x*14.);
  o=vec4((vCol*body*.6+HL*core*.5*vCore)*vA,1.); }`;
const VS_SPRITE = `#version 300 es
precision highp float;
uniform mat4 uVP; uniform vec2 uRes; uniform float uDPR,uMir,uN,uAlpha,uScroll,uBeadScale,uFill; uniform int uMode;
uniform vec3 uGlowP; uniform float uGlowS;
${HASH}${FAN}
out vec2 vQ; out float vA; out float vSoft;
void main(){
  int vid=gl_VertexID; vec2 q=vec2(float(vid&1),float(vid>>1))*2.-1.;
  float id=float(gl_InstanceID);
  vec4 clip; float px; float a=uAlpha; float soft=1.;
  if(uMode==0){
    vec4 A=h4(id+500.);
    float x=fract(A.x-uTime*.004*(.5+A.z)); float y=A.y+.03*sin(uTime*.3+A.w*6.28)-uScroll*.02*(.5+A.z);
    clip=vec4((x*2.-1.)*uMir,(.5-y)*2.,0.,1.);
    px=(10.+A.z*A.z*150.)*uDPR; a*=.42*(.5+.5*A.w); soft=.6;
  } else if(uMode==1){
    clip=uVP*vec4(uGlowP,1.); clip.x*=uMir; px=uGlowS*uDPR*(6./max(clip.w,.05)); soft=1.;
  } else {
    vec4 A,B,C; float tgt,az; fanSetup(id,A,B,C,tgt,az);
    vec4 D=h4(id+113.);
    float L=uLen*(.82+.36*B.z); float sh=(uStem.z+L)*uReveal;
    float wx=uWall.x+(C.w-.5)*.035*uHW-.008*2.*uHW;
    vec3 P=vec3(0.); float sc=-1.;
    if(id<uN*uFill){
      float st=uStem.z; float fl=max(sh-st,0.);
      vec2 p=uOrigin; float z=0.; float ds=fl/32.;
      if(st>0.&&sh<=st) ds=0.;
      for(int i=0;i<32;i++){
        float s0=float(i)*ds;
        float th=fanTheta(s0+.5*ds,L,A,B,tgt); vec2 d=vec2(-cos(th),sin(th));
        vec2 np=p+vec2(d.x*cos(az),d.y)*ds; float nz=z+abs(d.x)*sin(az)*ds*.6;
        if(np.x<wx&&ds>0.){ float f=(p.x-wx)/max(p.x-np.x,1e-5); P=vec3(mix(p,np,f),mix(z,nz,f)); sc=st+s0+f*ds; break; }
        p=np; z=nz;
      }
      if(sc>=0.&&C.w<uLens) P.z+=3.2*smoothstep(0.,1.,(sc-st)/L);
    }
    if(sc<0.||id>=uN*uFill){ gl_Position=vec4(2.,2.,2.,1.); vQ=q; vA=0.; vSoft=1.; return; }
    if(D.x>=.62){ float s2=max(sc-(.04+D.y*.25)*L,0.); P=fanPos(s2,L,A,B,C,tgt,az); a*=pow(.5+.5*sin(uTime*(1.5+2.*D.z)+D.w*40.),4.); }
    else P.x+=(D.y-.5)*.012*uHW;
    clip=uVP*vec4(P,1.); clip.x*=uMir;
    float w=max(clip.w,.05);
    px=min((3.+D.w*D.w*10.)*(6./w),13.)*uBeadScale*uDPR; a*=.7+1.2*D.z;
    if(D.x<.62&&D.y<.07){ px=min(px*7.,110.*uDPR); a*=.16; soft=.5; }
  }
  clip.xy+=q*px*.5/(uRes*.5)*clip.w;
  gl_Position=clip; vQ=q; vA=a; vSoft=soft;
}`;
const FS_SPRITE = `#version 300 es
precision highp float;
in vec2 vQ; in float vA; in float vSoft; out vec4 o;
const vec3 HL=vec3(.9447,.7853,.5379), GD=vec3(.8169,.5476,.1530);
void main(){ float r2=dot(vQ,vQ); if(r2>1.) discard;
  float g=exp(-r2*mix(2.2,5.5,vSoft)); float c=exp(-r2*22.)*vSoft;
  o=vec4((mix(GD,HL,.55)*g+HL*c)*vA*(1.-r2*r2),1.); }`;
const VS_FULL = `#version 300 es
out vec2 v; void main(){ vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); v=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;
const FS_DOWN = `#version 300 es
precision highp float; uniform sampler2D t; uniform vec2 d; in vec2 v; out vec4 o;
void main(){ o=(texture(t,v+d*vec2(-1,-1))+texture(t,v+d*vec2(1,-1))+texture(t,v+d*vec2(-1,1))+texture(t,v+d*vec2(1,1)))*.25; }`;
const FS_BLUR = `#version 300 es
precision highp float; uniform sampler2D t; uniform vec2 d; in vec2 v; out vec4 o;
void main(){ float w[5]=float[](.2270270270,.1945945946,.1216216216,.0540540541,.0162162162);
  vec4 c=texture(t,v)*w[0]; for(int i=1;i<5;i++){ c+=(texture(t,v+d*float(i))+texture(t,v-d*float(i)))*w[i]; } o=c; }`;
const FS_COMP = `#version 300 es
precision highp float; uniform sampler2D s,b4,b8; in vec2 v; out vec4 o;
void main(){ vec3 c=texture(s,v).rgb+texture(b4,v).rgb*.26+texture(b8,v).rgb*.34;
  vec3 t=1.-exp(-c*.95); vec3 bg=vec3(.003014,.001384,.000246);
  vec3 r=sqrt(bg+(1.-bg)*t);
  float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;
  o=vec4(r+n/255.,1.); }`;

function mk(vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  p.loc = {};
  return p;
}
function L(p, n) { if (!(n in p.loc)) p.loc[n] = gl.getUniformLocation(p, n); return p.loc[n]; }

let P = {}, vao, fb = {}, half = false;
if (gl) {
  try {
    P.strand = mk(VS_STRAND, FS_STRAND); P.sprite = mk(VS_SPRITE, FS_SPRITE);
    P.down = mk(VS_FULL, FS_DOWN); P.blur = mk(VS_FULL, FS_BLUR); P.comp = mk(VS_FULL, FS_COMP);
    vao = gl.createVertexArray();
    half = !!gl.getExtension("EXT_color_buffer_float");
    gl.getExtension("OES_texture_float_linear");
  } catch (e) { console.warn("fibres:", e.message); gl = null; document.documentElement.classList.add("nogl"); }
}
function tex(w, h) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  if (half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  return { t, f, w, h };
}
const LEVELS = [{ dpr: 1.6, seg: 96, count: 1 }, { dpr: 1.2, seg: 72, count: .8 }, { dpr: .95, seg: 56, count: .6 }, { dpr: .75, seg: 44, count: .45 }];
const coarse = matchMedia("(pointer: coarse)").matches;
let qi = coarse ? 1 : 0, Q = LEVELS[qi];
let W = 0, H = 0, DPR = 1, HH = 6 * Math.tan(15 * Math.PI / 180), HW = HH, portrait = false, K = 1;
let lastW = 0, lastH = 0;
function resize() {
  const vw = innerWidth, vh = innerHeight;
  if (vw === lastW && Math.abs(vh - lastH) < 160 && lastH && !resize.force) return;
  resize.force = false;
  lastW = vw; lastH = vh;
  portrait = vw <= 820 || vw / vh < 1;
  K = 0.22 * vh;
  story.style.height = (18 * K + vh) + "px";
  document.documentElement.style.setProperty("--vh", vh + "px");
  if (!gl) return;
  DPR = Math.min(devicePixelRatio || 1, Q.dpr);
  W = Math.max(2, Math.round(vw * DPR)); H = Math.max(2, Math.round(vh * DPR));
  cv.width = W; cv.height = H;
  HW = HH * vw / vh;
  for (const k in fb) { gl.deleteTexture(fb[k].t); gl.deleteFramebuffer(fb[k].f); }
  fb.s = tex(W, H);
  const w4 = Math.max(1, W >> 2), h4 = Math.max(1, H >> 2), w8 = Math.max(1, W >> 3), h8 = Math.max(1, H >> 3);
  fb.a4 = tex(w4, h4); fb.b4 = tex(w4, h4); fb.a8 = tex(w8, h8); fb.b8 = tex(w8, h8);
}
const wx = sx => (sx - .5) * 2 * HW, wy = sy => (.5 - sy) * 2 * HH;

/* camera */
function persp(f, a, n, fa) { const t = 1 / Math.tan(f / 2); return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, 2 * fa * n / (n - fa), 0]; }
function mul(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
function view(dolly, yaw) {
  const c = Math.cos(-yaw), s = Math.sin(-yaw), z = 6 - dolly;
  const R = [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
  const Tm = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -z, 1];
  return mul(R, Tm);
}

/* ---------- الرسم ---------- */
function common(p, vp, time) {
  gl.uniformMatrix4fv(L(p, "uVP"), false, vp);
  gl.uniform2f(L(p, "uRes"), W, H); gl.uniform1f(L(p, "uDPR"), DPR); gl.uniform1f(L(p, "uMir"), MIR);
  gl.uniform1f(L(p, "uTime"), time); gl.uniform1f(L(p, "uHW"), HW);
}
function fanU(p, F) {
  gl.uniform1f(L(p, "uSeed"), F.seed);
  gl.uniform2f(L(p, "uOrigin"), F.ox, F.oy); gl.uniform3f(L(p, "uStem"), F.stem[0], F.stem[1], F.stem[2]);
  gl.uniform1f(L(p, "uLen"), F.len); gl.uniform1f(L(p, "uSpread"), F.spread); gl.uniform1f(L(p, "uDroop"), F.droop);
  gl.uniform1f(L(p, "uWave"), F.wave); gl.uniform1f(L(p, "uWaveAdd"), F.waveAdd); gl.uniform1f(L(p, "uCurl"), F.curl);
  gl.uniform1f(L(p, "uReveal"), F.reveal); gl.uniform1f(L(p, "uLate"), F.late); gl.uniform1f(L(p, "uLayers"), F.layers);
  gl.uniform1f(L(p, "uLens"), F.lens); gl.uniform4f(L(p, "uWall"), F.wall[0], F.wall[1], F.wall[2], F.wall[3]);
  gl.uniform1f(L(p, "uOuterBias"), F.outer || .5);
  gl.uniform1f(L(p, "uN"), F.n); gl.uniform1f(L(p, "uFill"), F.fill);
}
function drawStrands(mode, n, vp, time, set) {
  const p = P.strand; gl.useProgram(p); common(p, vp, time);
  gl.uniform1i(L(p, "uMode"), mode); gl.uniform1f(L(p, "uHH"), HH); gl.uniform1f(L(p, "uSeg"), Q.seg);
  set(p);
  gl.uniform1f(L(p, "uN"), Math.round(n * Q.count));
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * (Q.seg + 1), Math.round(n * Q.count));
}
function drawSprites(mode, n, vp, time, set) {
  const p = P.sprite; gl.useProgram(p); common(p, vp, time);
  gl.uniform1i(L(p, "uMode"), mode);
  set(p);
  const m = mode === 2 ? Math.round(n * Q.count) : n;
  if (mode === 2) gl.uniform1f(L(p, "uN"), m);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, m);
}
function pass(p, target, set) {
  gl.useProgram(p);
  if (target) { gl.bindFramebuffer(gl.FRAMEBUFFER, target.f); gl.viewport(0, 0, target.w, target.h); }
  else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); }
  set(p); gl.drawArrays(gl.TRIANGLES, 0, 3);
}
function bindT(p, name, unit, t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(L(p, name), unit); }
function blurChain(a, b) {
  for (let k = 0; k < 2; k++) {
    pass(P.blur, b, p => { bindT(p, "t", 0, a.t); gl.uniform2f(L(p, "d"), 1 / a.w, 0); });
    pass(P.blur, a, p => { bindT(p, "t", 0, b.t); gl.uniform2f(L(p, "d"), 0, 1 / b.h); });
  }
}

function render(time, ti, tau) {
  const aspect = W / H;
  const proj = persp(30 * Math.PI / 180, aspect, .05, 60);
  const base = mul(proj, view(0, 0));
  const pr = portrait;
  gl.bindVertexArray(vao);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb.s.f); gl.viewport(0, 0, W, H);
  gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);

  /* bokeh */
  const bk = I.bokeh(ti) * S.bokehOut(tau);
  if (bk > .002) drawSprites(0, 30, base, time, p => { gl.uniform1f(L(p, "uSeed"), 3.1); gl.uniform1f(L(p, "uAlpha"), (bk) / Math.sqrt(Q.count)); gl.uniform1f(L(p, "uScroll"), tau - 3.2); });

  /* hero fan */
  const hA = S.hA(tau);
  if (hA > .002) {
    const dol = S.dolly(tau), vp = mul(proj, view(dol, S.yaw(tau)));
    const oy = (pr ? .36 : .55) + S.drop(tau);
    const settle = I.settle(ti);
    const F = {
      seed: .17, ox: wx(1.0 + S.hShift(tau)), oy: wy(oy), stem: [0, 0, 0],
      len: 2.1 * HW * (pr ? 1.5 : 1), spread: 2.05 * (pr ? .85 : 1) * S.hSpread(tau),
      droop: .25, wave: S.waveMul(tau), waveAdd: S.waveAdd(tau), curl: S.curl(tau), reveal: I.len(ti), late: .5, layers: .55, lens: .035,
      wall: [wx(S.wallX(tau)), .24, .02 * HW, settle], n: 300, fill: I.fill(ti) * S.hDens(tau), outer: .55
    };
    drawStrands(0, 300, vp, time, p => {
      fanU(p, F);
      gl.uniform1f(L(p, "uAlpha"), (.34 * hA) / Math.sqrt(Q.count)); gl.uniform1f(L(p, "uWidth"), 1.25);
      gl.uniform1f(L(p, "uFocus"), 6 - dol * .9); gl.uniform1f(L(p, "uDof"), 1.1);
    });
    const wb = S.wallBeads(tau) * settle * hA;
    if (wb > .002) drawSprites(2, 300, vp, time, p => { fanU(p, F); gl.uniform1f(L(p, "uAlpha"), (wb) / Math.sqrt(Q.count)); gl.uniform1f(L(p, "uBeadScale"), pr ? .75 : 1); });
  }

  /* line, node and brush */
  const lineP = S.line(tau), bA = S.bA(tau);
  if (lineP > .001 && bA > .002) {
    const nx = S.nodeX(tau), ny = S.nodeY(tau);
    const stemLen = Math.hypot(wx(1.04) - wx(nx), wy(.5) - wy(ny));
    const fanLen = 1.3 * HW * (pr ? 1.5 : 1);
    const rev = S.bRev(tau);
    const reveal = (stemLen * lineP + fanLen * rev) / (stemLen + fanLen);
    const w2 = S.w2on(tau);
    const F = {
      seed: .61, ox: wx(nx), oy: wy(ny), stem: [wx(1.04), wy(.5), stemLen],
      len: fanLen, spread: S.bSpread(tau) * (pr ? .85 : 1), droop: S.droop(tau), wave: .8, waveAdd: .02, curl: .15,
      reveal, late: .2, layers: .3, lens: .02, wall: [wx(S.w2x(tau)), S.w2dim(tau), S.w2soft(tau) * 2 * HW, w2], n: 460, fill: 1, outer: .5
    };
    drawStrands(0, 460, base, time, p => {
      fanU(p, F);
      gl.uniform1f(L(p, "uAlpha"), (.3 * bA) / Math.sqrt(Q.count)); gl.uniform1f(L(p, "uWidth"), S.bW(tau) * .6);
      gl.uniform1f(L(p, "uFocus"), 6 + S.bFoc(tau)); gl.uniform1f(L(p, "uDof"), 1.0);
    });
    const nb = S.w2beads(tau) * w2 * bA;
    if (nb > .002) drawSprites(2, 300, base, time, p => { fanU(p, F); gl.uniform1f(L(p, "uAlpha"), (nb) / Math.sqrt(Q.count)); gl.uniform1f(L(p, "uBeadScale"), pr ? .75 : 1); });
    const ng = S.node(tau) * bA;
    if (ng > .002) drawSprites(1, 1, base, time, p => {
      gl.uniform1f(L(p, "uSeed"), 0); gl.uniform1f(L(p, "uAlpha"), (ng * 1.6) / Math.sqrt(Q.count));
      gl.uniform3f(L(p, "uGlowP"), wx(nx), wy(ny), 0); gl.uniform1f(L(p, "uGlowS"), 70);
    });
  }

  /* beam, hourglass, tube */
  const beA = S.beA(tau);
  if (beA > .002) {
    const sc = pr ? .68 : 1, hour = S.hour(tau), tube = S.tube(tau);
    const R = (tube > 0 ? S.R(tau) * (1 - tube) + S.tR(tau) * tube : S.R(tau)) * sc;
    const cy = pr ? .3 : .42;
    drawStrands(1, 250, base, time, p => {
      gl.uniform1f(L(p, "uSeed"), .83); gl.uniform1f(L(p, "uN"), 250); gl.uniform1f(L(p, "uFill"), 1);
      gl.uniform1f(L(p, "uReveal"), S.beRev(tau));
      gl.uniform2f(L(p, "uAnchor"), wx(S.anchorX(tau)), wy(pr ? .36 : .5));
      gl.uniform2f(L(p, "uC"), wx(.5), wy(cy)); gl.uniform1f(L(p, "uCen"), S.cen(tau));
      gl.uniform1f(L(p, "uBLen"), S.bLen(tau) * HW * sc); gl.uniform1f(L(p, "uH"), .9 * HH * sc);
      gl.uniform1f(L(p, "uR"), R); gl.uniform1f(L(p, "uRoll"), S.roll(tau));
      gl.uniform1f(L(p, "uHour"), hour); gl.uniform1f(L(p, "uTwist"), S.twist(tau)); gl.uniform1f(L(p, "uSnap"), S.snap(tau));
      gl.uniform1f(L(p, "uTube"), tube); gl.uniform1f(L(p, "uBYaw"), S.bYaw(tau));
      const pts = []; for (const [x, y] of PATH) pts.push(wx(x), wy(pr ? .12 + y * .55 : y));
      gl.uniform2fv(L(p, "uPath"), pts);
      gl.uniform2f(L(p, "uTubeO"), 0, wy(pr ? .4 : .5));
      gl.uniform4f(L(p, "uTubeX"), S.tScale(tau) * sc, S.tZ(tau), -S.tDx(tau) * HW * .5, S.tTilt(tau));
      gl.uniform1f(L(p, "uAlpha"), (.5 * beA) / Math.sqrt(Q.count)); gl.uniform1f(L(p, "uWidth"), S.beW(tau) * .5 * (1 - .2 * hour));
      gl.uniform1f(L(p, "uFocus"), 6 + S.beFoc(tau)); gl.uniform1f(L(p, "uDof"), .9);
    });
  }

  /* iris */
  const iA = S.iA(tau);
  if (iA > .002) {
    const sc = pr ? .7 : 1;
    drawStrands(2, 720, base, time, p => {
      gl.uniform1f(L(p, "uSeed"), .29); gl.uniform1f(L(p, "uN"), 720); gl.uniform1f(L(p, "uFill"), 1);
      gl.uniform4f(L(p, "uIris"), S.ri(tau) * sc, S.ro(tau) * sc, S.iTilt(tau), wy(pr ? .3 : S.iY(tau)));
      gl.uniform1f(L(p, "uAlpha"), (.3 * iA) / Math.sqrt(Q.count)); gl.uniform1f(L(p, "uWidth"), 1.1);
      gl.uniform1f(L(p, "uFocus"), 6); gl.uniform1f(L(p, "uDof"), .5);
    });
  }

  gl.disable(gl.BLEND);
  pass(P.down, fb.a4, p => { bindT(p, "t", 0, fb.s.t); gl.uniform2f(L(p, "d"), 1 / W, 1 / H); });
  blurChain(fb.a4, fb.b4);
  pass(P.down, fb.a8, p => { bindT(p, "t", 0, fb.a4.t); gl.uniform2f(L(p, "d"), .5 / fb.a4.w, .5 / fb.a4.h); });
  blurChain(fb.a8, fb.b8);
  pass(P.comp, null, p => { bindT(p, "s", 0, fb.s.t); bindT(p, "b4", 1, fb.a4.t); bindT(p, "b8", 2, fb.a8.t); });
}

/* ---------- الحلقة ---------- */
const t0 = performance.now();
let sSm = 0, last = t0, ema = 16, slowN = 0;
const nav = document.querySelector(".fnav");
const vhpx = () => innerHeight;
function frame(now) {
  const dt = Math.min(100, now - last); last = now;
  const ti = RM ? 99 : (now - t0) / 1000;
  const top = story.getBoundingClientRect().top;
  const target = clamp(-top / K, 0, 18);
  sSm = RM ? target : target + (sSm - target) * Math.exp(-dt / 150);
  if (Math.abs(sSm - target) < 1e-4) sSm = target;
  const tau = tauOf(sSm);

  /* intro */
  if (nav) nav.style.opacity = String(ease(prog(ti, .067, .13)));
  const hero = beats.hero;
  if (hero) {
    if (ti >= .13) beatOn(hero, t0 + 130);
    scramble(hero, now);
    const pOut = ease(prog(tau, 3.6, 3.95));
    hero.el.style.transform = `translateY(${-pOut * .75 * vhpx()}px)`;
    hero.el.style.opacity = String(1 - pOut);
    hero.el.style.visibility = pOut >= 1 ? "hidden" : "";
    if (hero.wipe) { const w = 1 - Math.pow(1 - prog(ti, .83, 1.13), 3); hero.wipe.style.clipPath = MIR < 0 ? `inset(0 0 0 ${(1 - w) * 100}%)` : `inset(0 ${(1 - w) * 100}% 0 0)`; }
    hero.fades.forEach(f => f.style.opacity = String(ease(prog(ti, .97, 1.3))));
    if (hero.late) hero.late.style.opacity = String(ease(prog(ti, 1.17, 1.3)));
  }
  const seg = (b, tin, o0, o1, center) => {
    if (!b) return;
    if (tau >= tin && tau < o1) beatOn(b, now); else beatOff(b);
    if (!b.on) { b.el.style.opacity = "0"; return; }
    scramble(b, now);
    const fin = ease(prog((now - b.t0) / 1000, .08, .43));
    b.fades.forEach(f => f.style.opacity = String(RM ? 1 : fin));
    const pOut = ease(prog(tau, o0, o1));
    b.el.style.opacity = String(1 - pOut);
    b.el.style.transform = `${center && !portrait ? "translateX(-50%) " : ""}translateY(${-pOut * .35 * vhpx()}px)`;
  };
  seg(beats.b, 4.8, 7.0, 7.9, false);
  seg(beats.c, 14.0, 15.75, 16.45, true);
  const end = beats.end;
  if (end) {
    const p = S.end(tau);
    if (p > 0.001) beatOn(end, now); else beatOff(end);
    if (end.on) scramble(end, now);
    end.fades.forEach(f => f.style.opacity = String(ease(prog(p, .35, .8))));
    end.el.style.opacity = String(ease(prog(p, 0, .35)));
    end.el.style.transform = `${portrait ? "" : "translateX(-50%) "}translateY(${(1 - p) * .62 * vhpx()}px) rotateX(${48 * (1 - p)}deg)`;
    end.el.style.visibility = p <= 0.001 ? "hidden" : "visible";
  }

  const visible = top < innerHeight && story.getBoundingClientRect().bottom > 0;
  if (gl && visible && !document.hidden) {
    render(RM ? 0 : (now - t0) / 1000, ti, tau);
    /* adaptive quality: if frames run slow for about a second, step down once (never back up, so it does not flicker) */
    if (dt > 0 && dt < 100) { ema = ema * .93 + dt * .07; slowN = ema > 21 ? slowN + 1 : 0; }
    if (slowN > 45 && qi < LEVELS.length - 1) { qi++; Q = LEVELS[qi]; slowN = 0; ema = 16; resize.force = true; resize(); }
  }
  requestAnimationFrame(frame);
}
addEventListener("resize", resize);
resize();
requestAnimationFrame(frame);
})();
