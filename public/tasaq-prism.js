/* Prism glass and light, after the prism background in vercel-labs/vgpu (MIT License, Copyright (c) Vercel, Inc.),
   apps/docs/app/[lang]/(home)/components/prism-background. Re-implemented here for TASAQ. */
import * as THREE from "/vendor/three-0.160.0.module.min.js";

const stage=document.querySelector(".stage"),gl=document.getElementById("gl"),fx=document.getElementById("fx"),copyEl=document.querySelector(".copy");
const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
const L={W:0,H:0,dpr:1,mobile:false,S:300,cx:0,cy:0,R:0,V:[],far:2000};
const light=document.createElement("canvas"),lc=light.getContext("2d");
const fc=fx.getContext("2d");
const filterOK=typeof fc.filter==="string";

/* ---------- الطيف ---------- */
const N=72,LAM=[],VIVID=[],CORE=[],CW=[];
for(let i=0;i<N;i++)LAM.push(410+(695-410)*i/(N-1));
function spec(l){let r=0,g=0,b=0;
  if(l<440){r=-(l-440)/(440-410)*.6;b=1;}else if(l<490){g=(l-440)/50;b=1;}else if(l<510){g=1;b=-(l-510)/20;}
  else if(l<580){r=(l-510)/70;g=1;}else if(l<645){r=1;g=-(l-645)/65;}else{r=1;}
  const f=l<420?.4+.6*(l-410)/10:l>680?.4+.6*(695-l)/15:1;return[r*f,g*f,b*f];}
let sum=[0,0,0];LAM.forEach(l=>{const c=spec(l);VIVID.push(c);sum=sum.map((s,k)=>s+c[k]);});
VIVID.forEach(c=>{const b=c.map((v,k)=>v/sum[k]*N);const m=Math.max(...b,1e-6);CORE.push(b.map(v=>v/m));CW.push(m/N);});
const nOf=l=>1.2+.1/Math.pow(l/1000,2);
const rgba=(c,a)=>`rgba(${Math.round(c[0]*255)},${Math.round(c[1]*255)},${Math.round(c[2]*255)},${Math.max(0,Math.min(1,a)).toFixed(3)})`;

/* ---------- التخطيط ---------- */
function layout(){
  const r=stage.getBoundingClientRect();L.W=r.width;L.H=r.height;L.mobile=L.W<820;
  L.dpr=Math.min(devicePixelRatio||1,2);const ld=(L.mobile?Math.min(L.dpr,1.5):L.dpr)*.5;L.ld=ld;
  if(!L.mobile){L.S=Math.min(L.W*.36,L.H*.62);L.cx=.66*L.W;L.cy=.53*L.H;}
  else{const cb=copyEl.getBoundingClientRect().bottom-r.top;L.S=Math.min(L.W*.72,L.H*.40,400);L.cx=L.W/2;L.cy=Math.max(cb+30+L.S*.62,(cb+30+L.H)/2);}
  L.R=L.S/Math.sqrt(3);
  L.V=[[L.cx,L.cy-L.R],[L.cx+L.S/2,L.cy+L.R/2],[L.cx-L.S/2,L.cy+L.R/2]];
  L.far=1.5*Math.hypot(L.W,L.H);
  for(const c of [light,fx]){}
  light.width=Math.round(L.W*ld);light.height=Math.round(L.H*ld);
  fx.width=Math.round(L.W*ld);fx.height=Math.round(L.H*ld);
  if(G)G.resize();
}
const EDGES=[[0,1],[1,2],[2,0]];
function edgeN(i){const[a,b]=EDGES[i],A=L.V[a],B=L.V[b];let nx=B[1]-A[1],ny=-(B[0]-A[0]);const l=Math.hypot(nx,ny);nx/=l;ny/=l;
  const mx=(A[0]+B[0])/2-L.cx,my=(A[1]+B[1])/2-L.cy;if(nx*mx+ny*my<0){nx=-nx;ny=-ny;}return[nx,ny];}

/* ---------- تتبع الأشعة ---------- */
function hit(o,d){let best=null;for(let i=0;i<3;i++){const[a,b]=EDGES[i],A=L.V[a],B=L.V[b];
  const ex=B[0]-A[0],ey=B[1]-A[1],den=d[0]*ey-d[1]*ex;if(Math.abs(den)<1e-9)continue;
  const t=((A[0]-o[0])*ey-(A[1]-o[1])*ex)/den,u=((A[0]-o[0])*d[1]-(A[1]-o[1])*d[0])/den;
  if(t>1e-3&&u>=0&&u<=1&&(!best||t<best.t))best={t,i,p:[o[0]+d[0]*t,o[1]+d[1]*t]};}return best;}
function trace(o,d,ng,inside,e,depth,key,out,li){
  const h=hit(o,d);
  if(!h){out.push({key,a:o,b:[o[0]+d[0]*L.far,o[1]+d[1]*L.far],e,inside,li,out:true});return;}
  out.push({key,a:o,b:h.p,e,inside,li,face:h.i});
  if(depth>=7)return;
  const no=edgeN(h.i),Nn=inside?[-no[0],-no[1]]:no,n1=inside?ng:1,n2=inside?1:ng,eta=n1/n2;
  const cosi=-(d[0]*Nn[0]+d[1]*Nn[1]),s2=eta*eta*(1-cosi*cosi);
  const refl=[d[0]+2*cosi*Nn[0],d[1]+2*cosi*Nn[1]];
  if(s2>1){trace(h.p,refl,ng,inside,e,depth+1,key+"R"+h.i,out,li);return;}
  const cost=Math.sqrt(1-s2),k=eta*cosi-cost,tr=[eta*d[0]+k*Nn[0],eta*d[1]+k*Nn[1]];
  const rs=((n1*cosi-n2*cost)/(n1*cosi+n2*cost))**2,rp=((n1*cost-n2*cosi)/(n1*cost+n2*cosi))**2,R=(rs+rp)/2;
  if(e*(1-R)>.08)trace(h.p,tr,ng,!inside,e*(1-R),depth+1,key+"T"+h.i,out,li);
  if(e*R>.12)trace(h.p,refl,ng,inside,e*R,depth+1,key+"R"+h.i,out,li);
}

/* ---------- المؤشر ---------- */
const P={x:.6,y:.45,tx:.6,ty:.45,ox:0,oy:0,tox:0,toy:0,last:-1e9,inWin:false};
function setPtr(cx,cy){const r=stage.getBoundingClientRect();let x=(cx-r.left)/r.width,y=(cy-r.top)/r.height;x=1-x; /* المسرح مقلوب */
  P.tx=Math.min(1,Math.max(0,x));P.ty=Math.min(1,Math.max(0,y));P.tox=P.tx*2-1;P.toy=P.ty*2-1;P.last=performance.now();P.inWin=true;}
addEventListener("pointermove",e=>{if(e.isPrimary)setPtr(e.clientX,e.clientY);},{passive:true});
addEventListener("pointerdown",e=>setPtr(e.clientX,e.clientY),{passive:true});
addEventListener("touchmove",e=>{const t=e.touches[0];if(t)setPtr(t.clientX,t.clientY);},{passive:true});
document.addEventListener("mouseleave",()=>{P.tox=0;P.toy=0;P.inWin=false;});
function incidence(y){return y<.5?(-35+(60+35)*(y/.5)):(60+15*((y-.5)/.5));}

/* ---------- الوضع: معاً / التشغيل / البيجر ---------- */
let mixOps=1,mixPager=1;
function modeWeight(l){return l>=545?mixOps:mixPager;}

/* ---------- الغبار ---------- */
const DUST=[...Array(70)].map(()=>({u:Math.random(),s:(Math.random()-.5),r:.5+Math.random()*1.1,ph:Math.random()*6.28,v:.02+Math.random()*.04}));

/* ---------- رسم الضوء ---------- */
let project=p=>p;
function drawLight(t){
  const s=L.ld,c=lc;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,light.width,light.height);c.setTransform(s,0,0,s,0,0);c.globalCompositeOperation="lighter";c.lineCap="round";c.lineJoin="round";
  const A=L.V[0],B=L.V[1],no=edgeN(0),inN=[-no[0],-no[1]],ang=incidence(P.y)*Math.PI/180;
  const dir=[inN[0]*Math.cos(ang)-inN[1]*Math.sin(ang),inN[0]*Math.sin(ang)+inN[1]*Math.cos(ang)];
  const f=.08+.84*P.x,entry=[A[0]+(B[0]-A[0])*f,A[1]+(B[1]-A[1])*f],src=[entry[0]-dir[0]*L.far,entry[1]-dir[1]*L.far];
  const pe=project(entry),ps=project(src),k=L.mobile?.8:1;
  c.strokeStyle="rgba(255,255,255,.3)";c.lineWidth=12*k;c.beginPath();c.moveTo(ps[0],ps[1]);c.lineTo(pe[0],pe[1]);c.stroke();
  c.strokeStyle="rgba(255,255,255,1)";c.lineWidth=4.5*k;c.beginPath();c.moveTo(ps[0],ps[1]);c.lineTo(pe[0],pe[1]);c.stroke();
  for(const m of DUST){const u=(m.u+t*m.v*.05)%1,dist=u*Math.min(L.far*.5,900),sp=(10+dist*.06)*m.s;
    const p=project([entry[0]-dir[0]*dist-dir[1]*sp,entry[1]-dir[1]*dist+dir[0]*sp]);
    const a=(.3+.7*(.5+.5*Math.sin(t*2+m.ph)))*.75;c.fillStyle=`rgba(255,255,255,${a.toFixed(3)})`;c.beginPath();c.arc(p[0],p[1],m.r,0,6.283);c.fill();}
  /* الأطياف */
  const segs=[];for(let i=0;i<N;i++){const w=modeWeight(LAM[i]);if(w<.02)continue;trace(src,dir,nOf(LAM[i]),false,w,0,"",segs,i);}
  const groups=new Map();for(const g of segs){if(!g.key)continue;let a=groups.get(g.key);if(!a){a=[];groups.set(g.key,a);}a.push(g);}
  const glints=[];
  for(const[,arr]of groups){arr.sort((p,q)=>p.li-q.li);
    for(let j=0;j+1<arr.length;j++){const g=arr[j],h=arr[j+1];if(h.li!==g.li+1)continue;
      const a1=project(g.a),b1=project(g.b),a2=project(h.a),b2=project(h.b),e=(g.e+h.e)/2;
      if(g.out){const gr=c.createLinearGradient(a1[0],a1[1],b1[0],b1[1]),col=VIVID[g.li],base=e*.78;
        gr.addColorStop(0,rgba(col,base));gr.addColorStop(.3,rgba(col,base*.75));gr.addColorStop(.7,rgba(col,base*.25));gr.addColorStop(1,rgba(col,0));c.fillStyle=gr;}
      else c.fillStyle=rgba(VIVID[g.li],e*.5);
      c.beginPath();c.moveTo(a1[0],a1[1]);c.lineTo(b1[0],b1[1]);c.lineTo(b2[0],b2[1]);c.lineTo(a2[0],a2[1]);c.closePath();c.fill();}
    for(const g of arr){const a=project(g.a),b=project(g.b);
      if(g.out){const gr=c.createLinearGradient(a[0],a[1],b[0],b[1]),al=CW[g.li]*g.e*2.2;gr.addColorStop(0,rgba(CORE[g.li],al));gr.addColorStop(.5,rgba(CORE[g.li],al*.3));gr.addColorStop(1,rgba(CORE[g.li],0));c.strokeStyle=gr;}
      else c.strokeStyle=rgba(CORE[g.li],CW[g.li]*g.e*2.2);
      c.lineWidth=g.out?3.4:4;c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.stroke();
      if(g.face!=null&&g.li===36)glints.push([g.b,g.face]);}
  }
  glints.push([entry,0]);
  for(const[p,fi]of glints){const[a,b]=EDGES[fi],pp=project(p),A2=project(L.V[a]),B2=project(L.V[b]),gr=c.createRadialGradient(pp[0],pp[1],0,pp[0],pp[1],.2*L.S);
    gr.addColorStop(0,"rgba(255,255,255,.9)");gr.addColorStop(1,"rgba(255,255,255,0)");c.strokeStyle=gr;c.lineWidth=2;c.beginPath();c.moveTo(A2[0],A2[1]);c.lineTo(B2[0],B2[1]);c.stroke();
    c.fillStyle="#fff";c.beginPath();c.arc(pp[0],pp[1],2.6,0,6.283);c.fill();}
  /* التنعيم: ثلاث طبقات مضبّبة بدون طبقة حادة */
  const F=fc;F.setTransform(1,0,0,1,0,0);F.globalCompositeOperation="source-over";F.clearRect(0,0,fx.width,fx.height);F.globalCompositeOperation="lighter";
  if(filterOK){for(const[bl,al]of[[34,.6],[12,.9],[3.2,1]]){F.filter=`blur(${bl*s}px)`;F.globalAlpha=al;F.drawImage(light,0,0);}F.filter="none";F.globalAlpha=1;}
  else{for(const[div,al]of[[16,.6],[6,.9],[2,1]]){const tw=Math.max(1,light.width/div|0),th=Math.max(1,light.height/div|0);
    const tmp=drawLight.tmp||(drawLight.tmp=document.createElement("canvas"));tmp.width=tw;tmp.height=th;tmp.getContext("2d").drawImage(light,0,0,tw,th);F.globalAlpha=al;F.imageSmoothingEnabled=true;F.drawImage(tmp,0,0,fx.width,fx.height);}F.globalAlpha=1;}
  if(!G){F.globalCompositeOperation="source-over";F.setTransform(s,0,0,s,0,0);F.strokeStyle="rgba(255,255,255,.35)";F.lineWidth=1;F.beginPath();L.V.forEach((v,i)=>{const p=project(v);i?F.lineTo(p[0],p[1]):F.moveTo(p[0],p[1]);});F.closePath();F.stroke();}
}

/* ---------- الزجاج ثلاثي الأبعاد ---------- */
let G=null;
function makeGlass(){
  const probe=document.createElement("canvas").getContext("webgl2");if(!probe)return null;
  const R=new THREE.WebGLRenderer({canvas:gl,antialias:true,alpha:false});R.autoClear=false;R.outputColorSpace=THREE.LinearSRGBColorSpace;R.toneMapping=THREE.NoToneMapping;
  const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(48,1,1,10000);
  const tex=new THREE.CanvasTexture(fx);tex.colorSpace=THREE.NoColorSpace;tex.minFilter=THREE.LinearFilter;tex.magFilter=THREE.LinearFilter;tex.generateMipmaps=false;
  let rt=null;
  const quadGeo=new THREE.PlaneGeometry(2,2);
  const GLSL_COMMON=`
    vec3 s2l(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
    vec3 l2s(vec3 c){c=max(c,0.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}`;
  const bgMat=new THREE.ShaderMaterial({uniforms:{uFx:{value:tex}},depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:GLSL_COMMON+`uniform sampler2D uFx;varying vec2 vUv;void main(){vec4 f=texture2D(uFx,vUv);vec3 l=s2l(f.rgb)*f.a;vec3 bg=s2l(vec3(21.,21.,23.)/255.);gl_FragColor=vec4(1.-(1.-bg)*(1.-clamp(l,0.,1.)),1.);}`});
  const copyMat=new THREE.ShaderMaterial({uniforms:{uT:{value:null}},depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:GLSL_COMMON+`uniform sampler2D uT;varying vec2 vUv;void main(){gl_FragColor=vec4(l2s(texture2D(uT,vUv).rgb),1.);}`});
  const quad=new THREE.Mesh(quadGeo,bgMat);quad.frustumCulled=false;const qScene=new THREE.Scene();qScene.add(quad);
  const qCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const glassMat=new THREE.ShaderMaterial({side:THREE.FrontSide,depthTest:true,depthWrite:true,
    uniforms:{uT:{value:null},uVP:{value:new THREE.Matrix4()},uCam:{value:new THREE.Vector3()},uPl:{value:[...Array(5)].map(()=>new THREE.Vector4())},uIor:{value:1.645},uAbs:{value:new THREE.Vector3()},uRefl:{value:2.14}},
    vertexShader:`varying vec3 vP;varying vec3 vN;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:GLSL_COMMON+`
      uniform sampler2D uT;uniform mat4 uVP;uniform vec3 uCam;uniform vec4 uPl[5];uniform float uIor;uniform vec3 uAbs;uniform float uRefl;
      varying vec3 vP;varying vec3 vN;
      float panel(vec3 d,vec3 c,vec2 sz,float fe){c=normalize(c);float k=dot(d,c);if(k<=0.)return 0.;vec3 up=abs(c.y)>.95?vec3(1.,0.,0.):vec3(0.,1.,0.);vec3 r=normalize(cross(up,c));vec3 u=cross(c,r);vec2 q=vec2(dot(d,r),dot(d,u))/k;
        return (1.-smoothstep(sz.x*.5-fe,sz.x*.5+fe,abs(q.x)))*(1.-smoothstep(sz.y*.5-fe,sz.y*.5+fe,abs(q.y)));}
      vec3 env(vec3 d){vec3 c=vec3(.0035)*mix(.55,1.35,smoothstep(-.6,.6,-d.y))*mix(.6,1.,smoothstep(-1.,.2,d.z));
        c+=panel(d,vec3(-.82,.08,.57),vec2(1.35,1.1),.22)*vec3(.82,.84,.88)*.011;
        c+=panel(d,vec3(0.,-.707,.707),vec2(.38,.62),.18)*vec3(1.,.97,.91)*.22;
        c+=panel(d,vec3(.612,.354,.707),vec2(.5,.16),.035)*vec3(.76,.88,1.)*20.;
        c=c/(1.+c);c=pow(c,vec3(1./2.2));return s2l(c)*2.3;}
      float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
      void main(){vec3 V=normalize(vP-uCam),N=normalize(vN);if(dot(V,N)>0.)N=-N;
        float ci=clamp(dot(-V,N),0.,1.),f0=pow((uIor-1.)/(uIor+1.),2.),F=f0+(1.-f0)*pow(1.-ci,5.);
        vec3 Rv=reflect(V,N),re=env(Rv)*uRefl;
        vec3 T=refract(V,N,1./uIor);float tm=1e6;
        for(int i=0;i<5;i++){vec3 n=uPl[i].xyz;float dn=dot(n,T);if(dn>1e-4){float t=(uPl[i].w-dot(n,vP))/dn;if(t>.0&&t<tm)tm=t;}}
        if(tm>1e5)tm=0.;vec3 X=vP+T*tm;vec4 cl=uVP*vec4(X,1.);vec2 uv=clamp(cl.xy/cl.w*.5+.5,0.,1.);
        vec3 tr=texture2D(uT,uv).rgb*exp(-uAbs*tm);
        float hl=smoothstep(.5,.82,lum(env(Rv)))*clamp(uRefl*.4,0.,.7)*(.65+.35*pow(1.-ci,1.5));
        vec3 col=tr*(1.-F)+re*F+vec3(hl);
        col=mix(col,.8+(1.-exp(-(col-.8)*1.5))*.2,step(.8,col));
        gl_FragColor=vec4(l2s(col),1.);}`});
  let mesh=null;
  function buildMesh(){
    if(mesh){scene.remove(mesh);mesh.geometry.dispose();}
    const S=L.S,Rr=S/Math.sqrt(3),depth=S*.3/.57,fr=S*.008/.57;
    const pts=[[0,Rr],[S/2,-Rr/2],[-S/2,-Rr/2]];
    /* مثلث بزوايا مدوّرة (أقواس مماسّة) ثم بثق مع شطف مدوّر */
    const sh=new THREE.Shape(),cr=fr*2.2;
    for(let i=0;i<3;i++){const p=pts[i],a=pts[(i+2)%3],b=pts[(i+1)%3];
      const da=[a[0]-p[0],a[1]-p[1]],db=[b[0]-p[0],b[1]-p[1]],la=Math.hypot(...da),lb=Math.hypot(...db);
      const p1=[p[0]+da[0]/la*cr,p[1]+da[1]/la*cr],p2=[p[0]+db[0]/lb*cr,p[1]+db[1]/lb*cr];
      if(i===0)sh.moveTo(p1[0],p1[1]);else sh.lineTo(p1[0],p1[1]);sh.quadraticCurveTo(p[0],p[1],p2[0],p2[1]);}
    sh.closePath();
    const g=new THREE.ExtrudeGeometry(sh,{depth:depth-2*fr,bevelEnabled:true,bevelThickness:fr,bevelSize:fr,bevelSegments:4,curveSegments:16});
    g.translate(0,0,-(depth-2*fr)/2);g.computeVertexNormals();
    mesh=new THREE.Mesh(g,glassMat);scene.add(mesh);
    /* المستويات المثالية الخمسة: الأوجه الثلاثة + الأمام + الخلف (العمودي للخارج، والإزاحة) */
    const pl=glassMat.uniforms.uPl.value;
    for(let i=0;i<3;i++){const a=pts[i],b=pts[(i+1)%3];let nx=b[1]-a[1],ny=-(b[0]-a[0]);const l=Math.hypot(nx,ny);nx/=l;ny/=l;if(nx*(a[0]+b[0])+ny*(a[1]+b[1])<0){nx=-nx;ny=-ny;}pl[i].set(nx,ny,0,nx*a[0]+ny*a[1]);}
    pl[3].set(0,0,1,depth/2);pl[4].set(0,0,-1,depth/2);
    const k=.57/S;glassMat.uniforms.uAbs.value.set(1*k*.9,1*k*.9,.54*k*.9);
  }
  function resize(){
    R.setPixelRatio(L.dpr);R.setSize(L.W,L.H,false);
    if(rt)rt.dispose();rt=new THREE.WebGLRenderTarget(Math.round(L.W*L.dpr),Math.round(L.H*L.dpr),{type:THREE.HalfFloatType,depthBuffer:false});
    glassMat.uniforms.uT.value=rt.texture;copyMat.uniforms.uT.value=rt.texture;buildMesh();
  }
  const D=()=>(L.H/2)/Math.tan(24*Math.PI/180);
  function placeCam(){
    const d=D(),yaw=P.ox*3.5*Math.PI/180,pit=-P.oy*3.5*Math.PI/180;
    cam.fov=48;cam.aspect=L.W/L.H;cam.near=d*.1;cam.far=d*4;
    cam.position.set(Math.sin(yaw)*Math.cos(pit)*d,Math.sin(pit)*d,Math.cos(yaw)*Math.cos(pit)*d);cam.lookAt(0,0,0);
    cam.setViewOffset(L.W,L.H,L.W/2-L.cx,L.H/2-L.cy,L.W,L.H);cam.updateProjectionMatrix();cam.updateMatrixWorld();
    glassMat.uniforms.uCam.value.copy(cam.position);
    glassMat.uniforms.uVP.value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
  }
  const v3=new THREE.Vector3();
  function proj(p){v3.set(p[0]-L.cx,L.cy-p[1],0).project(cam);return[(v3.x*.5+.5)*L.W,(.5-v3.y*.5)*L.H];}
  function render(){
    tex.needsUpdate=true;
    quad.material=bgMat;R.setRenderTarget(rt);R.clear();R.render(qScene,qCam);
    R.setRenderTarget(null);R.clear();quad.material=copyMat;R.render(qScene,qCam);
    R.clearDepth();R.render(scene,cam);
  }
  fx.style.visibility="hidden";
  return{resize,placeCam,proj,render};
}
try{G=makeGlass();}catch(e){G=null;fx.style.visibility="";}
if(G)project=p=>G.proj(p);

/* ---------- الحلقة ---------- */
let lastT=performance.now(),rz=0;
function frame(now){
  const dt=Math.min(.1,(now-lastT)/1000);lastT=now;const k=x=>1-Math.pow(1-x,dt*60);
  const idle=now-P.last>6000;
  if(!reduce&&(L.mobile||idle)){const a=now/1000*2*Math.PI/18;P.tx=.5+.34*Math.cos(a);P.ty=.5+.34*Math.sin(a);if(L.mobile||!P.inWin){P.tox=0;P.toy=0;}}
  P.x+=(P.tx-P.x)*k(.12);P.y+=(P.ty-P.y)*k(.12);P.ox+=(P.tox-P.ox)*k(.08);P.oy+=(P.toy-P.oy)*k(.08);
  const mode=window.TASAQ_MODE||"both",to=mode==="ops"?[1,.12]:mode==="pager"?[.12,1]:[1,1];
  mixOps+=(to[0]-mixOps)*k(.08);mixPager+=(to[1]-mixPager)*k(.08);
  if(G)G.placeCam();
  drawLight(now/1000);
  if(G)G.render();
  if(!reduce)requestAnimationFrame(frame);
}
function relayout(){clearTimeout(rz);rz=setTimeout(()=>{layout();if(reduce)frame(performance.now());},60);}
addEventListener("resize",relayout);
layout();
(document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve()).then(()=>{layout();if(reduce)frame(performance.now());});
if(!reduce)requestAnimationFrame(frame);else frame(performance.now());
