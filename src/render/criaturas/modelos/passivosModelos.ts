// @ts-nocheck
/* Modelos hexagonais procedurais portados fielmente dos HTMLs originais (SRGBColorSpace + cache por espécie). */
import * as THREE from "three";
import {
  aplicarSombrasCriatura,
  criarTex32,
  key,
  type FabricaCriaturaHex,
  type ModoAnimacaoCriatura,
} from "../helpersHex";

const T = THREE;

export const criar_pombo: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
// penas: ruído suave com fiapos mais escuros e pontos mais claros
const fur=(r,g,b)=>M((x,y)=>{let v=n(8)+(((x*3+y*5)%9==0)?-14:0);if(rnd()<.05)v+=16;return[r+v,g+v*.8,b+v*.6]});
const grey=fur(150,160,178),light=fur(214,218,228),dark=fur(92,102,122);
const beakMat=M((x,y)=>{const v=n(8);return[236+v,170+v,60]});
const legMat=M((x,y)=>{const v=n(8);return[214+v,98+v,98+v]});
const eyeMat=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0x140e0c});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})(),shine=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0xffffff});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})();
const grass=M((x,y)=>{const v=n(14);if(rnd()<.06)return[206,170,60];return[96+v,142+v*1.1,62+v*.5]},8);

// ---------- helpers de geometria (tudo hexagonal) ----------
const scene=new T.Group();const B={};
function J(name,parent,x,y,z){
  const g=new T.Group();g.name=name;g.position.set(x||0,y||0,z||0);parent.add(g);B[name]=g;
  return g;
}
// cilindro hexagonal deitado ao longo de z (a ponta fina fica na frente)
function seg(p,rt,rb,len,m,z,sx,sy,y){const g=new T.CylinderGeometry(rt,rb,len,6);g.rotateY(Math.PI/6);g.rotateX(Math.PI/2);
  const q=new T.Mesh(g,m);q.position.set(0,y||0,z||0);q.scale.set(sx||1,sy||1,1);p.add(q);return q}
const V=(x,y,z)=>new T.Vector3(x,y,z);
// cilindro hexagonal ligando o ponto a ao ponto b
function bar(p,a,b,ra,rb,m){const d=b.clone().sub(a),q=new T.Mesh(new T.CylinderGeometry(rb,ra,d.length(),6),m);
  q.position.copy(a).addScaledVector(d,.5);q.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());p.add(q);return q}

// ---------- esqueleto ----------
const BY=.2; // altura do corpo com os pés no chão
const root=J('root',scene);
const bird=J('bird',root,0,BY,0);bird.scale.setScalar(1.7);
const body=J('body',bird,0,0,0);
// corpo redondo: cada anel hexagonal é [z, raio, altura do centro]
{const rings=[[-.12,.025,0],[-.07,.065,0],[.01,.085,.005],[.08,.075,.015],[.12,.05,.03]],k=rings.length-1;
const g=new T.CylinderGeometry(1,1,1,6,k);g.rotateY(Math.PI/6);g.rotateX(Math.PI/2);const P=g.attributes.position;
for(let i=0;i<P.count;i++){const [z,r,cy]=rings[Math.round((P.getZ(i)+.5)*k)];P.setXYZ(i,P.getX(i)*r,P.getY(i)*r+cy,z)}
body.add(new T.Mesh(g,grey))}
bar(body,V(0,-.04,-.08),V(0,-.01,.1),.07,.06,light).scale.x=1.05;

// cabeça redonda, bico curto, olhos
const head=J('head',body,0,.065,.1);
seg(head,.05,.062,.09,grey,0,1,1);
bar(head,V(0,-.005,.04),V(0,-.012,.1),.024,0,beakMat);
for(const s of[-1,1]){
  const e=J('eye'+(s<0?'R':'L'),head,s*.05,.014,.02);
  const g=new T.CylinderGeometry(.018,.018,.01,6);g.rotateZ(Math.PI/2);e.add(new T.Mesh(g,eyeMat));
  const g2=new T.CylinderGeometry(.007,.007,.012,6);g2.rotateZ(Math.PI/2);const h=new T.Mesh(g2,shine);h.position.set(s*.002,.008,.007);e.add(h);
}
// asas: giram em Y para abrir e em Z para bater
for(const s of[-1,1]){
  const w=J('wing'+(s<0?'R':'L'),body,s*.07,.035,.035);w.rotation.order='ZYX';
  bar(w,V(0,.004,0),V(0,.004,-.09),.045,.03,grey).scale.set(1.3,1,.3);
  for(let i=0;i<4;i++)bar(w,V(-s*i*.016,0,0),V(-s*(i*.018+.004),0,-(.2-i*.026)),.022,.006,dark).scale.set(1.5,1,.3);
}
// cauda em leque
const tail=J('tail',body,0,0,-.1);
for(let i=-1;i<=1;i++)bar(tail,V(0,0,0),V(i*.035,0,-.17),.025,.014,dark).scale.set(1.3,1,.35);
// pernas com três dedos
for(const s of[-1,1]){
  const side=s<0?'R':'L';
  const hip=J('leg'+side,bird,s*.032,-.065,0);bar(hip,V(0,.03,0),V(0,-.045,0),.016,.01,legMat);
  const foot=J('foot'+side,hip,0,-.045,0);
  for(const a of[-1,0,1])bar(foot,V(0,0,0),V(a*.018,-.004,.045),.007,.004,legMat);
}
const shadow=new T.Object3D();

let mode="idle";
// spread: 0 dobrada, 1 aberta. ang: -0.9 encostada no corpo; em voo, sobe e desce
function wings(spread,ang){for(const s of[-1,1])B['wing'+(s<0?'R':'L')].rotation.set(0,-s*spread*1.45,s*ang)}
let last=0,fp=0,fl=0; // fl: 0 pousado, 1 voando parado no ar
function tick(t){
  const dt=Math.min(t-last,.1);last=t;
  for(const k in B)if(k!='root')B[k].rotation.set(0,0,0);
  fl+=((mode=='fly'?1:0)-fl)*Math.min(1,dt*5);
  fp+=dt*22*fl;
  const q=t%3.1,blink=q<.14?Math.sin(q/.14*Math.PI):0,idle=1-fl;
  // parado: respira, olha em volta e arruma as penas
  const s=Math.floor(t*1.1)%6;
  head.rotation.set(-.05*idle,[0,.7,.7,-.5,-.5,0][s]*idle,[0,.1,.1,-.12,-.12,0][s]*idle);
  const f=Math.max(0,Math.sin(t*1.3));
  const r=(t%7)<.6?Math.sin(t*50)*.12:0;
  // voando: asas abertas batendo, patas recolhidas, cauda em leque
  wings(fl,-.9*idle+fl*(Math.sin(fp)*.75+.1)+r*idle);
  body.rotation.x=-.32+.2*fl+Math.sin(t*2.4)*.012*idle;
  tail.scale.x=1+.6*fl;tail.rotation.x=.3+Math.pow(f,6)*.2*idle-.35*fl;
  B.legL.rotation.x=B.legR.rotation.x=1.3*fl;
  bird.position.set(0,BY+fl*.4+Math.cos(fp)*.015*fl,0);
  for(const e of['L','R'])B['eye'+e].scale.set(1,1-.92*blink,1);
  const k=1/(1+fl*.4*.7);shadow.scale.set(k,1,k);
}
  aplicarSombrasCriatura(root, usarSombras);
  return {
    root,
    atualizar(t: number, modo: ModoAnimacaoCriatura) {
      mode = modo;
      tick(t);
    },
  };
};

export const criar_galinha: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const tone=(r,g,b)=>M((x,y)=>{const v=n(8)+((x+(y%8<4?0:4))%8==0||y%8==0?-16:0);return[r+v,g+v,b+v*.8]});
const feather=tone(238,234,224),shade=tone(214,206,192);
const red=M((x,y)=>{const v=n(10);return[206+v,44+v*.5,38]});
const yellow=M((x,y)=>{const v=n(10)+(y%6==0?-18:0);return[232+v,166+v,40]});
const black=M((x,y)=>[18+n(4),14+n(4),12]);
const stone=M((x,y)=>{const v=n(16);if(rnd()<.06)return[216+v,190+v,104];return[142+v,108+v,72+v*.6]},8);

// ---------- helpers de geometria (tudo hexagonal) ----------
const scene=new T.Group();const B={};
function hex(p,rt,rb,h,m,y,sx,sz){
  const g=new T.CylinderGeometry(rt,rb,h,6);g.rotateY(Math.PI/6);
  const s=new T.Mesh(g,m);s.position.y=y||0;s.scale.set(sx||1,1,sz||1);p.add(s);return s;
}
function J(name,parent,x,y,z){
  const g=new T.Group();g.name=name;g.position.set(x||0,y||0,z||0);parent.add(g);B[name]=g;
  return g;
}
const hang=(j,rt,rb,len,m)=>hex(j,rt,rb,len,m,-len/2);

// ---------- esqueleto ----------
function seg(p,rt,rb,len,m,z,sx,sy,y){const g=new T.CylinderGeometry(rt,rb,len,6);g.rotateY(Math.PI/6);g.rotateX(Math.PI/2);
  const q=new T.Mesh(g,m);q.position.set(0,y||0,z||0);q.scale.set(sx||1,sy||1,1);p.add(q);return q}
const V=(x,y,z)=>new T.Vector3(x,y,z);
// cilindro hexagonal ligando o ponto a ao ponto b
function bar(p,a,b,ra,rb,m){const d=b.clone().sub(a),q=new T.Mesh(new T.CylinderGeometry(rb,ra,d.length(),6),m);
  q.position.copy(a).addScaledVector(d,.5);q.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());p.add(q);return q}
const root=J('root',scene);
const body=J('body',root,0,.34,0);
{const rings=[[-.2,.06,.07],[-.11,.14,.02],[.02,.16,0],[.12,.13,.01],[.18,.07,.04]],k=rings.length-1;
const g=new T.CylinderGeometry(1,1,1,6,k);g.rotateY(Math.PI/6);g.rotateX(Math.PI/2);const P=g.attributes.position;
for(let i=0;i<P.count;i++){const [z,r,cy]=rings[Math.round((P.getZ(i)+.5)*k)];P.setXYZ(i,P.getX(i)*r,P.getY(i)*r+cy,z)}
body.add(new T.Mesh(g,feather))}
const neck=J('neck',body,0,.05,.12);bar(neck,V(0,-.03,-.01),V(0,.15,.06),.08,.05,feather);
const head=J('head',neck,0,.15,.06);
bar(head,V(0,-.02,0),V(0,.1,.01),.062,.055,feather);
bar(head,V(0,.045,.045),V(0,.035,.13),.028,0,yellow);
for(const [z,h] of[[.04,.05],[0,.065],[-.04,.045]])bar(head,V(0,.09,z),V(0,.1+h,z-.012),.025,.01,red);
for(const s of[-1,1]){
  bar(head,V(s*.035,.062,.028),V(s*.06,.063,.032),.016,.013,black);
  bar(head,V(s*.016,.02,.052),V(s*.018,-.04,.058),.01,.018,red);
  const w=J('wing'+(s<0?'R':'L'),body,s*.135,.05,.06);
  bar(w,V(0,0,0),V(s*.03,-.045,-.12),.045,.07,shade).scale.x=.5;
  bar(w,V(s*.03,-.045,-.12),V(s*.02,-.02,-.25),.07,0,shade).scale.x=.45;
}
const tail=J('tail',body,0,.08,-.17);
for(const [x,y,z] of[[0,.19,-.1],[-.05,.15,-.13],[.05,.15,-.13],[0,.09,-.16]])bar(tail,V(0,0,0),V(x,y,z),.05,0,shade);
for(const s of[-1,1]){
  const side=s<0?'R':'L';
  const th=J('thigh'+side,body,s*.07,-.1,0);bar(th,V(0,.02,0),V(0,-.09,0),.055,.02,feather);
  const sh=J('shin'+side,th,0,-.09,0);bar(sh,V(0,0,0),V(0,-.13,0),.016,.014,yellow);
  const ft=J('foot'+side,sh,0,-.13,0);
  for(const x of[-.05,0,.05])bar(ft,V(0,0,0),V(x,-.01,.08),.013,.004,yellow);
  bar(ft,V(0,0,0),V(0,-.01,-.04),.012,.004,yellow);
}
const shadow=new T.Object3D();

let mode="idle";
function tick(t){
  for(const k in B)if(k!='root')B[k].rotation.set(0,0,0);
  body.position.set(0,.34,0);neck.position.set(0,.05,.12);
  // a cabeça vira em pequenos pulos, como de galinha
  head.rotation.y=[0,.6,.6,-.1,-.6,0][Math.floor(t*1.6)%6];
  tail.rotation.x=Math.sin(t*3)*.05;
  if(mode=='walk'){
    const a=t*7;
    body.position.y=.34+Math.abs(Math.cos(a))*.012;body.rotation.z=Math.sin(a)*.05;head.rotation.y=0;
    neck.position.z=.12+Math.sin(a*2)*.025;
    for(const [s,ph] of[['L',0],['R',Math.PI]]){const w=a+ph,h=Math.sin(w)*.5,up=Math.max(0,-Math.cos(w));
      B['thigh'+s].rotation.x=h-up*.3;B['shin'+s].rotation.x=up*.6;B['foot'+s].rotation.x=-h-up*.3}
  }else if(mode=='atk'){
    const p=(t%2)/2;
    const d=key(p,[[0,0],[.18,1],[.26,.65],[.34,1],[.5,0],[1,0]]);
    body.rotation.x=d*.8;body.position.y=.34-d*.03;neck.rotation.x=d*1.5;head.rotation.set(d*.1,0,0);tail.rotation.x=d*.15;
    for(const s of['L','R']){B['thigh'+s].rotation.x=-d*.8;B['foot'+s].rotation.x=0}
    const flap=key(p,[[0,0],[.55,0],[.62,1],[.69,0],[.76,1],[.83,0],[1,0]]);
    B.wingR.rotation.z=-flap*1.2;B.wingL.rotation.z=flap*1.2;
  }
}
  aplicarSombrasCriatura(root, usarSombras);
  return {
    root,
    atualizar(t: number, modo: ModoAnimacaoCriatura) {
      mode = modo;
      tick(t);
    },
  };
};

export const criar_coelho: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
// pelo: ruído suave com fiapos mais escuros e pontos mais claros
const fur=(r,g,b)=>M((x,y)=>{let v=n(8)+(((x*3+y*5)%9==0)?-14:0);if(rnd()<.05)v+=16;return[r+v,g+v*.8,b+v*.6]});
const coat=fur(178,150,122),cream=fur(242,232,216),white=fur(252,250,246);
const pinkM=M((x,y)=>{const v=n(8);return[240+v,160+v,170+v]});
const eyeMat=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0x1a110d});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})(),shine=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0xffffff});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})();
const grass=M((x,y)=>{const v=n(14);if(rnd()<.04)return[250,236,120];if(rnd()<.03)return[250,250,246];return[96+v,146+v*1.1,64+v*.5]},8);

// ---------- helpers de geometria (tudo hexagonal) ----------
const scene=new T.Group();const B={};
function hex(p,rt,rb,h,m,y,sx,sz){
  const g=new T.CylinderGeometry(rt,rb,h,6);g.rotateY(Math.PI/6);
  const s=new T.Mesh(g,m);s.position.y=y||0;s.scale.set(sx||1,1,sz||1);p.add(s);return s;
}
function J(name,parent,x,y,z){
  const g=new T.Group();g.name=name;g.position.set(x||0,y||0,z||0);parent.add(g);B[name]=g;
  return g;
}
// cilindro hexagonal deitado ao longo de z (a ponta fina fica na frente)
function seg(p,rt,rb,len,m,z,sx,sy,y){const g=new T.CylinderGeometry(rt,rb,len,6);g.rotateY(Math.PI/6);g.rotateX(Math.PI/2);
  const q=new T.Mesh(g,m);q.position.set(0,y||0,z||0);q.scale.set(sx||1,sy||1,1);p.add(q);return q}
const V=(x,y,z)=>new T.Vector3(x,y,z);
// cilindro hexagonal ligando o ponto a ao ponto b
function bar(p,a,b,ra,rb,m){const d=b.clone().sub(a),q=new T.Mesh(new T.CylinderGeometry(rb,ra,d.length(),6),m);
  q.position.copy(a).addScaledVector(d,.5);q.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());p.add(q);return q}

// ---------- esqueleto ----------
const BY=.18; // altura do corpo com as patas no chão
const root=J('root',scene);
const body=J('body',root,0,BY,0);
// tronco redondinho: cada anel hexagonal é [z, raio, altura do centro]
{const rings=[[-.16,.085,.01],[-.08,.13,.02],[.02,.125,.01],[.1,.1,.02],[.15,.065,.03]],k=rings.length-1;
const g=new T.CylinderGeometry(1,1,1,6,k);g.rotateY(Math.PI/6);g.rotateX(Math.PI/2);const P=g.attributes.position;
for(let i=0;i<P.count;i++){const [z,r,cy]=rings[Math.round((P.getZ(i)+.5)*k)];P.setXYZ(i,P.getX(i)*r,P.getY(i)*r*1.05+cy,z)}
body.add(new T.Mesh(g,coat))}
bar(body,V(0,-.085,-.12),V(0,-.07,.12),.06,.055,cream).scale.x=1.25;

// cabeça redonda, focinho claro, olhos grandes
const head=J('head',body,0,.07,.14);
seg(head,.06,.075,.1,coat,0,1.05,1);
seg(head,.02,.032,.07,cream,.08,1,.75,-.025);
const nose=J('nose',head,0,-.01,.118);hex(nose,.014,.016,.014,pinkM,0,1.2,1);
for(const s of[-1,1]){
  const side=s<0?'R':'L';
  hex(head,.034,.04,.05,cream,0).position.set(s*.045,-.035,.05);
  const e=J('eye'+side,head,s*.045,.02,.045);
  const g=new T.CylinderGeometry(.019,.019,.01,6);g.rotateX(Math.PI/2);e.add(new T.Mesh(g,eyeMat));
  const g2=new T.CylinderGeometry(.007,.007,.012,6);g2.rotateX(Math.PI/2);const h=new T.Mesh(g2,shine);h.position.set(s*.004,.008,.003);e.add(h);
  // orelhas compridas com miolo rosa
  const ear=J('ear'+side,head,s*.036,.055,-.02);
  bar(ear,V(0,0,0),V(s*.02,.2,-.03),.034,.014,coat);
  bar(ear,V(0,.01,.014),V(s*.02,.185,-.012),.02,.007,pinkM);
}
// rabo de algodão
const tail=J('tail',body,0,.05,-.21);hex(tail,.09,.1,.15,white,0,1,1.05);hex(tail,.06,.07,.12,white,.07,1,1);

// patas: traseiras fortes e dobradas, dianteiras finas
const legs=[];
for(const [N,s,z,front,ph] of[['FL',1,.1,1,0],['FR',-1,.1,1,Math.PI],['BL',1,-.1,0,Math.PI],['BR',-1,-.1,0,0]]){
  const L=front?.055:.08;
  const hip=J('hip'+N,body,s*(front?.05:.085),front?-.04:-.04,z);
  bar(hip,V(0,.03,0),V(0,-L,0),front?.048:.1,front?.034:.052,coat);
  const knee=J('knee'+N,hip,0,-L,0);bar(knee,V(0,0,0),V(0,-L,0),front?.028:.036,front?.022:.028,coat);
  const foot=J('foot'+N,knee,0,-L,0);
  if(front)seg(foot,.022,.028,.06,cream,.015,1,.6,-.012);else seg(foot,.03,.036,.13,coat,.04,1,.55,-.014);
  legs.push({N,front,ph,L,base:front?0:.05,hip,knee,foot});
}
const shadow=new T.Object3D();

let mode="idle";
// pata com pé no chão: drop é quanto a perna dobra, swing balança o quadril, lift dobra o joelho
function pose(l,drop,swing,lift){
  const a=Math.acos(Math.min(1,Math.max(0,1-drop/(2*l.L)))),g=l.front?-1:1;
  const h=-g*a+swing,k=g*(2*a+lift);
  l.hip.rotation.x=h;l.knee.rotation.x=k;l.foot.rotation.x=-(h+k);
}
function earPose(f,fl,fr){B.earL.rotation.set(-.05+f,0,-.1-fl);B.earR.rotation.set(-.05+f,0,.1+fr)}
let last=0,st=0; // st: em pé nas patas de trás
function tick(t){
  const dt=Math.min(t-last,.1);last=t;
  for(const k in B)if(k!='root')B[k].rotation.set(0,0,0);
  st+=((mode=='atk'?1:0)-st)*Math.min(1,dt*4);
  const q=t%3.3,blink=q<.14?Math.sin(q/.14*Math.PI):0;
  const fl=Math.pow(Math.max(0,Math.sin(t*1.7)),8)*.35,fr=Math.pow(Math.max(0,Math.sin(t*1.3+2)),8)*.35;
  nose.scale.setScalar(1+Math.sin(t*(7+st*12))*.12);
  let dY=0,pitch=.08,hD=0,fD=0,hSw=0,fSw=0,earF=0,tailUp=0,jump=0,wob=0;
  head.rotation.set(Math.sin(t*.8)*.04,Math.sin(t*.5)*.4*(1-st),Math.sin(t*.7)*.08*(1-st));
  if(mode=='walk'){
    // pulinhos: agacha, estica as traseiras, voa com as orelhas para trás e amortece na aterrissagem
    const p=(t%1.1)/1.1;
    const crouch=key(p,[[0,0],[.18,1],[.28,0],[.75,0],[.82,.7],[.95,0],[1,0]]);
    jump=key(p,[[0,0],[.28,0],[.52,1],[.76,0],[1,0]]);
    dY=-crouch*.05+jump*.14;
    pitch=key(p,[[0,.1],[.18,.2],[.3,-.35],[.5,-.05],[.7,.3],[.8,.15],[1,.1]]);
    hD=crouch*.05-jump*.07;fD=crouch*.05+jump*.05;hSw=jump*.9;fSw=-jump*.7;
    earF=-jump*.6;tailUp=jump*.3;
    head.rotation.x=-pitch*.5;
  }
  dY+=st*.1;pitch=pitch*(1-st)-1.15*st;hD-=.03*st;
  body.position.y=BY+dY+Math.sin(t*2.4)*.003;
  body.rotation.x=pitch;
  for(const l of legs){
    if(l.front)pose(l,Math.max(0,fD),fSw,0);else pose(l,Math.max(0,l.base+hD),hSw,0);
    if(l.front){l.hip.rotation.x+=.9*st;l.knee.rotation.x-=1.4*st}else l.hip.rotation.x-=pitch*st;
  }
  head.rotation.x+=.9*st+Math.sin(t*9)*.05*st;
  earPose(earF-.5*st,fl,fr);
  tail.rotation.x=.3+tailUp;tail.rotation.y=Math.sin(t*(2+st*6))*.15;
  for(const s of['L','R'])B['eye'+s].scale.set(1,1-.92*blink,1);
  const k=1/(1+jump*.4);shadow.scale.set(k,1,1.3*k);
}
  aplicarSombrasCriatura(root, usarSombras);
  return {
    root,
    atualizar(t: number, modo: ModoAnimacaoCriatura) {
      mode = modo;
      tick(t);
    },
  };
};

export const criar_vaca: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const spot=(x,y)=>Math.sin(x*.393+Math.sin(y*.393)*2.2)*Math.sin(y*.393+x*.196)>.22;
const hide=M((x,y)=>{const v=n(8);return spot(x,y)?[36+v,32+v,32+v]:[232+v,228+v,218+v]},2);
const white=M((x,y)=>{const v=n(8);return[232+v,228+v,218+v]});
const black=M((x,y)=>{const v=n(8);return[36+v,32+v,32+v]});
const pink=M((x,y)=>{const v=n(9);return[226+v,148+v*.8,150+v*.8]});
const horn=M((x,y)=>{const v=n(9)+(y%6==0?-18:0);return[218+v,198+v,152+v]});
const stone=M((x,y)=>{const v=n(16);if(rnd()<.05)return[196+v,190+v,90];return[86+v,142+v,58+v*.5]},8);

// ---------- helpers de geometria (tudo hexagonal) ----------
const scene=new T.Group();const B={};
function hex(p,rt,rb,h,m,y,sx,sz){
  const g=new T.CylinderGeometry(rt,rb,h,6);g.rotateY(Math.PI/6);
  const s=new T.Mesh(g,m);s.position.y=y||0;s.scale.set(sx||1,1,sz||1);p.add(s);return s;
}
function J(name,parent,x,y,z){
  const g=new T.Group();g.name=name;g.position.set(x||0,y||0,z||0);parent.add(g);B[name]=g;
  return g;
}
const hang=(j,rt,rb,len,m)=>hex(j,rt,rb,len,m,-len/2);

// ---------- esqueleto ----------
function seg(p,rt,rb,len,m,z,sx,sy,y){const g=new T.CylinderGeometry(rt,rb,len,6);g.rotateY(Math.PI/6);g.rotateX(Math.PI/2);
  const q=new T.Mesh(g,m);q.position.set(0,y||0,z||0);q.scale.set(sx||1,sy||1,1);p.add(q);return q}
const V=(x,y,z)=>new T.Vector3(x,y,z);
// cilindro hexagonal ligando o ponto a ao ponto b
function bar(p,a,b,ra,rb,m){const d=b.clone().sub(a),q=new T.Mesh(new T.CylinderGeometry(rb,ra,d.length(),6),m);
  q.position.copy(a).addScaledVector(d,.5);q.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());p.add(q);return q}
const root=J('root',scene);
const body=J('body',root,0,.74,0);
// tronco contínuo: cada anel hexagonal é [z, raio, altura do centro]
function loft(rings,m){const k=rings.length-1,g=new T.CylinderGeometry(1,1,1,6,k);g.rotateY(Math.PI/6);g.rotateX(Math.PI/2);
  const P=g.attributes.position;
  for(let i=0;i<P.count;i++){const [z,r,cy]=rings[Math.round((P.getZ(i)+.5)*k)];P.setXYZ(i,P.getX(i)*r*1.22,P.getY(i)*r*1.16+cy,z)}
  body.add(new T.Mesh(g,m))}
loft([[-.57,.17,.04],[-.4,.275,.03],[-.22,.27,0],[-.04,.27,-.035],[.14,.28,-.005],[.32,.295,.045],[.47,.25,.035],[.6,.17,.02]],hide);
// ancas, cernelha, linha da coluna e barbela
for(const s of[-1,1])bar(body,V(s*.13,.22,-.38),V(s*.18,.34,-.4),.09,.035,hide);
bar(body,V(0,.3,.27),V(0,.4,.3),.12,.045,black);
[[-.52,.21],[-.4,.303],[-.22,.268],[-.04,.234],[.14,.272],[.31,.34]].forEach(([z,y],i,l)=>{if(i)bar(body,V(0,l[i-1][1],l[i-1][0]),V(0,y,z),.03,.03,white)});
bar(body,V(0,-.14,.5),V(0,-.3,.42),.09,.035,white);
hex(body,.15,.1,.11,pink,-.34).position.z=-.2;
for(const x of[-.06,.06])for(const z of[-.25,-.15])bar(body,V(x,-.38,z),V(x,-.46,z),.022,.016,pink);
bar(body,V(0,.04,.48),V(0,.14,.68),.215,.135,hide);
const head=J('head',body,0,.16,.66);head.scale.setScalar(1.12);
seg(head,.135,.155,.19,white,.05,1.08,1);
seg(head,.098,.135,.21,white,.245,1,1);
bar(head,V(0,.12,.06),V(0,.074,.36),.048,.044,white);
seg(head,.098,.098,.13,white,.41);
for(const s of[-1,1]){
  bar(head,V(s*.047,.015,.462),V(s*.05,.015,.48),.028,.026,black);
  bar(head,V(s*.11,.05,.13),V(s*.143,.051,.138),.044,.04,black);
  bar(head,V(s*.14,.064,.15),V(s*.147,.064,.151),.011,.01,white);
  const a=V(s*.08,.11,.02),b=V(s*.17,.155,.02),c=V(s*.19,.24,.04);bar(head,a,b,.032,.025,horn);bar(head,b,c,.025,0,horn);
  const ear=J('ear'+(s<0?'R':'L'),head,s*.14,.065,-.03);
  const m=V(s*.11,-.015,0),e=V(s*.2,-.05,0);
  bar(ear,V(0,0,0),m,.028,.062,black);bar(ear,m,e,.062,0,black);
  bar(ear,V(s*.04,-.008,.03),V(s*.13,-.025,.045),.028,.006,pink);
}
for(const x of[-.035,0,.035])bar(head,V(x,.125,.04),V(x*1.6,.19,.07),.025,0,white);
const jaw=J('jaw',head,0,-.085,.2);seg(jaw,.08,.075,.21,white,.13,.98,.55);
const tail1=J('tail1',body,0,.19,-.53);bar(tail1,V(0,0,0),V(0,-.22,-.08),.032,.024,hide);
const tail2=J('tail2',tail1,0,-.22,-.08);bar(tail2,V(0,0,0),V(0,-.26,-.01),.024,.018,white);bar(tail2,V(0,-.24,-.01),V(0,-.32,-.012),.02,.055,black);bar(tail2,V(0,-.32,-.012),V(0,-.42,-.015),.055,0,black);
const legs=[];
for(const [N,x,z,front,ph] of[['FL',1,.34,1,0],['FR',-1,.34,1,Math.PI],['BL',1,-.38,0,Math.PI*1.5],['BR',-1,-.38,0,Math.PI*.5]]){
  const hip=J('hip'+N,body,x*.22,-.14,z);bar(hip,V(0,.08,0),V(0,-.27,0),front?.12:.145,.066,hide);
  const knee=J('knee'+N,hip,0,-.27,0);bar(knee,V(0,0,0),V(0,-.26,0),.058,.045,white);
  const foot=J('foot'+N,knee,0,-.26,0);bar(foot,V(0,0,0),V(0,-.07,.012),.052,.066,black);
  legs.push({N,front,ph,hip,knee,foot});
}
const shadow=new T.Object3D();

let mode="idle";
function leg(l,swing,lift){const h=(l.front?.2:-.25)+swing,k=(l.front?-.4:.5)+lift;l.hip.rotation.x=h;l.knee.rotation.x=k;l.foot.rotation.x=-h-k}
let graze=0,last=0;
function tick(t){
  const dt=Math.min(t-last,.1);last=t;
  // transição suave para baixar a cabeça
  graze+=((mode=='atk'?1:0)-graze)*Math.min(1,dt*4);
  body.position.set(0,.728+Math.sin(t*1.8)*.004,0);body.rotation.set(graze*.07,0,0);
  head.rotation.set(.45+graze*.8,Math.sin(t*.6)*.25*(1-graze)+Math.sin(t*1.4)*.12*graze,0);
  head.position.set(0,.16-graze*.28,.66-graze*.02);
  jaw.rotation.x=Math.max(0,Math.sin(t*(3+graze*4)))*.14;
  tail1.rotation.set(0,0,Math.sin(t*1.7)*.25);tail2.rotation.z=Math.sin(t*1.7-.8)*.35;
  B.earL.rotation.z=Math.max(0,Math.sin(t*2.7))*-.3;B.earR.rotation.z=Math.max(0,Math.sin(t*2.1+2))*.3;
  for(const l of legs)leg(l,l.front?-graze*.07:-graze*.07,0);
  if(mode=='walk'){
    const a=t*4;
    body.position.y=.725+Math.abs(Math.cos(a))*.012;body.rotation.z=Math.sin(a)*.025;head.rotation.set(.45+Math.sin(a*2)*.07,0,0);
    for(const l of legs){const w=a+l.ph;leg(l,Math.sin(w)*.3,Math.max(0,-Math.cos(w))*.6)}
  }
}
// pescoço que acompanha a cabeça
const neckMesh=body.children.find(c=>c.isMesh&&Math.abs(c.position.z-.58)<.01);
function neck(){const a=V(0,.04,.48),d=V(0,head.position.y-.02,head.position.z+.02).sub(a);neckMesh.position.copy(a).addScaledVector(d,.5);neckMesh.scale.y=d.length()/.2236;neckMesh.quaternion.setFromUnitVectors(V(0,1,0),d.normalize())}
  aplicarSombrasCriatura(root, usarSombras);
  return {
    root,
    atualizar(t: number, modo: ModoAnimacaoCriatura) {
      mode = modo;
      tick(t);
    },
  };
};

export const criar_cavalo: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const tone=(r,g,b)=>M((x,y)=>{let v=n(8)+((x*5+(y>>2))%11==0?-8:0);return[r+v,g+v*.7,b+v*.5]});
const coat=tone(144,82,42),darkC=tone(88,52,32),mane=tone(38,28,24),white=tone(230,224,212);
const black=M((x,y)=>[16+n(4),13+n(4),12+n(4)]);
const stone=M((x,y)=>{const v=n(16);if(rnd()<.05)return[196+v,180+v,100];return[128+v,126+v,66+v*.5]},8);

// ---------- helpers de geometria (tudo hexagonal) ----------
const scene=new T.Group();const B={};
function hex(p,rt,rb,h,m,y,sx,sz){
  const g=new T.CylinderGeometry(rt,rb,h,6);g.rotateY(Math.PI/6);
  const s=new T.Mesh(g,m);s.position.y=y||0;s.scale.set(sx||1,1,sz||1);p.add(s);return s;
}
function J(name,parent,x,y,z){
  const g=new T.Group();g.name=name;g.position.set(x||0,y||0,z||0);parent.add(g);B[name]=g;
  return g;
}
const hang=(j,rt,rb,len,m)=>hex(j,rt,rb,len,m,-len/2);

// ---------- esqueleto ----------
function seg(p,rt,rb,len,m,z,sx,sy,y){const g=new T.CylinderGeometry(rt,rb,len,6);g.rotateY(Math.PI/6);g.rotateX(Math.PI/2);
  const q=new T.Mesh(g,m);q.position.set(0,y||0,z||0);q.scale.set(sx||1,sy||1,1);p.add(q);return q}
const V=(x,y,z)=>new T.Vector3(x,y,z);
// cilindro hexagonal ligando o ponto a ao ponto b
function bar(p,a,b,ra,rb,m){const d=b.clone().sub(a),q=new T.Mesh(new T.CylinderGeometry(rb,ra,d.length(),6),m);
  q.position.copy(a).addScaledVector(d,.5);q.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());p.add(q);return q}
const root=J('root',scene);
const body=J('body',root,0,.895,0);
// tronco contínuo: [z, raio, altura do centro]
{const rings=[[-.57,.15,.05],[-.43,.25,.03],[-.2,.225,0],[.08,.22,-.01],[.31,.245,.03],[.48,.16,.02]],k=rings.length-1;
const g=new T.CylinderGeometry(1,1,1,6,k);g.rotateY(Math.PI/6);g.rotateX(Math.PI/2);const P=g.attributes.position;
for(let i=0;i<P.count;i++){const [z,r,cy]=rings[Math.round((P.getZ(i)+.5)*k)];P.setXYZ(i,P.getX(i)*r*1.05,P.getY(i)*r*1.08+cy,z)}
body.add(new T.Mesh(g,coat))}
const neck=J('neck',body,0,.06,.37);
bar(neck,V(0,-.03,-.02),V(0,.43,.29),.17,.088,coat);
for(let k=0;k<8;k++){const f=k/7,y=.1+f*.38,z=-.06+f*.32;bar(neck,V(0,y,z),V(.05*(1-f*.4),y-.04,z-.14),.055,0,mane)}
const head=J('head',neck,0,.43,.29);
seg(head,.09,.11,.16,coat,.04);
seg(head,.066,.09,.24,coat,.23,1,1,-.005);
seg(head,.066,.066,.09,darkC,.39,1,1,-.005);
bar(head,V(0,.085,.08),V(0,.055,.33),.028,.018,white);
for(const s of[-1,1]){
  bar(head,V(s*.072,.03,.09),V(s*.1,.031,.095),.028,.024,black);
  bar(head,V(s*.033,.01,.425),V(s*.034,.01,.442),.017,.016,black);
  const ear=J('ear'+(s<0?'R':'L'),head,s*.055,.085,-.01);bar(ear,V(0,0,0),V(s*.025,.14,-.01),.036,0,darkC);
}
bar(head,V(0,.1,0),V(0,.06,.14),.035,0,mane);
const jaw=J('jaw',head,0,-.06,.14);seg(jaw,.042,.055,.24,darkC,.12,1,.55);
const tail1=J('tail1',body,0,.15,-.55);bar(tail1,V(0,0,0),V(0,-.17,-.15),.04,.085,mane);
const tail2=J('tail2',tail1,0,-.17,-.15);bar(tail2,V(0,0,0),V(0,-.34,-.06),.085,.07,mane);bar(tail2,V(0,-.34,-.06),V(0,-.54,-.07),.07,0,mane);
const legs=[];
for(const [N,x,z,front,ph] of[['FL',1,.32,1,0],['FR',-1,.32,1,Math.PI],['BL',1,-.39,0,Math.PI*1.5],['BR',-1,-.39,0,Math.PI*.5]]){
  const hip=J('hip'+N,body,x*.15,-.12,z);bar(hip,V(0,.11,0),V(0,-.36,0),front?.09:.12,.045,coat);
  const knee=J('knee'+N,hip,0,-.36,0);hex(knee,.052,.052,.07,coat);bar(knee,V(0,0,0),V(0,-.34,0),.043,.033,darkC);
  const foot=J('foot'+N,knee,0,-.34,0);hex(foot,.042,.042,.04,mane);bar(foot,V(0,-.015,0),V(0,-.09,.015),.042,.065,black);
  legs.push({N,front,ph,hip,knee,foot});
}
const shadow=new T.Object3D();

let mode="idle";
function leg(l,swing,lift){const h=(l.front?.2:-.25)+swing,k=(l.front?-.4:.5)+lift;l.hip.rotation.x=h;l.knee.rotation.x=k;l.foot.rotation.x=-h-k}
function tick(t){
  body.position.set(0,.895+Math.sin(t*1.8)*.004,0);body.rotation.set(0,0,0);
  neck.rotation.set(Math.sin(t*1.1)*.05,Math.sin(t*.6)*.15,0);head.rotation.set(.75,Math.sin(t*.9)*.1,0);
  jaw.rotation.x=Math.max(0,Math.sin(t*2))*.06;
  tail1.rotation.set(0,0,Math.sin(t*1.5)*.2);tail2.rotation.z=Math.sin(t*1.5-.8)*.25;
  B.earL.rotation.z=Math.max(0,Math.sin(t*2.7))*-.2;B.earR.rotation.z=Math.max(0,Math.sin(t*2.1+2))*.2;
  for(const l of legs)leg(l,0,0);
  if(mode=='walk'){
    const a=t*4.5;
    body.position.y=.893+Math.abs(Math.cos(a))*.015;neck.rotation.set(.1+Math.sin(a*2)*.08,0,0);
    for(const l of legs){const w=a+l.ph;leg(l,Math.sin(w)*.32,Math.max(0,-Math.cos(w))*(l.front?.9:.6))}
  }else if(mode=='atk'){
    const a=t*9;
    body.position.y=.93+Math.sin(a)*.07;body.rotation.x=Math.cos(a)*.09;
    neck.rotation.set(.35-Math.cos(a)*.15,0,0);head.rotation.set(.45,0,0);
    tail1.rotation.set(.7+Math.sin(a)*.2,0,0);tail2.rotation.set(.3,0,0);
    for(const l of legs){const w=a+(l.front?0:2.4)+(l.N[1]=='L'?0:.5);leg(l,Math.sin(w)*.65,Math.max(0,-Math.cos(w))*(l.front?1.5:1))}
  }
}
  aplicarSombrasCriatura(root, usarSombras);
  return {
    root,
    atualizar(t: number, modo: ModoAnimacaoCriatura) {
      mode = modo;
      tick(t);
    },
  };
};

export const criar_raposa: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
// pelo: ruído suave com fiapos mais escuros e pontos mais claros
const fur=(r,g,b)=>M((x,y)=>{let v=n(8)+(((x*3+y*5)%9==0)?-14:0);if(rnd()<.05)v+=16;return[r+v,g+v*.8,b+v*.6]});
const orange=fur(228,126,46),cream=fur(247,238,220);
const black=M((x,y)=>[30+n(5),22+n(5),20+n(5)]);
const eyeMat=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0x1a110d});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})(),shine=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0xffffff});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})();
const grass=M((x,y)=>{const v=n(14);if(rnd()<.06)return[206+v,112+v,40];return[96+v,142+v*1.1,62+v*.5]},8);

// ---------- helpers de geometria (tudo hexagonal) ----------
const scene=new T.Group();const B={};
function hex(p,rt,rb,h,m,y,sx,sz){
  const g=new T.CylinderGeometry(rt,rb,h,6);g.rotateY(Math.PI/6);
  const s=new T.Mesh(g,m);s.position.y=y||0;s.scale.set(sx||1,1,sz||1);p.add(s);return s;
}
function J(name,parent,x,y,z){
  const g=new T.Group();g.name=name;g.position.set(x||0,y||0,z||0);parent.add(g);B[name]=g;
  return g;
}
// cilindro hexagonal deitado ao longo de z (a ponta fina fica na frente)
function seg(p,rt,rb,len,m,z,sx,sy,y){const g=new T.CylinderGeometry(rt,rb,len,6);g.rotateY(Math.PI/6);g.rotateX(Math.PI/2);
  const q=new T.Mesh(g,m);q.position.set(0,y||0,z||0);q.scale.set(sx||1,sy||1,1);p.add(q);return q}
const V=(x,y,z)=>new T.Vector3(x,y,z);
// cilindro hexagonal ligando o ponto a ao ponto b
function bar(p,a,b,ra,rb,m){const d=b.clone().sub(a),q=new T.Mesh(new T.CylinderGeometry(rb,ra,d.length(),6),m);
  q.position.copy(a).addScaledVector(d,.5);q.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());p.add(q);return q}

// ---------- esqueleto ----------
const root=J('root',scene);
const body=J('body',root,0,.305,0);
// tronco contínuo: cada anel hexagonal é [z, raio, altura do centro]
{const rings=[[-.23,.07,.012],[-.15,.115,.01],[-.02,.125,0],[.09,.12,.005],[.18,.095,.02]],k=rings.length-1;
const g=new T.CylinderGeometry(1,1,1,6,k);g.rotateY(Math.PI/6);g.rotateX(Math.PI/2);const P=g.attributes.position;
for(let i=0;i<P.count;i++){const [z,r,cy]=rings[Math.round((P.getZ(i)+.5)*k)];P.setXYZ(i,P.getX(i)*r,P.getY(i)*r+cy,z)}
body.add(new T.Mesh(g,orange))}
// barriga e peito cremes, pescoço
bar(body,V(0,-.07,-.14),V(0,-.045,.2),.07,.062,cream).scale.x=1.25;
bar(body,V(0,0,.1),V(0,.07,.2),.1,.09,orange);

// cabeça grande, de bebê
const head=J('head',body,0,.075,.2);
seg(head,.098,.12,.13,orange,0,1.12,.95);
seg(head,.032,.062,.11,orange,.115,1,.85,-.04);
seg(head,.022,.03,.035,black,.178,1.15,.85,-.024);
for(const s of[-1,1]){
  const side=s<0?'R':'L';
  // bochechas fofas
  bar(head,V(s*.06,-.04,0),V(s*.17,-.055,-.05),.045,0,cream);
  bar(head,V(s*.055,-.07,.01),V(s*.15,-.1,-.03),.038,0,cream);
  // olhos grandes com brilho
  const e=J('eye'+side,head,s*.072,.028,.07);
  const g=new T.CylinderGeometry(.03,.03,.016,6);g.rotateX(Math.PI/2);e.add(new T.Mesh(g,eyeMat));
  const g2=new T.CylinderGeometry(.012,.012,.02,6);g2.rotateX(Math.PI/2);const h1=new T.Mesh(g2,shine);h1.position.set(s*.008,.012,.003);e.add(h1);
  const g3=new T.CylinderGeometry(.006,.006,.02,6);g3.rotateX(Math.PI/2);const h2=new T.Mesh(g3,shine);h2.position.set(-s*.011,-.011,.003);e.add(h2);
  // pintinha clara acima do olho
  bar(head,V(s*.07,.058,.058),V(s*.072,.06,.072),.011,.011,cream);
  // orelhas grandes: ponta preta, miolo creme
  const ear=J('ear'+side,head,s*.07,.07,-.025);
  bar(ear,V(0,0,0),V(s*.02,.17,-.01),.058,0,orange);
  bar(ear,V(s*.002,.01,.028),V(s*.02,.13,.016),.036,0,cream);
  bar(ear,V(s*.016,.12,-.008),V(s*.02,.17,-.01),.024,0,black);
}
const jaw=J('jaw',head,0,-.075,.05);seg(jaw,.026,.048,.115,cream,.065,1,.45);

// cauda fofa de ponta branca
const tail1=J('tail1',body,0,.025,-.21);bar(tail1,V(0,0,0),V(0,0,-.13),.055,.095,orange);
const tail2=J('tail2',tail1,0,0,-.13);bar(tail2,V(0,0,0),V(0,0,-.12),.095,.1,orange);
const tail3=J('tail3',tail2,0,0,-.12);bar(tail3,V(0,0,0),V(0,0,-.07),.1,.088,orange);bar(tail3,V(0,0,-.065),V(0,0,-.2),.088,.012,cream);

// patas: coxa laranja, canela e pata pretas (meias)
const legs=[];
for(const [N,s,z,front,ph] of[['FL',1,.12,1,0],['FR',-1,.12,1,Math.PI],['BL',1,-.14,0,Math.PI],['BR',-1,-.14,0,0]]){
  const hip=J('hip'+N,body,s*.075,-.06,z);bar(hip,V(0,.035,0),V(0,-.105,0),front?.052:.068,.04,orange);
  const knee=J('knee'+N,hip,0,-.105,0);hex(knee,.04,.04,.035,orange,0);bar(knee,V(0,0,0),V(0,-.105,0),.036,.03,black);
  const foot=J('foot'+N,knee,0,-.105,0);seg(foot,.03,.038,.09,black,.014,1,.6,-.013);
  legs.push({N,front,ph,hip,knee,foot});
}
const shadow=new T.Object3D();

let mode="idle";
const L=.105; // comprimento de coxa e canela
// pata com pé sempre no chão: "drop" é quanto o corpo desce, swing balança o quadril, lift dobra o joelho
function pose(l,drop,swing,lift){
  const a=Math.acos(Math.min(1,Math.max(0,1-drop/(2*L)))),g=l.front?-1:1;
  const h=-g*a+swing,k=g*(2*a+lift);
  l.hip.rotation.x=h;l.knee.rotation.x=k;l.foot.rotation.x=-(h+k);
}
function tailPose(lift,amp,p){
  tail1.rotation.set(lift,Math.sin(p)*amp,0);
  tail2.rotation.set(-.03,Math.sin(p-.7)*amp*1.2,0);
  tail3.rotation.set(-.35,Math.sin(p-1.4)*amp*1.5,0);
}
function earPose(f,fl,fr){B.earL.rotation.set(.12+f,0,-.18-fl);B.earR.rotation.set(.12+f,0,.18+fr)}
let last=0,tp=0;
function tick(t){
  const dt=Math.min(t-last,.1);last=t;
  for(const k in B)if(k!='root')B[k].rotation.set(0,0,0);
  const q=t%3.4,blink=q<.16?Math.sin(q/.16*Math.PI):0;
  const fl=Math.pow(Math.max(0,Math.sin(t*1.7)),8)*.4,fr=Math.pow(Math.max(0,Math.sin(t*1.3+2)),8)*.4;
  let eyeBig=1,jumpH=0;
  tp+=dt*(mode=='walk'?7:1.8);
  if(mode=='walk'){
    const a=t*9;
    body.position.y=.305-.012+Math.abs(Math.cos(a))*.014;body.rotation.z=Math.sin(a)*.03;
    head.rotation.set(Math.sin(a*2)*.05,-Math.sin(a)*.05,-Math.sin(a)*.04);
    for(const l of legs){const w=a+l.ph;pose(l,.012,Math.sin(w)*.5,Math.max(0,-Math.cos(w))*.9)}
    tailPose(.55,.18,tp);earPose(Math.sin(a*2)*.08,0,0);
  }else if(mode=='atk'){
    const P=(t%2.8)/2.8;
    const crouch=key(P,[[0,0],[.22,1],[.42,1],[.5,0],[1,0]]);
    jumpH=key(P,[[0,0],[.44,0],[.58,1],[.72,0],[1,0]]);
    const land=key(P,[[0,0],[.7,0],[.76,1],[.9,0],[1,0]]);
    const pitch=key(P,[[0,0],[.22,.22],[.42,.22],[.5,-.3],[.58,-.12],[.66,.45],[.72,.6],[.78,.3],[.9,0],[1,0]]);
    body.position.y=.305-crouch*.075-land*.04+jumpH*.22;
    body.rotation.set(pitch,Math.sin(tp)*.07*crouch,0);
    head.rotation.set(-pitch*.5,-Math.sin(tp)*.07*crouch,0);
    const drop=crouch*.075+land*.04+jumpH*.1;
    for(const l of legs)pose(l,drop,l.front?-jumpH*.8:jumpH*.6,0);
    jaw.rotation.x=jumpH*.35;
    tp+=dt*crouch*16;
    tailPose(.38-crouch*.28+jumpH*.5,.12+crouch*.5,tp);
    earPose(crouch*.35-jumpH*.5,0,0);eyeBig=1+crouch*.12;
  }else{
    body.position.y=.305-.012+Math.sin(t*2.2)*.003;
    head.rotation.set(Math.sin(t*.9)*.04,Math.sin(t*.5)*.45,Math.sin(t*.7)*.12);
    for(const l of legs)pose(l,.012,0,0);
    tailPose(.38,.12,tp);earPose(0,fl,fr);
  }
  for(const s of['L','R'])B['eye'+s].scale.set(eyeBig,eyeBig*(1-.92*blink),1);
  const sc=1-jumpH*.35;shadow.scale.set(sc,1,1.5*sc);
}
  aplicarSombrasCriatura(root, usarSombras);
  return {
    root,
    atualizar(t: number, modo: ModoAnimacaoCriatura) {
      mode = modo;
      tick(t);
    },
  };
};

export const criar_lagarto: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const tone=(r,g,b)=>M((x,y)=>{let v=n(12)+((x%4==0||y%4==0)?-16:0);if(rnd()<.05)v+=30;return[r+v,g+v,b+v*.6]});
const skin=tone(88,140,54),darkS=tone(52,96,40),belly=tone(194,188,112);
const black=M((x,y)=>[14+n(4),14+n(4),8]);
const pink=M((x,y)=>{const v=n(9);return[222+v,84+v*.6,112+v*.6]});
const eye=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0xffc21a});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})();
const stone=M((x,y)=>{const v=n(9)+Math.sin((y+Math.sin(x*.4)*3)*.8)*9;return[208+v,174+v,116+v*.8]},8);

// ---------- helpers de geometria (tudo hexagonal) ----------
const scene=new T.Group();const B={};
function hex(p,rt,rb,h,m,y,sx,sz){
  const g=new T.CylinderGeometry(rt,rb,h,6);g.rotateY(Math.PI/6);
  const s=new T.Mesh(g,m);s.position.y=y||0;s.scale.set(sx||1,1,sz||1);p.add(s);return s;
}
function J(name,parent,x,y,z){
  const g=new T.Group();g.name=name;g.position.set(x||0,y||0,z||0);parent.add(g);B[name]=g;
  return g;
}
const hang=(j,rt,rb,len,m)=>hex(j,rt,rb,len,m,-len/2);

// ---------- esqueleto ----------
function seg(p,rt,rb,len,m,z,sx,sy,y){const g=new T.CylinderGeometry(rt,rb,len,6);g.rotateY(Math.PI/6);g.rotateX(Math.PI/2);
  const q=new T.Mesh(g,m);q.position.set(0,y||0,z||0);q.scale.set(sx||1,sy||1,1);p.add(q);return q}
const V=(x,y,z)=>new T.Vector3(x,y,z);
// cilindro hexagonal ligando o ponto a ao ponto b
function bar(p,a,b,ra,rb,m){const d=b.clone().sub(a),q=new T.Mesh(new T.CylinderGeometry(rb,ra,d.length(),6),m);
  q.position.copy(a).addScaledVector(d,.5);q.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());p.add(q);return q}
const root=J('root',scene);
const body=J('body',root,0,.14,0);
bar(body,V(0,0,-.22),V(0,.005,0),.07,.11,skin);
bar(body,V(0,.005,0),V(0,.01,.2),.11,.08,skin);
bar(body,V(0,-.04,-.18),V(0,-.035,.18),.05,.05,belly).scale.x=1.6;
for(let k=0;k<9;k++){const z=.2-k*.052,y=.1-Math.abs(k-4)*.006;bar(body,V(0,y-.02,z),V(0,y+.045,z-.025),.022,0,darkS)}
const head=J('head',body,0,.02,.22);
bar(head,V(0,0,-.03),V(0,.01,.09),.075,.085,skin);
bar(head,V(0,.01,.09),V(0,0,.22),.085,.03,skin).scale.z=.75;
for(const s of[-1,1]){
  hex(head,.038,.042,.035,darkS,.072).position.set(s*.055,.072,.07);
  bar(head,V(s*.072,.075,.075),V(s*.095,.078,.085),.022,.02,eye);
  bar(head,V(s*.093,.078,.084),V(s*.099,.079,.087),.009,.008,black);
}
const jaw=J('jaw',head,0,-.035,.02);bar(jaw,V(0,0,0),V(0,-.005,.17),.058,.024,belly).scale.z=.45;
const tongue=J('tongue',head,0,-.025,.14);bar(tongue,V(0,0,0),V(0,0,.1),.012,.01,pink);
for(const s of[-1,1])bar(tongue,V(0,0,.095),V(s*.028,0,.14),.008,0,pink);
// cauda em 6 segmentos
const tail=[];let par=body;
for(let k=0;k<6;k++){const t=J('tail'+(k+1),par,0,k?-.014:0,k?-.11:-.21);
  bar(t,V(0,0,0),V(0,-.014,-.115),.07-k*.0115,k<5?.06-k*.0115:0,k%2?darkS:skin);tail.push(t);par=t}
const legs=[];
for(const [N,s,z,ph] of[['FL',1,.12,0],['FR',-1,.12,Math.PI],['BL',1,-.16,Math.PI],['BR',-1,-.16,0]]){
  const hip=J('hip'+N,body,s*.07,0,z);bar(hip,V(0,0,0),V(s*.13,.025,0),.042,.03,skin);
  const knee=J('knee'+N,hip,s*.13,.025,0);bar(knee,V(0,0,0),V(s*.035,-.15,.02),.032,.022,darkS);
  const foot=J('foot'+N,knee,s*.035,-.15,.02);
  for(const a of[-.5,.25,1])bar(foot,V(0,0,0),V(s*Math.sin(a+.3)*.07,-.008,Math.cos(a+.3)*.07),.012,.004,darkS);
  legs.push({N,s,z,ph,hip,knee,foot});
}
const shadow=new T.Object3D();

let mode="idle";
function tick(t){
  for(const k in B)if(k!='root')B[k].rotation.set(0,0,0);
  body.position.set(0,.14+Math.sin(t*2.5)*.004,0);
  head.rotation.set(-.12,Math.sin(t*.8)*.35,0);
  // língua recolhida dentro da boca
  let out=(t%3)<.25?Math.sin((t%3)/.25*Math.PI)*.8:0;
  tail.forEach((q,k)=>q.rotation.y=Math.sin(t*1.4-k*.6)*.14);
  if(mode=='walk'){
    const a=t*8;
    body.rotation.y=Math.sin(a)*.12;head.rotation.set(-.1,-Math.sin(a)*.14,0);
    tail.forEach((q,k)=>q.rotation.y=Math.sin(a-k*.8)*.25);
    for(const l of legs){const w=a+l.ph;l.hip.rotation.y=-l.s*Math.sin(w)*.5;l.hip.rotation.z=l.s*Math.max(0,Math.cos(w))*.35}
  }else if(mode=='atk'){
    const p=(t%1.4)/1.4;
    out=key(p,[[0,0],[.3,0],[.42,2.6],[.52,2.6],[.64,0],[1,0]]);
    jaw.rotation.x=key(p,[[0,0],[.25,.45],[.6,.45],[.75,0],[1,0]]);
    head.rotation.set(-.2,0,0);body.position.z=key(p,[[0,0],[.3,-.03],[.45,.05],[1,0]]);
  }
  tongue.scale.set(1,1,Math.max(.05,out));tongue.visible=out>.05;
}
  aplicarSombrasCriatura(root, usarSombras);
  return {
    root,
    atualizar(t: number, modo: ModoAnimacaoCriatura) {
      mode = modo;
      tick(t);
    },
  };
};

export const criar_formiga: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const orange=M((x,y)=>{let v=n(12);if(y%8==0||y%8==7)v-=20;if(rnd()<.04)v+=34;return[226+v,112+v*.8,30+v*.4]});
const dark=M((x,y)=>{const v=n(10);return[150+v,64+v*.6,18]});
const legM=M((x,y)=>{const v=n(10),r=(y%10<2)?-26:0;return[186+v+r,86+v*.7+r,24+r*.3]});
const mandM=M((x,y)=>{const v=n(8);return[92+v,38+v*.5,14]});
const eyeSide=M((x,y)=>[20+n(5),18+n(5),18+n(5)]);
const eyeCap=M((x,y)=>{if((x-11)*(x-11)+(y-11)*(y-11)<9)return[210,215,225];return[14+n(5),12+n(5),12+n(5)]},1);
const stone=M((x,y)=>{const v=n(14);if(rnd()<.05)return[160+v,150+v,140+v];return[132+v,98+v*.9,62+v*.6]},8);

// ---------- helpers de geometria (tudo hexagonal) ----------
const scene=new T.Group();const B={};
function hex(p,rt,rb,h,m,y,sx,sz){
  const g=new T.CylinderGeometry(rt,rb,h,6);g.rotateY(Math.PI/6);
  const s=new T.Mesh(g,m);s.position.y=y||0;s.scale.set(sx||1,1,sz||1);p.add(s);return s;
}
function J(name,parent,x,y,z){
  const g=new T.Group();g.name=name;g.position.set(x||0,y||0,z||0);parent.add(g);B[name]=g;
  return g;
}
const hang=(j,rt,rb,len,m)=>hex(j,rt,rb,len,m,-len/2);

// ---------- esqueleto ----------
function seg(p,rt,rb,len,m,z,sx,sy,y){const g=new T.CylinderGeometry(rt,rb,len,6);g.rotateY(Math.PI/6);g.rotateX(Math.PI/2);
  const q=new T.Mesh(g,m);q.position.set(0,y||0,z||0);q.scale.set(sx||1,sy||1,1);p.add(q);return q}
const root=J('root',scene);
const body=J('body',root,0,.3,0);
seg(body,.1,.115,.2,orange,.26,1,1.05);
seg(body,.085,.1,.2,orange,.07,1,1.1,.02);
seg(body,.05,.06,.1,dark,.36);
seg(body,.045,.05,.07,dark,-.07,1,1.5,.03);
// cabeça, olhos, mandíbulas, antenas
const head=J('head',body,0,0,.43);
seg(head,.085,.125,.2,orange,0,1.1,.95);
for(const s of[-1,1]){
  const S=s<0?'L':'R';
  const g=new T.CylinderGeometry(.032,.032,.02,6);g.rotateZ(-s*Math.PI/2);
  const e=new T.Mesh(g,[eyeSide,eyeCap,eyeSide]);e.position.set(s*.108,.025,.02);head.add(e);
  const md=J('mand'+S,head,s*.045,-.045,.09);seg(md,0,.035,.13,mandM,.065);
  const a1=J('ant'+S+'1',head,s*.05,.07,.1);a1.rotation.order='YXZ';hang(a1,.014,.014,.16,legM);
  const a2=J('ant'+S+'2',a1,0,-.16,0);hang(a2,.012,.01,.22,legM);
  const a3=J('ant'+S+'3',a2,0,-.22,0);hang(a3,.01,.006,.12,dark);
}
// gáster
const gaster=J('gaster',body,0,0,-.1);
seg(gaster,.12,.17,.2,orange,-.1);
seg(gaster,.17,.09,.3,orange,-.35);
seg(gaster,.045,0,.07,dark,-.535);
// pernas (3 pares)
const YB=[-.55,.05,.6],LZ=[.3,.17,.04],legs=[];
for(const s of[-1,1])for(let i=0;i<3;i++){
  const N=(s<0?'L':'R')+(i+1);
  const hip=J('hip'+N,body,s*.07,-.04,LZ[i]);hip.rotation.order='YXZ';
  hex(hip,.035,.035,.045,dark,0);hang(hip,.028,.022,.22,legM);
  const knee=J('knee'+N,hip,0,-.22,0);hang(knee,.022,.016,.3,legM);
  const foot=J('foot'+N,knee,0,-.3,0);hang(foot,.016,.01,.09,dark);
  legs.push({s,i,hip,knee,foot,ph:(i%2==0)==(s<0)?0:Math.PI});
}
const shadow=new T.Object3D();

let mode="idle";
function rest(){
  body.position.set(0,.3,0);body.rotation.set(0,0,0);head.rotation.set(0,0,0);gaster.rotation.set(.12,0,0);
  for(const l of legs){l.hip.rotation.set(0,l.s*YB[l.i],l.s*2);l.knee.rotation.set(0,0,-l.s*1.5);l.foot.rotation.set(0,0,-l.s*.4)}
}
function tick(t){
  rest();
  for(const s of[-1,1]){const S=s<0?'L':'R';
    B['ant'+S+'1'].rotation.set(-2,s*.35+Math.sin(t*1.7+s)*.12,0);
    B['ant'+S+'2'].rotation.set(1.2+Math.sin(t*2.6+s*2)*.15,0,0);
    B['ant'+S+'3'].rotation.set(.7+Math.sin(t*3.1+s*2.5)*.2,0,0);
    B['mand'+S].rotation.y=-s*.25+Math.sin(t*1.3)*.04;
  }
  gaster.rotation.x=.12+Math.sin(t*2)*.03;head.rotation.y=Math.sin(t*.8)*.15;
  if(mode=='walk'){
    const a=t*7;
    body.position.y=.3+Math.abs(Math.sin(a))*.012;body.rotation.z=Math.sin(a)*.03;
    gaster.rotation.x=.12+Math.sin(a*2)*.05;head.rotation.y=Math.sin(a)*.08;
    for(const l of legs){const w=a+l.ph;l.hip.rotation.y=l.s*YB[l.i]-l.s*.38*Math.sin(w);l.hip.rotation.z=l.s*(2+.45*Math.max(0,Math.cos(w)))}
  }else if(mode=='atk'){
    const p=(t%1.6)/1.6;
    const my=key(p,[[0,-.25],[.3,.45],[.42,-.6],[.6,-.6],[.85,-.25],[1,-.25]]);
    B.mandL.rotation.y=-my;B.mandR.rotation.y=my;
    body.rotation.x=key(p,[[0,0],[.3,-.2],[.42,.22],[.6,.22],[.9,0],[1,0]]);
    body.position.z=key(p,[[0,0],[.3,-.05],[.42,.14],[.6,.14],[.9,0],[1,0]]);
    head.rotation.x=key(p,[[0,0],[.3,-.25],[.42,.3],[.6,.3],[.9,0],[1,0]]);
    gaster.rotation.x=key(p,[[0,.12],[.3,.4],[.42,.05],[1,.12]]);
    const up=key(p,[[0,0],[.3,.6],[.42,.2],[.8,0],[1,0]]);
    for(const l of legs)if(l.i==0){l.hip.rotation.z=l.s*(2+up);l.hip.rotation.y=l.s*YB[0]-l.s*up*.5}
  }
}
  aplicarSombrasCriatura(root, usarSombras);
  return {
    root,
    atualizar(t: number, modo: ModoAnimacaoCriatura) {
      mode = modo;
      tick(t);
    },
  };
};

export const criar_slime: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const gel=M((x,y)=>{const v=n(9)+(y<5?26:0);if(rnd()<.03)return[190,232,255];return[70+v,166+v,232+v*.6]},6,{transparent:true,opacity:.72,depthWrite:false});
const coreM=M((x,y)=>{const v=n(14);return[30+v,92+v,190+v]});
const black=M((x,y)=>[14+n(4),24+n(5),52+n(6)]);
const white=M((x,y)=>{const v=n(5);return[240+v,250,255]});
const stone=M((x,y)=>{const v=n(14);if(rnd()<.06)return[120+v,90+v,56];return[78+v,138+v*1.2,56+v*.5]},8);

// ---------- helpers de geometria (tudo hexagonal) ----------
const scene=new T.Group();const B={};
function hex(p,rt,rb,h,m,y,sx,sz){
  const g=new T.CylinderGeometry(rt,rb,h,6);g.rotateY(Math.PI/6);
  const s=new T.Mesh(g,m);s.position.y=y||0;s.scale.set(sx||1,1,sz||1);p.add(s);return s;
}
function J(name,parent,x,y,z){
  const g=new T.Group();g.name=name;g.position.set(x||0,y||0,z||0);parent.add(g);B[name]=g;
  return g;
}
const hang=(j,rt,rb,len,m)=>hex(j,rt,rb,len,m,-len/2);

// ---------- esqueleto ----------
const root=J('root',scene);
const body=J('body',root,0,0,0);
const profile=[[.001,.005],[.36,.005],[.46,.09],[.45,.24],[.36,.4],[.22,.51],[.001,.55]].map(p=>new T.Vector2(...p));
const shell=new T.Mesh(new T.LatheGeometry(profile,6,Math.PI/6),gel);body.add(shell);
const core=J('core',body,0,.22,-.05);
hex(core,.09,.14,.09,coreM,.045);hex(core,.14,.09,.09,coreM,-.045);
const bubbles=[[-.2,.16,.08,.035],[.21,.3,-.1,.028],[.08,.4,.04,.02],[-.12,.34,-.14,.025]].map(([x,y,z,r])=>{const b=new T.Group();b.position.set(x,y,z);body.add(b);hex(b,r,r,r*1.6,white);return b});
const tip=J('tip',body,0,.53,0);
hex(tip,.035,.11,.09,gel,.035);const tip2=J('tip2',tip,0,.08,0);hex(tip2,0,.035,.07,gel,.03);
function disc(p,r,h,m,x,y,z){const g=new T.CylinderGeometry(r,r,h,6);g.rotateX(Math.PI/2);const q=new T.Mesh(g,m);q.position.set(x,y,z);p.add(q);return q}
for(const s of[-1,1]){
  const e=J('eye'+(s<0?'R':'L'),body,s*.12,.27,.385);
  disc(e,.062,.04,black,0,0,0).scale.y=1.25;disc(e,.022,.01,white,.018,.028,.023);
}
const mouth=J('mouth',body,0,.14,.4);
disc(mouth,.05,.03,black,0,0,0).scale.set(1.3,.45,1);
const shadow=new T.Object3D();

let mode="idle";
// esticar mantendo o volume
const squash=s=>body.scale.set(1/Math.sqrt(s),s,1/Math.sqrt(s));
function tick(t){
  body.position.set(0,0,0);body.rotation.set(0,0,0);squash(1+Math.sin(t*2.4)*.05);
  tip.rotation.set(Math.sin(t*2)*.12,0,Math.sin(t*2.4)*.18);tip2.rotation.z=Math.sin(t*2.4-.9)*.3;
  core.position.y=.22+Math.sin(t*1.8)*.025;core.rotation.y=t*.6;
  bubbles.forEach((b,i)=>b.position.y=.1+((t*.05+i*.23)%.3));
  const blink=(t%3.2)<.12?.12:1;B.eyeL.scale.y=B.eyeR.scale.y=blink;mouth.scale.set(1,1,1);
  if(mode=='walk'){
    const p=(t%1)/1;
    squash(key(p,[[0,1],[.18,.65],[.32,1.3],[.55,1.05],[.75,1.15],[.85,.7],[1,1]]));
    body.position.y=key(p,[[0,0],[.22,0],[.5,.32],[.8,0],[1,0]]);
    tip.rotation.x=key(p,[[0,0],[.32,-.5],[.8,.4],[1,0]]);
  }else if(mode=='atk'){
    const p=(t%1.6)/1.6;
    squash(key(p,[[0,1],[.35,.6],[.5,1.4],[.66,.7],[.82,1.15],[1,1]]));
    body.position.z=key(p,[[0,0],[.35,-.12],[.52,.32],[.7,.32],[1,0]]);
    body.position.y=key(p,[[0,0],[.38,0],[.5,.22],[.64,0],[1,0]]);
    body.rotation.x=key(p,[[0,0],[.35,-.2],[.52,.35],[.68,.1],[1,0]]);
    const o=key(p,[[0,1],[.35,1],[.5,3],[.7,2.4],[1,1]]);mouth.scale.set(1+(o-1)*.25,o,1);
  }
}
  aplicarSombrasCriatura(root, usarSombras);
  return {
    root,
    atualizar(t: number, modo: ModoAnimacaoCriatura) {
      mode = modo;
      tick(t);
    },
  };
};
