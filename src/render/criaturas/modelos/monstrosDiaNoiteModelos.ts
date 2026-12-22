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

export const criar_cacto: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const rib=(r,g,b)=>M((x,y)=>{let v=n(9);if(x%8<2)v-=30;if(x%8==4)v+=16;if(x%8==4&&y%8==3)return[232,222,170];return[r+v,g+v,b+v*.6]},3);
const green=rib(72,132,62),deep=rib(54,106,54);
const thorn=M((x,y)=>{const v=n(10);return[236+v,224+v,170+v]});
const black=M((x,y)=>[20+n(5),18+n(5),10]);
const pink=M((x,y)=>{const v=n(14);return[224+v,72+v,128+v]});
const yellow=M((x,y)=>{const v=n(10);return[244+v,206+v,60]});
const eye=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0xffd22a});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})();
const stone=M((x,y)=>{const v=n(9)+Math.sin((y+Math.sin(x*.4)*3)*.8)*9;return[218+v,184+v,118+v*.8]},8);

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
const V=(x,y,z)=>new T.Vector3(x,y,z);
function bar(p,a,b,ra,rb,m){const d=b.clone().sub(a),q=new T.Mesh(new T.CylinderGeometry(rb,ra,d.length(),6),m);
  q.position.copy(a).addScaledVector(d,.5);q.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());p.add(q);return q}
// membro de cacto com coroas de espinhos
function limb(p,a,b,ra,rb,m,rings){bar(p,a,b,ra,rb,m);
  const d=b.clone().sub(a).normalize(),u=V(1,0,0).addScaledVector(d,-d.x).normalize(),w=d.clone().cross(u);
  for(let i=0;i<rings;i++){const f=(i+.5)/rings,r=ra+(rb-ra)*f,c=a.clone().lerp(b,f);
    for(let k=0;k<6;k++){const g=(k+i*.5)*Math.PI/3,o=u.clone().multiplyScalar(Math.cos(g)).addScaledVector(w,Math.sin(g));
      bar(p,c.clone().addScaledVector(o,r*.8),c.clone().addScaledVector(o,r+.06),.008,0,thorn)}}}
const root=J('root',scene);
const hips=J('hips',root,0,.6,0);
limb(hips,V(0,-.08,0),V(0,.1,0),.17,.2,deep,1);
const spine=J('spine',hips,0,.08,0);
limb(spine,V(0,0,0),V(0,.3,.04),.2,.27,green,2);
const chest=J('chest',spine,0,.28,.04);
limb(chest,V(0,-.02,0),V(0,.24,.14),.27,.2,green,2);
// corcunda
limb(chest,V(0,.02,-.06),V(0,.24,-.2),.2,.23,deep,2);
limb(chest,V(0,.24,-.2),V(0,.42,-.16),.23,.06,deep,2);
for(let k=0;k<6;k++){const a=k*Math.PI/3;bar(chest,V(0,.42,-.16),V(Math.cos(a)*.11,.47,-.16+Math.sin(a)*.11),.012,.04,pink)}
hex(chest,.03,.045,.05,yellow,.45).position.z=-.16;
const head=J('head',chest,0,.17,.26);
limb(head,V(0,-.04,-.03),V(0,.2,.04),.15,.11,green,1);
for(const s of[-1,1]){
  bar(head,V(s*.05,.08,.12),V(s*.056,.084,.15),.034,.03,black);
  bar(head,V(s*.056,.084,.146),V(s*.058,.085,.158),.015,.012,eye);
  bar(head,V(s*.012,.11,.15),V(s*.11,.15,.12),.018,.016,deep);
}
const jaw=J('jaw',head,0,.02,.08);
hex(jaw,.09,.07,.055,deep,-.03).position.z=.03;
bar(head,V(-.065,.015,.135),V(.065,.015,.135),.022,.022,black);
for(let k=-2;k<=2;k++){bar(head,V(k*.028,.028,.155),V(k*.028,-.018,.158),.009,0,thorn)}
// braços
for(const s of[-1,1]){
  const side=s<0?'R':'L';
  const sh=J('shoulder'+side,chest,s*.29,.1,.04);limb(sh,V(0,.02,0),V(s*.06,-.28,0),.09,.075,green,2);
  const el=J('elbow'+side,sh,s*.06,-.28,0);limb(el,V(0,0,0),V(0,-.24,0),.075,.11,deep,2);
  const hd=J('hand'+side,el,0,-.24,0);limb(hd,V(0,0,0),V(0,-.16,0),.14,.09,green,1);
  if(s>0)limb(sh,V(.04,-.08,0),V(.16,.14,0),.045,.04,green,1);
}
// pernas
for(const s of[-1,1]){
  const side=s<0?'R':'L';
  const th=J('thigh'+side,hips,s*.13,-.05,0);limb(th,V(0,0,0),V(0,-.25,0),.11,.085,green,1);
  const sn=J('shin'+side,th,0,-.25,0);limb(sn,V(0,0,0),V(0,-.24,0),.085,.095,deep,1);
  const ft=J('foot'+side,sn,0,-.24,0);hex(ft,.11,.14,.07,deep,-.025,1,1.2).position.z=.04;
}
const shadow=new T.Object3D();

let mode="idle";
const rx=(name,v)=>B[name].rotation.x=v;
function tick(t){
  for(const k in B)if(k!='root')B[k].rotation.set(0,0,0);
  hips.position.y=.6;
  spine.rotation.x=.12;chest.rotation.x=.14+Math.sin(t*1.8)*.035;
  head.rotation.set(-.22,Math.sin(t*.6)*.3,0);jaw.rotation.x=.1+Math.max(0,Math.sin(t*2))*.12;
  for(const s of['L','R']){rx('shoulder'+s,-.25);rx('elbow'+s,-.3)}
  if(mode=='walk'){
    const a=t*4,s=Math.sin(a);
    hips.position.y=.59+Math.abs(Math.cos(a))*.03;hips.rotation.z=s*.1;chest.rotation.y=-s*.12;
    rx('thighL',-s*.45);rx('thighR',s*.45);
    rx('shinL',Math.max(0,Math.cos(a))*.7);rx('shinR',Math.max(0,-Math.cos(a))*.7);
    rx('shoulderL',-.25+s*.4);rx('shoulderR',-.25-s*.4);
  }else if(mode=='atk'){
    const p=(t%1.8)/1.8;
    const arm=key(p,[[0,-.25],[.4,-2.7],[.52,-.9],[.74,-.9],[1,-.25]]);
    for(const s of['L','R']){rx('shoulder'+s,arm);rx('elbow'+s,key(p,[[0,-.3],[.4,-.6],[.52,-.1],[.74,-.1],[1,-.3]]))}
    spine.rotation.x=key(p,[[0,.12],[.4,-.25],[.52,.55],[.74,.55],[1,.12]]);
    jaw.rotation.x=key(p,[[0,.1],[.4,.6],[.6,.5],[1,.1]]);
    hips.position.y=key(p,[[0,.6],[.4,.61],[.52,.53],[.74,.53],[1,.6]]);
    const c=Math.acos(Math.min(1,(hips.position.y-.11)/.49));
    for(const s of['L','R']){rx('thigh'+s,-c);rx('shin'+s,2*c);rx('foot'+s,-c)}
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

export const criar_crocodilo: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const tone=(r,g,b)=>M((x,y)=>{let v=n(10)+((x%4==0||y%4==0)?-16:0);if(rnd()<.05)v+=26;return[r+v,g+v,b+v*.6]});
const skin=tone(82,114,58),dark=tone(44,68,42),belly=tone(204,194,124);
const tooth=M((x,y)=>{const v=n(8);return[240+v,234+v,212+v]});
const black=M((x,y)=>[14+n(4),14+n(4),8]);
const eyeMat=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0xe8b81a});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})();
const mud=M((x,y)=>{const v=n(12);if(rnd()<.05)return[110+v,92+v,60];return[158+v,128+v,88+v*.7]},8);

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
const Y=.15,Z0=-.17;
const root=J('root',scene);
const body=J('body',root,0,Y,Z0);
// tronco largo e achatado: cada anel hexagonal é [z, raio, altura do centro]
{const rings=[[-.35,.07,0],[-.2,.13,0],[0,.15,0],[.2,.14,0],[.34,.11,.005]],k=rings.length-1;
const g=new T.CylinderGeometry(1,1,1,6,k);g.rotateY(Math.PI/6);g.rotateX(Math.PI/2);const P=g.attributes.position;
for(let i=0;i<P.count;i++){const [z,r,cy]=rings[Math.round((P.getZ(i)+.5)*k)];P.setXYZ(i,P.getX(i)*r*1.2,P.getY(i)*r*.7+cy,z)}
body.add(new T.Mesh(g,skin))}
bar(body,V(0,-.075,-.3),V(0,-.075,.3),.045,.045,belly).scale.x=2.4;
// escamas em duas fileiras nas costas
for(let k=0;k<12;k++){const z=.3-k*.055,y=.085-Math.max(0,k-6)*.004;for(const x of[-.045,.045])bar(body,V(x,y,z),V(x,y+.04,z-.012),.026,0,dark)}

// cabeça: crânio largo, focinho longo, mandíbula articulada
const head=J('head',body,0,0,.34);
seg(head,.09,.12,.14,skin,0,1.25,.6);
seg(head,.055,.09,.3,skin,.2,1.1,.5);
for(const s of[-1,1]){
  hex(head,.03,.034,.03,skin,.06).position.set(s*.07,.06,.02);
  const eye=new T.Mesh(new T.CylinderGeometry(.026,.026,.012,6),eyeMat);eye.position.set(s*.078,.08,.022);eye.rotation.z=-s*.5;head.add(eye);
  const pu=new T.Mesh(new T.CylinderGeometry(.007,.007,.014,6),black);pu.scale.set(.6,1,3.2);eye.add(pu);
  bar(head,V(s*.018,.025,.33),V(s*.018,.045,.34),.014,.01,dark);
  // dentes de cima e de baixo, alternados
  for(let k=0;k<7;k++){const z=.09+k*.045,r=.09-(z-.05)/.3*.035;
    bar(head,V(s*r*.55,-r*.433+.004,z),V(s*r*.55,-r*.433-.036,z),.011,0,tooth)}
}
const jaw=J('jaw',head,0,-.03,.02);
seg(jaw,.045,.085,.3,belly,.17,1.05,.4,-.01);
for(const s of[-1,1])for(let k=0;k<6;k++){const z=.1+k*.045+.022,r=.085-(z-.02)/.3*.04;
  bar(jaw,V(s*r*.5,.008,z),V(s*r*.5,.042,z),.011,0,tooth)}

// cauda em 6 segmentos que afinam
const tail=[];let par=body;
for(let k=0;k<6;k++){const t=J('tail'+(k+1),par,0,0,k?-.12:-.33),r0=.1-k*.0165,r1=.1-(k+1)*.0165;
  const m=bar(t,V(0,0,0),V(0,0,-.12),r0,r1,skin);m.scale.set(1.15,1,.7);
  for(const x of[-1,1])bar(t,V(x*r0*.4,r0*.6,-.03),V(x*r0*.4,r0*.6+.034,-.055),.02,0,dark);
  tail.push(t);par=t}

// pernas abertas para os lados, com dedos
const legs=[];
for(const [N,s,z,ph] of[['FL',1,.22,0],['FR',-1,.22,Math.PI],['BL',1,-.2,Math.PI],['BR',-1,-.2,0]]){
  const hip=J('hip'+N,body,s*.17,-.04,z);bar(hip,V(0,0,0),V(s*.1,-.05,0),.05,.04,skin);
  const knee=J('knee'+N,hip,s*.1,-.05,0);bar(knee,V(0,0,0),V(s*.025,-.06,.02),.04,.03,dark);
  const foot=J('foot'+N,knee,s*.025,-.06,.02);hex(foot,.04,.04,.025,skin,.01);
  for(const a of[-.5,.25,1])bar(foot,V(0,.012,0),V(s*Math.sin(a+.3)*.075,.004,Math.cos(a+.3)*.075),.014,.006,tooth);
  legs.push({N,s,z,ph,hip,knee,foot});
}
const shadow=new T.Object3D();

let mode="idle";
function tick(t){
  for(const k in B)if(k!='root')B[k].rotation.set(0,0,0);
  body.position.set(0,Y+Math.sin(t*1.6)*.003,Z0);
  head.rotation.set(0,Math.sin(t*.5)*.12,0);
  jaw.rotation.x=Math.pow(Math.max(0,Math.sin(t*.8)),3)*.1;
  tail.forEach((q,k)=>q.rotation.y=Math.sin(t*1.1-k*.6)*.1);
  if(mode=='walk'){
    const a=t*5;
    body.rotation.y=Math.sin(a)*.1;head.rotation.y=-Math.sin(a)*.12;
    tail.forEach((q,k)=>q.rotation.y=Math.sin(a-k*.7)*.22);
    for(const l of legs){const w=a+l.ph;l.hip.rotation.y=-l.s*Math.sin(w)*.5;l.hip.rotation.z=l.s*Math.max(0,Math.cos(w))*.35}
  }else if(mode=='atk'){
    const p=(t%2.2)/2.2;
    jaw.rotation.x=key(p,[[0,0],[.3,.95],[.45,.95],[.5,0],[1,0]]);
    head.rotation.x=key(p,[[0,0],[.3,-.3],[.45,-.3],[.5,.08],[.7,0],[1,0]]);
    body.position.z=Z0+key(p,[[0,0],[.3,-.04],[.5,.1],[.75,0],[1,0]]);
    body.rotation.x=key(p,[[0,0],[.3,-.06],[.5,.05],[.75,0],[1,0]]);
    tail.forEach((q,k)=>q.rotation.y=Math.sin(t*5-k*.7)*.1*key(p,[[0,0],[.5,1],[.8,0],[1,0]]));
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

export const criar_javali: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const fur=M((x,y)=>{let v=n(12)+((x*7+(y>>2))%5==0?-18:0);if(rnd()<.03)v+=26;return[104+v,72+v*.8,50+v*.6]});
const darkFur=M((x,y)=>{const v=n(12)+(x%3==0?-10:0);return[56+v,40+v*.7,32+v*.6]});
const pink=M((x,y)=>{const v=n(9);return[176+v,112+v*.8,104+v*.7]});
const black=M((x,y)=>[22+n(6),16+n(6),14+n(5)]);
const bone=M((x,y)=>{let v=n(10);if(rnd()<.05)v-=40;if(y%11==0)v-=18;return[222+v,212+v,180+v*.8]},3);
const eye=M((x,y)=>[190+n(12),40+n(8),24],1);
const stone=M((x,y)=>{const v=n(14);if(rnd()<.06)return[96+v,120+v,60];return[128+v,96+v*.9,62+v*.6]},8);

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
const body=J('body',root,0,.55,0);
seg(body,.24,.17,.35,fur,-.25);
seg(body,.27,.24,.35,fur,.1,1,1.1,.03);
seg(body,.18,.27,.18,fur,.365,1,1.05,.01);
// ossada: vértebras, espinhos e costelas
[[-.36,.155,.13],[-.25,.18,.17],[-.14,.195,.22],[-.03,.23,.27],[.08,.275,.29],[.19,.278,.24],[.3,.245,.17]].forEach(([z,y,h])=>{
  seg(body,.05,.058,.085,bone,z,1.2,.8,y+.015);
  bar(body,V(0,y+.03,z),V(0,y+h,z-h*.55),.036,0,bone);
  for(const s of[-1,1])bar(body,V(s*.04,y+.02,z),V(s*(.07+h*.4),y+h*.55,z-h*.35),.022,0,bone);
});
for(const s of[-1,1])for(const [z,top,w,cy] of[[-.25,.18,.21,0],[-.09,.205,.235,.01],[.07,.28,.26,.03],[.21,.28,.26,.03]]){
  const a=V(s*.04,top+.01,z),b=V(s*(w*.55),top,z),c=V(s*(w+.012),cy,z+.02),d=V(s*w*.8,cy-.13,z+.05);
  bar(body,a,b,.026,.024,bone);bar(body,b,c,.024,.02,bone);bar(body,c,d,.02,.007,bone);
  bar(body,b,V(s*(w*.55+.1),top+.08,z-.05),.02,0,bone);
}
// cabeça
const head=J('head',body,0,0,.45);
seg(head,.11,.18,.22,fur,.08);
seg(head,.078,.11,.12,darkFur,.25);
seg(head,.092,.092,.045,pink,.32);
for(const s of[-1,1]){
  const S=s<0?'R':'L';
  bar(head,V(s*.03,0,.33),V(s*.03,0,.35),.017,.017,black);
  bar(head,V(s*.1,.06,.1),V(s*.128,.062,.105),.028,.024,eye);
  bar(head,V(s*.045,.11,.11),V(s*.145,.095,.13),.027,.02,darkFur);
  const ear=J('ear'+S,head,s*.1,.13,.02);
  bar(ear,V(0,0,0),V(s*.09,.16,-.04),.055,0,darkFur);
}
const jaw=J('jaw',head,0,-.09,.08);
seg(jaw,.055,.095,.17,darkFur,.085);
for(const s of[-1,1]){
  const q=[V(s*.055,0,.11),V(s*.2,.02,.21),V(s*.27,.17,.23),V(s*.25,.31,.19),V(s*.19,.39,.13)],w=[.055,.048,.037,.024,0];
  for(let i=0;i<4;i++)bar(jaw,q[i],q[i+1],w[i],w[i+1],bone);
}
// rabo
const tail1=J('tail1',body,0,.06,-.42);bar(tail1,V(0,0,0),V(0,-.08,-.11),.028,.018,fur);
const tail2=J('tail2',tail1,0,-.08,-.11);bar(tail2,V(0,0,0),V(0,-.1,-.03),.016,.012,fur);bar(tail2,V(0,-.08,-.025),V(0,-.2,-.05),.04,0,darkFur);
// pernas
const legs=[];
for(const [N,x,z,front,ph] of[['FL',1,.23,1,0],['FR',-1,.23,1,Math.PI],['BL',1,-.29,0,Math.PI],['BR',-1,-.29,0,0]]){
  const hip=J('hip'+N,body,x*.16,-.1,z);bar(hip,V(0,.04,0),V(0,-.206,0),front?.1:.11,.055,fur);
  const knee=J('knee'+N,hip,0,-.206,0);bar(knee,V(0,0,0),V(0,-.196,0),.054,.04,darkFur);
  const foot=J('foot'+N,knee,0,-.196,0);bar(foot,V(0,0,0),V(0,-.06,.008),.044,.056,black);
  legs.push({N,front,ph,hip,knee,foot});
}
const shadow=new T.Object3D();

let mode="idle";
function leg(l,swing,lift){const h=(l.front?.2:-.25)+swing,k=(l.front?-.4:.5)+lift;l.hip.rotation.x=h;l.knee.rotation.x=k;l.foot.rotation.x=-h-k}
function tick(t){
  body.position.set(0,.55+Math.sin(t*2)*.004,0);body.rotation.set(0,0,0);
  head.rotation.set(.12+Math.sin(t*2)*.03,Math.sin(t*.7)*.18,0);jaw.rotation.x=.03+Math.max(0,Math.sin(t*1.6))*.07;
  tail1.rotation.set(0,Math.sin(t*3)*.35,0);tail2.rotation.z=Math.sin(t*3-.8)*.25;
  B.earL.rotation.z=Math.max(0,Math.sin(t*2.7))*-.15;B.earR.rotation.z=Math.max(0,Math.sin(t*2.3+2))*.15;
  for(const l of legs)leg(l,0,0);
  if(mode=='walk'){
    const a=t*6;
    body.position.y=.548+Math.abs(Math.cos(a))*.015;body.rotation.z=Math.sin(a)*.03;head.rotation.set(.15+Math.sin(a*2)*.07,0,0);
    for(const l of legs){const w=a+l.ph;leg(l,Math.sin(w)*.4,Math.max(0,-Math.cos(w))*.7)}
  }else if(mode=='atk'){
    const p=(t%1.8)/1.8;
    head.rotation.set(key(p,[[0,.12],[.35,.5],[.55,.55],[.66,-.4],[.8,-.3],[1,.12]]),0,0);
    body.position.z=key(p,[[0,0],[.4,-.1],[.62,.22],[.76,.22],[1,0]]);
    body.rotation.x=key(p,[[0,0],[.4,.08],[.55,.1],[.66,-.08],[1,0]]);
    jaw.rotation.x=key(p,[[0,0],[.4,.05],[.66,.45],[.8,.3],[1,0]]);
    const paw=p<.4?Math.max(0,Math.sin(p/.4*Math.PI*4)):0;
    const run=key(p,[[0,0],[.4,0],[.52,1],[.64,0],[1,0]]);
    for(const l of legs){leg(l,(l.front?-.5:.5)*run,run*.3);if(l.N=='FR'){l.hip.rotation.x-=paw*.35;l.knee.rotation.x+=paw*.9}}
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

export const criar_goblin: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const skin=M((x,y)=>{let v=n(16);if(rnd()<.05)v-=34;if(rnd()<.03)v+=22;return[88+v,142+v*1.1,58+v*.6]});
const dark=M((x,y)=>{const v=n(10);return[52+v,92+v,38+v*.5]});
const leather=M((x,y)=>{let v=n(13)+(y%3)*3;let c=[116+v,74+v*.7,42+v*.5];if(y==3&&x%4<2)c=[170+v,130+v,84];return c},6,{side:T.DoubleSide});
const belt=M((x,y)=>{const v=n(10);if(x>12&&x<20&&y>8&&y<24)return[190+v,170+v,70];return[70+v,44+v*.7,26]});
const wood=M((x,y)=>{const g=Math.sin(x*1.3+Math.sin(y*.4)*1.5)*10,v=n(9)+g;const d=Math.hypot(x-20,y-12)<3?-30:0;return[124+v+d,86+v*.8+d,50+v*.5+d]});
const iron=M((x,y)=>{const v=n(16);return[120+v,124+v,130+v]});
const tooth=M((x,y)=>{const v=n(10);return[228+v,220+v,186+v]});
const eyeSide=M((x,y)=>[230+n(8),196+n(8),40]);
const eyeCap=M((x,y)=>{const dx=x-16,dy=y-16;if(dx*dx/5+dy*dy/60<1)return[10,8,6];if(rnd()<.03)return[200,60,40];const v=n(10);return[236+v,204+v,50+v*.5]},1);
const stone=M((x,y)=>{const v=n(14);const l=(y%11==0||(x+(Math.floor(y/11)%2)*8)%16==0)?-26:0;return[84+v+l,92+v+l,78+v+l]},8);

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
const hips=J('hips',root,0,.42,0);
hex(hips,.13,.14,.12,skin,0,1,.9);
hex(hips,.155,.155,.045,belt,.075);
const skirt=new T.Mesh((()=>{const g=new T.CylinderGeometry(.16,.21,.17,6,1,true);g.rotateY(Math.PI/6);return g})(),leather);
skirt.position.y=-.07;hips.add(skirt);
const fl=hex(hips,.075,.06,.19,leather,-.12,1,.25);fl.position.z=.185;
const bk=hex(hips,.075,.06,.19,leather,-.12,1,.25);bk.position.z=-.185;

const spine=J('spine',hips,0,.04,0);
hex(spine,.14,.17,.3,skin,.15,1,1.2);
const chest=J('chest',spine,0,.26,0);
hex(chest,.15,.14,.14,skin,.07);
const neck=J('neck',chest,0,.14,.01);
hex(neck,.05,.06,.07,skin,.03);
const head=J('head',neck,0,.06,.02);
hex(head,.17,.13,.27,skin,.13,1.05,.95);
// rosto
for(const s of[-1,1]){
  const g=new T.CylinderGeometry(.034,.034,.02,6);g.rotateX(Math.PI/2);
  const e=new T.Mesh(g,[eyeSide,eyeCap,eyeSide]);e.position.set(s*.065,.17,.138);head.add(e);
  const bg=new T.CylinderGeometry(.022,.022,.1,6);bg.rotateZ(Math.PI/2);
  const b=new T.Mesh(bg,dark);b.position.set(s*.07,.215,.14);b.rotation.z=s*.32;head.add(b);
}
const nose=J('nose',head,0,.1,.13);nose.rotation.x=.35;
{const g=new T.CylinderGeometry(.015,.06,.2,6);g.rotateX(Math.PI/2);const m=new T.Mesh(g,skin);m.position.z=.1;nose.add(m)}
const jaw=J('jaw',head,0,.035,.02);
hex(jaw,.12,.1,.06,skin,-.02,1,.9);
for(const s of[-1,1]){const t=hex(jaw,0,.016,.055,tooth,.03);t.position.x=s*.05;t.position.z=.085}
// orelhas
for(const s of[-1,1]){
  const side=s<0?'L':'R',ear=J('ear'+side,head,s*.16,.17,0);
  ear.userData.base=-s*1.15;ear.rotation.z=ear.userData.base;ear.rotation.x=-.25;
  const m=hex(ear,.01,.065,.3,skin,.15,1,.3);
}
// braços
for(const s of[-1,1]){
  const side=s<0?'L':'R';
  const sh=J('shoulder'+side,chest,s*.19,.1,0);hang(sh,.05,.04,.17,skin);
  const el=J('elbow'+side,sh,0,-.17,0);hang(el,.04,.032,.16,skin);
  const hd=J('hand'+side,el,0,-.16,0);hex(hd,.045,.045,.06,skin,-.015);
}
// clava
const club=J('club',B.handR,0,0,0);club.rotation.x=Math.PI/2;
hex(club,.02,.025,.42,wood,.14);
hex(club,.09,.04,.24,wood,.36);
for(let k=0;k<6;k++){
  const a=k/6*Math.PI*2,sp=hex(club,0,.02,.07,iron,.3+(k%2)*.1);
  sp.rotation.order='YXZ';sp.rotation.set(0,-a,-Math.PI/2);
  sp.position.set(Math.cos(a)*.08,sp.position.y,Math.sin(a)*.08);
}
// pernas
for(const s of[-1,1]){
  const side=s<0?'L':'R';
  const th=J('thigh'+side,hips,s*.085,-.03,0);hang(th,.06,.048,.2,skin);
  const sn=J('shin'+side,th,0,-.2,0);hang(sn,.048,.036,.16,skin);
  const ft=J('foot'+side,sn,0,-.16,0);
  const g=new T.CylinderGeometry(.03,.055,.15,6);g.rotateX(Math.PI/2);
  const f=new T.Mesh(g,dark);f.position.set(0,0,.04);f.scale.y=.6;ft.add(f);
}
// plataforma

const shadow=new T.Object3D();

let mode="idle";
function rest(){
  hips.position.y=.42;hips.rotation.set(0,0,0);spine.rotation.set(0,0,0);chest.rotation.set(.25,0,0);
  head.rotation.set(-.15,0,0);jaw.rotation.x=0;
  for(const s of['L','R']){
    B['thigh'+s].rotation.set(0,0,0);B['shin'+s].rotation.set(0,0,0);
    B['shoulder'+s].rotation.set(0,0,s=='L'?-.12:.12);B['elbow'+s].rotation.set(0,0,0);
    B['ear'+s].rotation.z=B['ear'+s].userData.base;
  }
  B.shoulderL.rotation.x=.1;B.elbowL.rotation.x=-.3;
  B.shoulderR.rotation.x=-.5;B.elbowR.rotation.x=-1;
}
function tick(t){
  rest();
  const b=Math.sin(t*2.2);
  chest.rotation.x+=b*.025;head.rotation.y=Math.sin(t*.7)*.3;
  const tw=Math.max(0,Math.sin(t*3.1))*.18;B.earL.rotation.z+=tw;B.earR.rotation.z-=tw;
  nose.rotation.x=.35+Math.sin(t*2.2+1)*.03;
  if(mode=='walk'){
    const a=t*6,s=Math.sin(a);
    hips.position.y=.42+Math.abs(Math.cos(a))*.025;hips.rotation.y=s*.12;hips.rotation.z=Math.cos(a)*.04;
    chest.rotation.y=-s*.12;
    B.thighL.rotation.x=-s*.65;B.thighR.rotation.x=s*.65;
    B.shinL.rotation.x=Math.max(0,Math.cos(a))*.9;B.shinR.rotation.x=Math.max(0,-Math.cos(a))*.9;
    B.shoulderL.rotation.x=.1+s*.55;B.shoulderR.rotation.x=-.5-s*.12;
    head.rotation.z=Math.cos(a)*.05;
  }else if(mode=='atk'){
    const p=(t%1.5)/1.5;
    B.shoulderR.rotation.x=key(p,[[0,-.5],[.35,-2.7],[.5,-.15],[.72,-.15],[1,-.5]]);
    B.elbowR.rotation.x=key(p,[[0,-1],[.35,-.5],[.5,-.3],[.72,-.3],[1,-1]]);
    chest.rotation.x=key(p,[[0,.25],[.35,-.15],[.5,.6],[.72,.6],[1,.25]]);
    spine.rotation.y=key(p,[[0,0],[.35,.4],[.5,-.3],[.72,-.3],[1,0]]);
    jaw.rotation.x=key(p,[[0,0],[.35,.5],[.5,.7],[.72,0],[1,0]]);
    B.shoulderL.rotation.x=key(p,[[0,.1],[.35,-1],[.5,.5],[1,.1]]);
    B.thighL.rotation.x=-.35;B.thighR.rotation.x=.3;B.shinL.rotation.x=.3;B.shinR.rotation.x=.35;
    hips.position.y=.40;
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

export const criar_goblin_neve: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const skin=M((x,y)=>{let v=n(14);const bl=Math.sin(x*.393+Math.sin(y*.3)*1.6)*Math.sin(y*.42+x*.196);if(rnd()<.05)v-=28;if(rnd()<.04)v+=30;if(bl>.62)return[54+v*.6,104+v*.7,176+v*.9];if(bl>.28)return[70+v*.6,122+v*.7,190+v*.9];if(bl>.08)return[124+v*.8,192+v*.9,112+v*.7];return[88+v,142+v*1.1,58+v*.6]});
const dark=M((x,y)=>{const v=n(10);return[48+v,88+v,50+v]});
const leather=M((x,y)=>{let v=n(13)+(y%3)*3;let c=[116+v,74+v*.7,42+v*.5];if(y==3&&x%4<2)c=[170+v,130+v,84];return c},6,{side:T.DoubleSide});
const belt=M((x,y)=>{const v=n(10);if(x>12&&x<20&&y>8&&y<24)return[190+v,170+v,70];return[70+v,44+v*.7,26]});
const wood=M((x,y)=>{const g=Math.sin(x*1.3+Math.sin(y*.4)*1.5)*10,v=n(9)+g;const d=Math.hypot(x-20,y-12)<3?-30:0;return[124+v+d,86+v*.8+d,50+v*.5+d]});
const iron=M((x,y)=>{const v=n(16);return[120+v,124+v,130+v]});
const tooth=M((x,y)=>{const v=n(10);return[228+v,220+v,186+v]});
const eyeSide=M((x,y)=>[150+n(8),225+n(8),245]);
const fur=M((x,y)=>{const s=Math.sin(x*1.9+y*.2)*10;let v=n(16)+s;if(rnd()<.06)v-=40;return[226+v,230+v,238+v*.8]},6,{side:T.DoubleSide});
const rose=M((x,y)=>{const v=n(10);return[200+v,110+v,140+v]});
const eyeCap=M((x,y)=>{const dx=x-16,dy=y-16;if(dx*dx/5+dy*dy/60<1)return[10,8,6];if(rnd()<.03)return[200,60,40];const v=n(10);return[172+v,232+v,250]},1);
const stone=M((x,y)=>{const v=n(14);const l=(y%11==0||(x+(Math.floor(y/11)%2)*8)%16==0)?-30:0;return[226+v+l,236+v+l,248+v+l]},8);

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
const hips=J('hips',root,0,.42,0);
hex(hips,.13,.14,.12,skin,0,1,.9);
hex(hips,.155,.155,.045,belt,.075);
const skirt=new T.Mesh((()=>{const g=new T.CylinderGeometry(.16,.21,.17,6,1,true);g.rotateY(Math.PI/6);return g})(),leather);
skirt.position.y=-.07;hips.add(skirt);
const fl=hex(hips,.075,.06,.19,leather,-.12,1,.25);fl.position.z=.185;
const bk=hex(hips,.075,.06,.19,leather,-.12,1,.25);bk.position.z=-.185;

const spine=J('spine',hips,0,.04,0);
hex(spine,.14,.17,.3,skin,.15,1,1.2);
const chest=J('chest',spine,0,.26,0);
hex(chest,.15,.14,.14,skin,.07);
const neck=J('neck',chest,0,.14,.01);
hex(neck,.05,.06,.07,skin,.03);
hex(neck,.1,.11,.05,fur,.0);
const head=J('head',neck,0,.06,.02);
hex(head,.17,.13,.27,skin,.13,1.05,.95);
// rosto
for(const s of[-1,1]){
  const g=new T.CylinderGeometry(.034,.034,.02,6);g.rotateX(Math.PI/2);
  const e=new T.Mesh(g,[eyeSide,eyeCap,eyeSide]);e.position.set(s*.065,.17,.138);head.add(e);
  const bg=new T.CylinderGeometry(.022,.022,.1,6);bg.rotateZ(Math.PI/2);
  const b=new T.Mesh(bg,dark);b.position.set(s*.07,.215,.14);b.rotation.z=s*.32;head.add(b);
}
const nose=J('nose',head,0,.1,.13);nose.rotation.x=.35;
{const g=new T.CylinderGeometry(.015,.06,.2,6);g.rotateX(Math.PI/2);const m=new T.Mesh(g,skin);m.position.z=.1;nose.add(m)}
{const g=new T.CylinderGeometry(.01,.02,.06,6);g.rotateX(Math.PI/2);const m=new T.Mesh(g,rose);m.position.z=.2;nose.add(m)}
const jaw=J('jaw',head,0,.035,.02);
hex(jaw,.12,.1,.06,skin,-.02,1,.9);
for(const s of[-1,1]){const t=hex(jaw,0,.016,.055,tooth,.03);t.position.x=s*.05;t.position.z=.085}
// orelhas
for(const s of[-1,1]){
  const side=s<0?'L':'R',ear=J('ear'+side,head,s*.16,.17,0);
  ear.userData.base=-s*1.15;ear.rotation.z=ear.userData.base;ear.rotation.x=-.25;
  const m=hex(ear,.01,.065,.3,skin,.15,1,.3);
}
// braços
for(const s of[-1,1]){
  const side=s<0?'L':'R';
  const sh=J('shoulder'+side,chest,s*.19,.1,0);hang(sh,.05,.04,.17,skin);
  const el=J('elbow'+side,sh,0,-.17,0);hang(el,.04,.032,.16,skin);
  const hd=J('hand'+side,el,0,-.16,0);hex(hd,.045,.045,.06,skin,-.015);
}
// manto de pelo cobrindo o ombro esquerdo
{const m=hex(chest,.1,.13,.13,fur,0,1.05,1.15);m.position.set(-.2,.095,0);
 for(let k=0;k<7;k++){const a=k/7*Math.PI*2,c=hex(chest,.035,0,.1,fur,0);c.position.set(-.2+Math.cos(a)*.125,-.01,Math.sin(a)*.14);c.rotation.set(-Math.sin(a)*.3,0,Math.cos(a)*.3)}
 for(const z of[.145,-.145]){const b=hex(chest,.045,.045,.44,fur,0,1,.45);b.position.set(-.035,-.04,z);b.rotation.z=.69}}
// clava
const club=J('club',B.handR,0,0,0);club.rotation.x=Math.PI/2;
hex(club,.02,.025,.42,wood,.14);
hex(club,.09,.04,.24,wood,.36);
for(let k=0;k<6;k++){
  const a=k/6*Math.PI*2,sp=hex(club,0,.02,.07,iron,.3+(k%2)*.1);
  sp.rotation.order='YXZ';sp.rotation.set(0,-a,-Math.PI/2);
  sp.position.set(Math.cos(a)*.08,sp.position.y,Math.sin(a)*.08);
}
// pernas
for(const s of[-1,1]){
  const side=s<0?'L':'R';
  const th=J('thigh'+side,hips,s*.085,-.03,0);hang(th,.06,.048,.2,skin);
  const sn=J('shin'+side,th,0,-.2,0);hang(sn,.048,.036,.16,skin);
  const ft=J('foot'+side,sn,0,-.16,0);
  hex(sn,.055,.05,.05,fur,-.13,1.05,1.05);
  const g=new T.CylinderGeometry(.03,.055,.15,6);g.rotateX(Math.PI/2);
  const f=new T.Mesh(g,dark);f.position.set(0,0,.04);f.scale.y=.6;ft.add(f);
}
// plataforma

const shadow=new T.Object3D();

let mode="idle";
function rest(){
  hips.position.y=.42;hips.rotation.set(0,0,0);spine.rotation.set(0,0,0);chest.rotation.set(.25,0,0);
  head.rotation.set(-.15,0,0);jaw.rotation.x=0;
  for(const s of['L','R']){
    B['thigh'+s].rotation.set(0,0,0);B['shin'+s].rotation.set(0,0,0);
    B['shoulder'+s].rotation.set(0,0,s=='L'?-.12:.12);B['elbow'+s].rotation.set(0,0,0);
    B['ear'+s].rotation.z=B['ear'+s].userData.base;
  }
  B.shoulderL.rotation.x=.1;B.elbowL.rotation.x=-.3;
  B.shoulderR.rotation.x=-.5;B.elbowR.rotation.x=-1;
}
function tick(t){
  rest();
  const b=Math.sin(t*2.2);
  chest.rotation.x+=b*.025;head.rotation.y=Math.sin(t*.7)*.3;
  const tw=Math.max(0,Math.sin(t*3.1))*.18;B.earL.rotation.z+=tw;B.earR.rotation.z-=tw;
  nose.rotation.x=.35+Math.sin(t*2.2+1)*.03;
  if(mode=='walk'){
    const a=t*6,s=Math.sin(a);
    hips.position.y=.42+Math.abs(Math.cos(a))*.025;hips.rotation.y=s*.12;hips.rotation.z=Math.cos(a)*.04;
    chest.rotation.y=-s*.12;
    B.thighL.rotation.x=-s*.65;B.thighR.rotation.x=s*.65;
    B.shinL.rotation.x=Math.max(0,Math.cos(a))*.9;B.shinR.rotation.x=Math.max(0,-Math.cos(a))*.9;
    B.shoulderL.rotation.x=.1+s*.55;B.shoulderR.rotation.x=-.5-s*.12;
    head.rotation.z=Math.cos(a)*.05;
  }else if(mode=='atk'){
    const p=(t%1.5)/1.5;
    B.shoulderR.rotation.x=key(p,[[0,-.5],[.35,-2.7],[.5,-.15],[.72,-.15],[1,-.5]]);
    B.elbowR.rotation.x=key(p,[[0,-1],[.35,-.5],[.5,-.3],[.72,-.3],[1,-1]]);
    chest.rotation.x=key(p,[[0,.25],[.35,-.15],[.5,.6],[.72,.6],[1,.25]]);
    spine.rotation.y=key(p,[[0,0],[.35,.4],[.5,-.3],[.72,-.3],[1,0]]);
    jaw.rotation.x=key(p,[[0,0],[.35,.5],[.5,.7],[.72,0],[1,0]]);
    B.shoulderL.rotation.x=key(p,[[0,.1],[.35,-1],[.5,.5],[1,.1]]);
    B.thighL.rotation.x=-.35;B.thighR.rotation.x=.3;B.shinL.rotation.x=.3;B.shinR.rotation.x=.35;
    hips.position.y=.40;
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

export const criar_harpia: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
// penas: ruído com fiapos escuros e falhas claras
const fur=(r,g,b)=>M((x,y)=>{let v=n(9)+(((x*3+y*5)%9==0)?-18:0);if(rnd()<.07)v+=20;return[r+v,g+v*.9,b+v*.8]});
const feather=fur(76,66,72),pale=fur(166,156,148);
const skin=M((x,y)=>{const v=n(8)+(rnd()<.05?-22:0);return[170+v,176+v,160+v]});
const hair=M((x,y)=>{const v=n(14)+Math.sin(x*1.2)*8;return[48+v,40+v*.9,44+v*.9]});
const grey=M((x,y)=>{const v=n(14)+Math.sin(x*1.2)*8;return[170+v,166+v,168+v]});
const beakMat=M((x,y)=>{const v=n(8);return[196+v,170+v,96+v*.6]});
const tooth=M((x,y)=>{const v=n(8);return[244+v,238+v,214+v]});
const claw=M((x,y)=>{const v=n(8);return[34+v,28+v,30+v]});
const eyeMat=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0xf2c818});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})(),pupil=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0x100808});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})();
const rock=M((x,y)=>{const v=n(12);const l=(y%11==0||(x+(Math.floor(y/11)%2)*8)%16==0)?-24:0;return[96+v+l,90+v+l,92+v+l]},8);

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
const BY=.58; // altura do corpo com as garras no chão
const root=J('root',scene);
const bird=J('bird',root,0,BY,0);bird.scale.setScalar(2);
const body=J('body',bird,0,0,0);
// tronco magro: cada anel hexagonal é [z, raio, altura do centro]
{const rings=[[-.12,.02,0],[-.07,.045,0],[.01,.06,.005],[.08,.055,.015],[.12,.035,.03]],k=rings.length-1;
const g=new T.CylinderGeometry(1,1,1,6,k);g.rotateY(Math.PI/6);g.rotateX(Math.PI/2);const P=g.attributes.position;
for(let i=0;i<P.count;i++){const [z,r,cy]=rings[Math.round((P.getZ(i)+.5)*k)];P.setXYZ(i,P.getX(i)*r,P.getY(i)*r+cy,z)}
body.add(new T.Mesh(g,feather))}
bar(body,V(0,-.005,.02),V(0,.02,.11),.052,.04,pale);
// penas rasgadas espetadas para fora do corpo
for(let i=0;i<16;i++){const a=rnd()*Math.PI*2,z=-.1+rnd()*.2,r=.045,ux=Math.cos(a),uy=Math.sin(a);
  bar(body,V(ux*r,uy*r,z),V(ux*(r+.05+rnd()*.03),uy*(r+.05+rnd()*.03),z-.045-rnd()*.03),.013,0,i%3?feather:pale)}

// pescoço comprido e fino, cabeça pálida com bico em gancho
const neck=J('neck',body,0,.035,.1);
bar(neck,V(0,0,0),V(0,.075,.045),.032,.026,skin);
for(let i=0;i<7;i++){const a=i/7*Math.PI*2,ux=Math.cos(a),uz=Math.sin(a);bar(neck,V(ux*.02,.012,uz*.02),V(ux*.052,-.025,uz*.052-.012),.012,0,pale)}
const head=J('head',neck,0,.075,.045);
seg(head,.042,.05,.08,skin,0,1,1.05);
bar(head,V(0,-.002,.036),V(0,-.006,.105),.02,.007,beakMat);
bar(head,V(0,-.006,.103),V(0,-.034,.118),.008,0,beakMat);
const jaw=J('jaw',head,0,-.016,.03);
bar(jaw,V(0,0,0),V(0,-.004,.075),.017,.005,beakMat);
for(let k=0;k<5;k++)for(const s of[-1,1]){
  bar(head,V(s*.011,-.012,.045+k*.012),V(s*.011,-.036,.047+k*.012),.005,0,tooth);
  bar(jaw,V(s*.01,0,.012+k*.012),V(s*.01,.024,.014+k*.012),.005,0,tooth);
}
for(const s of[-1,1]){
  const e=J('eye'+(s<0?'R':'L'),head,s*.027,.012,.038);
  const g=new T.CylinderGeometry(.013,.013,.008,6);g.rotateX(Math.PI/2);e.add(new T.Mesh(g,eyeMat));
  const g2=new T.CylinderGeometry(.004,.004,.01,6);g2.rotateX(Math.PI/2);const p=new T.Mesh(g2,pupil);p.scale.set(.5,2.8,1);p.position.z=.002;e.add(p);
  bar(head,V(s*.04,.036,.04),V(s*.012,.024,.044),.006,.006,hair); // sobrancelha furiosa
}
// cabelo bagunçado de gente: 12 mechas de dois segmentos
const strands=[];
bar(head,V(0,.045,-.01),V(0,.052,-.012),.05,.05,hair).scale.set(1.1,1,1.05);
for(let i=0;i<12;i++){
  const a=i/12*Math.PI*2,ux=Math.cos(a),uz=Math.sin(a),front=uz>.55;
  const j=J('hair'+(i+1),head,ux*.034,.04,uz*.032-.006);
  const len=front?.05:.12+rnd()*.08,m=i%4==3?grey:hair;
  bar(j,V(0,0,0),V(0,-len,0),.017,.01,m);
  const j2=J('hairB'+(i+1),j,0,-len,0);bar(j2,V(0,0,0),V(0,-len*.85,0),.011,.003,m);
  strands.push({j,j2,bx:-uz*(front?.25:.7)+n(.15),bz:ux*(front?.25:.7)+n(.15),ph:rnd()*6});
}
// asas muito longas: osso do braço fino, penas rasgadas atrás e primárias na ponta
for(const s of[-1,1]){
  const w=J('wing'+(s<0?'R':'L'),body,s*.05,.035,.03);w.rotation.order='ZYX';
  bar(w,V(0,0,0),V(s*.006,0,-.2),.02,.013,skin);
  bar(w,V(s*.006,0,-.2),V(s*.014,0,-.32),.013,.008,skin);
  for(let i=0;i<7;i++){const z=-.03-i*.04;bar(w,V(0,0,z),V(-s*(.2-i*.006+rnd()*.05),0,z-.03-rnd()*.04),.017,.004,i%2?feather:pale).scale.set(1.5,1,.28)}
  for(let i=0;i<5;i++)bar(w,V(s*.012,0,-.3),V(s*.014-s*i*.026,0,-.3-.3-rnd()*.14+i*.02),.014,.003,feather).scale.set(1.5,1,.28);
}
// cauda esfiapada
const tail=J('tail',body,0,0,-.1);
for(let i=-2;i<=2;i++)bar(tail,V(0,0,0),V(i*.03,-.01*Math.abs(i),-.2-rnd()*.08),.02,.005,i%2?feather:pale).scale.set(1.4,1,.3);
// pernas finas e compridas com garras enormes
for(const s of[-1,1]){
  const side=s<0?'R':'L';
  const th=J('thigh'+side,bird,s*.03,-.04,-.01);
  bar(th,V(0,.02,0),V(0,-.1,-.025),.024,.014,feather);bar(th,V(0,-.01,0),V(0,-.075,-.055),.02,0,pale);
  const sh=J('shin'+side,th,0,-.1,-.025);bar(sh,V(0,0,0),V(0,-.11,.03),.013,.01,skin);
  const ft=J('foot'+side,sh,0,-.11,.03);
  for(const a of[-1,0,1]){bar(ft,V(0,0,0),V(a*.032,-.004,.09),.009,.005,skin);bar(ft,V(a*.032,-.004,.09),V(a*.036,-.03,.125),.007,0,claw)}
  bar(ft,V(0,0,0),V(0,-.004,-.055),.009,.005,skin);bar(ft,V(0,-.004,-.055),V(0,-.028,-.085),.007,0,claw);
}
const shadow=new T.Object3D();

let mode="idle";
// spread: 0 dobrada nas costas, 1 aberta. ang: bate para cima e para baixo
function wings(spread,ang){for(const s of[-1,1])B['wing'+(s<0?'R':'L')].rotation.set(-(1-spread)*.9,-s*spread*1.45,s*ang)}
let last=0,fp=0,fl=0,sc=0,gl=0,gs=0; // fl: voando parada no ar, sc: gritando, gl: ataque planando
const D=2.4; // duração do ciclo do ataque, em segundos
function tick(t){
  const dt=Math.min(t-last,.1);last=t;
  for(const k in B)if(k!='root')B[k].rotation.set(0,0,0);
  fl+=((mode=='fly'?1:0)-fl)*Math.min(1,dt*5);
  sc+=((mode=='atk'?1:0)-sc)*Math.min(1,dt*6);
  gl+=((mode=='swoop'?1:0)-gl)*Math.min(1,dt*4);
  fp+=dt*15*fl;
  const idle=Math.max(0,1-fl-sc-gl);
  const P=(t%2.6)/2.6,scream=sc*key(P,[[0,0],[.15,1],[.8,1],[.95,0],[1,0]]);
  // ataque planando, parada no centro: arma o bote, mergulha de garras à frente gritando e volta a subir batendo as asas
  const Ps=(t-gs)%D;
  const flap=key(Ps,[[0,0],[1.25,0],[1.5,1],[2.1,1],[2.4,0]]);
  fp+=dt*15*gl*flap;
  const wS=key(Ps,[[0,1],[.4,1],[.55,.5],[1.2,.5],[1.5,1],[2.4,1]]);
  const circ=key(Ps,[[0,1],[.4,1],[.55,0],[1.2,0],[1.5,1],[2.4,1]]);
  const tuckL=key(Ps,[[0,1],[.4,1],[.6,0],[1.2,0],[1.6,1],[2.4,1]]);
  const rake=key(Ps,[[0,0],[.65,0],[.8,-.5],[1,.4],[1.2,0],[2.4,0]]);
  const scrS=key(Ps,[[0,0],[.45,0],[.6,1],[1.3,1],[1.6,0],[2.4,0]]);
  const slope=key(Ps,[[0,-.4],[.4,-.45],[.7,.95],[1.2,.95],[1.7,0],[2.4,-.4]]);
  const sx=0,sz=0,sy=1.2+key(Ps,[[0,0],[.4,.1],[.7,-.35],[1.2,-.3],[1.7,0],[2.4,0]])+flap*Math.cos(fp)*.05;
  const sp=Math.max(fl,scream,gl*wS);
  // parada: encurvada, cabeça em tranquinhos nervosos
  const q=Math.floor(t*2.2)%8;
  head.rotation.set(.25*idle-.6*scream+gl*(.3-slope*.9),[0,.6,.6,-.7,-.7,.2,.2,0][q]*idle,[0,.15,.15,-.2,-.2,.1,.1,0][q]*idle);
  neck.rotation.x=.65-.5*fl-1.0*scream-.75*gl;
  body.rotation.x=-.5+.4*fl-.35*scream+.42*gl+gl*slope+Math.sin(t*1.1)*.03*gl;
  wings(sp,-.2*(1-sp)+fl*(Math.sin(fp)*.8+.1)+scream*(.5+Math.sin(t*30)*.08)+gl*((.15+Math.sin(t*1.1)*.1)*circ+flap*Math.sin(fp)*.8));
  jaw.rotation.x=idle*(.06+.05*Math.sin(t*3))+fl*.2+gl*(.12+.85*scrS)+scream*(.95+Math.sin(t*34)*.04);
  tail.rotation.x=.4-.5*fl-.2*scream-.4*gl;tail.scale.x=1+.5*sp;
  // pernas: penduradas e com garras abertas em voo, esticadas à frente no grito
  for(const s of['L','R']){
    B['thigh'+s].rotation.x=.7*fl-.35*scream+gl*(1.1*tuckL-.9*(1-tuckL)+rake);B['shin'+s].rotation.x=-.6*fl+.3*scream+gl*(-.3*tuckL+.4*(1-tuckL));B['foot'+s].rotation.x=.5*fl+gl*(.8*tuckL-.3*(1-tuckL));
  }
  // cabelo: balança, voa para trás no voo e arrepia no grito
  for(const h of strands){
    const w=Math.sin(t*1.7+h.ph)*.08+Math.sin(t*5+h.ph*2)*.03*idle;
    h.j.rotation.set(h.bx+w+(fl+gl*(.6+.8*(1-circ)))*1.1+scream*.4,0,h.bz+Math.sin(t*1.3+h.ph)*.08+scream*h.bz*.8);
    h.j2.rotation.set(Math.sin(t*2.1+h.ph)*.2+fl*.3,0,Math.sin(t*1.9+h.ph*1.3)*.15);
  }
  bird.position.set(gl*sx,BY+fl*.55+Math.cos(fp)*.03*fl+gl*(sy-BY),gl*sz);
  bird.rotation.set(0,0,0);
  const k=1/(1+(bird.position.y-BY)*.7);shadow.position.set(bird.position.x,.004,bird.position.z);shadow.scale.set(k,1,k);
  const bl=(t%2.7)<.12?1:0;for(const e of['L','R'])B['eye'+e].scale.set(1,1-.9*bl,1);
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

export const criar_monstro_pantano: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const blot=(a,b,o)=>M((x,y)=>{const q=Math.sin(x*.393+Math.sin(y*.39)*2)*Math.sin(y*.393+x*.196),v=n(14),c=q>.25?b:a;return[c[0]+v,c[1]+v,c[2]+v*.6]},3,o);
const mud=blot([82,68,44],[72,100,46]),deep=blot([58,48,34],[50,72,36]),moss=blot([86,124,42],[122,150,54]);
const vine=blot([54,92,40],[78,116,46]);
const claw=M((x,y)=>{const v=n(10);return[190+v,178+v,136+v]});
const black=M((x,y)=>[16+n(4),18+n(4),10]);
const cap=M((x,y)=>{const v=n(10);if(rnd()<.1)return[236,226,200];return[178+v,82+v,48]});
const eye=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0xd8ff3a});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})();
const water=M((x,y)=>{const v=n(8)+Math.sin((x+Math.sin(y*.5)*4)*.6)*8;return[58+v,82+v,56+v*.6]},8);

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
const V=(x,y,z)=>new T.Vector3(x,y,z);
function bar(p,a,b,ra,rb,m){const d=b.clone().sub(a),q=new T.Mesh(new T.CylinderGeometry(rb,ra,d.length(),6),m);
  q.position.copy(a).addScaledVector(d,.5);q.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());p.add(q);return q}
const vines=[];
function hang2(p,x,y,z,len){const g=new T.Group();g.position.set(x,y,z);p.add(g);vines.push(g);
  bar(g,V(0,0,0),V(0,-len*.6,0),.022,.016,vine);bar(g,V(0,-len*.6,0),V(.02,-len,0),.016,.004,moss)}
const root=J('root',scene);
const hips=J('hips',root,0,.6,0);
bar(hips,V(0,-.09,0),V(0,.1,0),.17,.19,deep);
for(const x of[-.13,-.04,.07,.14])hang2(hips,x,0,.15-Math.abs(x)*.3,.22+Math.abs(x));
const spine=J('spine',hips,0,.08,0);
bar(spine,V(0,0,0),V(0,.3,.05),.19,.28,mud);
const chest=J('chest',spine,0,.28,.05);
bar(chest,V(0,-.02,0),V(0,.2,.08),.28,.3,mud);
bar(chest,V(0,.2,.08),V(0,.36,.04),.3,.13,moss);
bar(chest,V(0,.02,-.1),V(0,.28,-.14),.19,.2,moss);
for(const [x,y,z,h] of[[-.17,.33,-.08,.12],[-.08,.37,-.15,.08],[.19,.31,-.1,.07]]){bar(chest,V(x,y,z),V(x,y+h,z),.022,.016,claw);bar(chest,V(x,y+h,z),V(x,y+h+.045,z),.07,.015,cap)}
for(const [x,z,l] of[[-.26,.1,.3],[.27,.08,.36],[-.12,-.3,.42],[.1,-.31,.3]])hang2(chest,x,.23,z,l);
const head=J('head',chest,0,.2,.3);
bar(head,V(0,-.05,0),V(0,.13,0),.15,.16,mud);bar(head,V(0,.13,0),V(0,.2,-.02),.17,.07,moss);
for(const s of[-1,1]){
  bar(head,V(s*.065,.07,.11),V(s*.07,.072,.145),.036,.03,black);
  bar(head,V(s*.07,.072,.14),V(s*.072,.073,.153),.018,.014,eye);
  hang2(head,s*.13,.13,.07,.2);
}
bar(head,V(-.15,.125,.12),V(.15,.125,.12),.028,.028,deep);
const jaw=J('jaw',head,0,-.02,.04);
hex(jaw,.13,.1,.07,deep,-.035).position.z=.04;
for(const s of[-1,1])bar(jaw,V(s*.07,-.01,.12),V(s*.085,.065,.145),.018,0,claw);
for(const [x,l] of[[-.05,.16],[0,.23],[.05,.14]])hang2(jaw,x,-.06,.11,l);
for(const s of[-1,1]){
  const side=s<0?'R':'L';
  const sh=J('shoulder'+side,chest,s*.31,.18,.04);hex(sh,.1,.12,.12,moss);bar(sh,V(0,0,0),V(s*.05,-.3,0),.085,.065,mud);
  const el=J('elbow'+side,sh,s*.05,-.3,0);bar(el,V(0,0,0),V(0,-.3,0),.07,.1,deep);hang2(el,s*.08,-.08,0,.24);
  const hd=J('hand'+side,el,0,-.3,0);hex(hd,.09,.08,.09,mud,-.02);
  for(const x of[-.055,0,.055])bar(hd,V(x,-.05,.03),V(x*1.4,-.19,.09),.022,0,claw);
  const th=J('thigh'+side,hips,s*.13,-.05,0);bar(th,V(0,0,0),V(0,-.25,0),.11,.08,mud);
  const sn=J('shin'+side,th,0,-.25,0);bar(sn,V(0,0,0),V(0,-.24,0),.08,.11,deep);
  const ft=J('foot'+side,sn,0,-.24,0);hex(ft,.11,.15,.07,deep,-.025,1,1.3).position.z=.05;
}
const shadow=new T.Object3D();

let mode="idle";
const rx=(name,v)=>B[name].rotation.x=v;
function tick(t){
  for(const k in B)if(k!='root')B[k].rotation.set(0,0,0);
  hips.position.y=.6;
  spine.rotation.x=.18;chest.rotation.x=.14+Math.sin(t*1.6)*.04;
  head.rotation.set(-.25+Math.sin(t*1.1)*.05,Math.sin(t*.5)*.35,0);jaw.rotation.x=.12+Math.max(0,Math.sin(t*1.6))*.14;
  for(const s of['L','R']){rx('shoulder'+s,-.3);rx('elbow'+s,-.35)}
  B.shoulderL.rotation.z=.1;B.shoulderR.rotation.z=-.1;
  const sway=mode=='idle'?.08:.3;
  vines.forEach((v,i)=>v.rotation.set(Math.sin(t*(mode=='idle'?1.7:5)+i)*sway,0,Math.cos(t*2+i*1.7)*sway*.6));
  if(mode=='walk'){
    const a=t*3.8,s=Math.sin(a);
    hips.position.y=.59+Math.abs(Math.cos(a))*.03;hips.rotation.z=s*.09;chest.rotation.y=-s*.15;
    rx('thighL',-s*.45);rx('thighR',s*.45);
    rx('shinL',Math.max(0,Math.cos(a))*.7);rx('shinR',Math.max(0,-Math.cos(a))*.7);
    rx('shoulderL',-.3+s*.45);rx('shoulderR',-.3-s*.45);
  }else if(mode=='atk'){
    const p=(t%1.7)/1.7;
    rx('shoulderR',key(p,[[0,-.3],[.4,-2.3],[.55,-1.1],[.72,-.7],[1,-.3]]));
    rx('elbowR',key(p,[[0,-.35],[.4,-.9],[.55,-.1],[1,-.35]]));
    B.shoulderR.rotation.z=key(p,[[0,-.1],[.4,-.7],[.55,.45],[.72,.55],[1,-.1]]);
    spine.rotation.y=key(p,[[0,0],[.4,-.5],[.55,.55],[.72,.5],[1,0]]);
    jaw.rotation.x=key(p,[[0,.12],[.4,.65],[.65,.5],[1,.12]]);
    rx('shoulderL',-.8);rx('elbowL',-.6);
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

export const criar_monstro_neves: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const tone=(R,G,B_,o)=>M((x,y)=>{let v=n(9)+((x*5+(y>>2))%7==0?-18:0);if(rnd()<.04)v+=14;return[R+v,G+v,B_+v*.6]},3,o);
const mud=tone(222,230,240),deep=tone(104,132,166),moss=tone(240,244,250),vine=tone(200,214,232);
const claw=tone(70,82,104),cap=tone(150,214,244,{transparent:true,opacity:.85});
const black=M((x,y)=>[20+n(4),28+n(4),44]);
const eye=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0x35d8ff});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})();
const water=M((x,y)=>{const v=n(7);return[226+v,236+v,248+v]},8);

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
const V=(x,y,z)=>new T.Vector3(x,y,z);
function bar(p,a,b,ra,rb,m){const d=b.clone().sub(a),q=new T.Mesh(new T.CylinderGeometry(rb,ra,d.length(),6),m);
  q.position.copy(a).addScaledVector(d,.5);q.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());p.add(q);return q}
const vines=[];
function hang2(p,x,y,z,len){const g=new T.Group();g.position.set(x,y,z);p.add(g);vines.push(g);
  bar(g,V(0,0,0),V(0,-len*.7,0),.05,0,vine)}
const root=J('root',scene);
const hips=J('hips',root,0,.6,0);
bar(hips,V(0,-.09,0),V(0,.1,0),.17,.19,deep);
for(const x of[-.13,-.04,.07,.14])hang2(hips,x,0,.15-Math.abs(x)*.3,.22+Math.abs(x));
const spine=J('spine',hips,0,.08,0);
bar(spine,V(0,0,0),V(0,.3,.05),.19,.28,mud);
const chest=J('chest',spine,0,.28,.05);
bar(chest,V(0,-.02,0),V(0,.2,.08),.28,.3,mud);
bar(chest,V(0,.2,.08),V(0,.36,.04),.3,.13,moss);
bar(chest,V(0,.02,-.1),V(0,.28,-.14),.19,.2,moss);
for(const [x,y,z,h] of[[-.17,.28,-.14,.22],[0,.32,-.16,.3],[.17,.28,-.14,.2],[-.08,.12,-.24,.18],[.09,.1,-.24,.22]])
  bar(chest,V(x,y,z),V(x*1.5,y+h*.75,z-h*.7),.06,0,cap);
for(const [x,z,l] of[[-.26,.1,.3],[.27,.08,.36],[-.12,-.3,.42],[.1,-.31,.3]])hang2(chest,x,.23,z,l);
const head=J('head',chest,0,.2,.3);
bar(head,V(0,-.05,0),V(0,.13,0),.15,.16,mud);bar(head,V(0,.13,0),V(0,.2,-.02),.17,.07,moss);
for(const s of[-1,1]){
  const a=V(s*.12,.13,0),b=V(s*.26,.19,-.02),c=V(s*.29,.33,.02);bar(head,a,b,.055,.04,claw);bar(head,b,c,.04,0,claw);
  bar(head,V(s*.065,.07,.11),V(s*.07,.072,.145),.036,.03,black);
  bar(head,V(s*.07,.072,.14),V(s*.072,.073,.153),.018,.014,eye);
  hang2(head,s*.13,.13,.07,.2);
}
bar(head,V(-.15,.125,.12),V(.15,.125,.12),.028,.028,deep);
const jaw=J('jaw',head,0,-.02,.04);
hex(jaw,.13,.1,.07,deep,-.035).position.z=.04;
for(const s of[-1,1])bar(jaw,V(s*.07,-.01,.12),V(s*.085,.065,.145),.018,0,claw);
for(const [x,l] of[[-.05,.16],[0,.23],[.05,.14]])hang2(jaw,x,-.06,.11,l);
for(const s of[-1,1]){
  const side=s<0?'R':'L';
  const sh=J('shoulder'+side,chest,s*.31,.18,.04);hex(sh,.1,.12,.12,moss);bar(sh,V(0,0,0),V(s*.05,-.3,0),.085,.065,mud);
  const el=J('elbow'+side,sh,s*.05,-.3,0);bar(el,V(0,0,0),V(0,-.3,0),.07,.1,deep);hang2(el,s*.08,-.08,0,.24);
  const hd=J('hand'+side,el,0,-.3,0);hex(hd,.09,.08,.09,mud,-.02);
  for(const x of[-.055,0,.055])bar(hd,V(x,-.05,.03),V(x*1.4,-.19,.09),.022,0,claw);
  const th=J('thigh'+side,hips,s*.13,-.05,0);bar(th,V(0,0,0),V(0,-.25,0),.11,.08,mud);
  const sn=J('shin'+side,th,0,-.25,0);bar(sn,V(0,0,0),V(0,-.24,0),.08,.11,deep);
  const ft=J('foot'+side,sn,0,-.24,0);hex(ft,.11,.15,.07,deep,-.025,1,1.3).position.z=.05;
}
const shadow=new T.Object3D();

let mode="idle";
const rx=(name,v)=>B[name].rotation.x=v;
let last=0;
function tick(t){
  const dt=Math.min(t-last,.1);last=t;
  for(const k in B)if(k!='root')B[k].rotation.set(0,0,0);
  hips.position.y=.6;
  spine.rotation.x=.18;chest.rotation.x=.14+Math.sin(t*1.6)*.04;
  head.rotation.set(-.25+Math.sin(t*1.1)*.05,Math.sin(t*.5)*.35,0);jaw.rotation.x=.12+Math.max(0,Math.sin(t*1.6))*.14;
  for(const s of['L','R']){rx('shoulder'+s,-.3);rx('elbow'+s,-.35)}
  B.shoulderL.rotation.z=.1;B.shoulderR.rotation.z=-.1;
  const sway=mode=='idle'?.08:.3;
  vines.forEach((v,i)=>v.rotation.set(Math.sin(t*(mode=='idle'?1.7:5)+i)*sway,0,Math.cos(t*2+i*1.7)*sway*.6));
  if(mode=='walk'){
    const a=t*3.8,s=Math.sin(a);
    hips.position.y=.59+Math.abs(Math.cos(a))*.03;hips.rotation.z=s*.09;chest.rotation.y=-s*.15;
    rx('thighL',-s*.45);rx('thighR',s*.45);
    rx('shinL',Math.max(0,Math.cos(a))*.7);rx('shinR',Math.max(0,-Math.cos(a))*.7);
    rx('shoulderL',-.3+s*.45);rx('shoulderR',-.3-s*.45);
  }else if(mode=='atk'){
    const p=(t%1.8)/1.8;
    // Golpe DIAGONAL com os dois braços: do alto à direita até embaixo à esquerda
    const arm=key(p,[[0,-.3],[.4,-2.7],[.52,-.9],[.74,-.9],[1,-.3]]);
    const lat=key(p,[[0,0],[.4,-.95],[.52,.8],[.74,.8],[1,0]]);
    for(const k of['L','R']){rx('shoulder'+k,arm);rx('elbow'+k,key(p,[[0,-.35],[.4,-.6],[.52,-.1],[.74,-.1],[1,-.35]]));B['shoulder'+k].rotation.z=lat}
    spine.rotation.x=key(p,[[0,.18],[.4,-.2],[.52,.55],[.74,.55],[1,.18]]);
    spine.rotation.y=key(p,[[0,0],[.4,-.4],[.52,.5],[.74,.5],[1,0]]);
    jaw.rotation.x=key(p,[[0,.12],[.4,.65],[.65,.5],[1,.12]]);
    hips.position.y=key(p,[[0,.6],[.4,.61],[.52,.53],[.74,.53],[1,.6]]);
    const c=Math.acos(Math.min(1,(hips.position.y-.11)/.49));
    for(const k of['L','R']){rx('thigh'+k,-c);rx('shin'+k,2*c);rx('foot'+k,-c)}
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

export const criar_troll: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial({map:tex(fn,rep),flatShading:true,shininess:0,specular:0});cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const tone=(r,g,b,a,rep)=>M(()=>{let v=n(a);if(rnd()<.05)v-=26;if(rnd()<.025)v+=20;return[r+v,g+v,b+v*.6]},rep);
const skin=tone(84,134,52,11),dark=tone(54,94,38,10),belly=tone(130,160,78,9);
const leather=tone(104,68,40,13),bone=tone(226,216,180,8),iron=tone(124,128,134,16),black=tone(18,16,10,4);
const wood=M((x,y)=>{const v=n(9)+Math.sin(x*1.3+Math.sin(y*.4)*1.5)*11;return[122+v,84+v*.8,48+v*.5]});
const eye=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0xffb21a});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})();

// ---------- helpers (tudo hexagonal) ----------
const scene=new T.Group();const B={};
const V=(x,y,z)=>new T.Vector3(x,y,z);
function bar(p,a,b,ra,rb,m){const d=b.clone().sub(a),q=new T.Mesh(new T.CylinderGeometry(rb,ra,d.length(),6),m);
  q.position.copy(a).addScaledVector(d,.5);q.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());p.add(q);return q}
function J(name,parent,x,y,z){
  const g=new T.Group();g.name=name;g.position.set(x||0,y||0,z||0);parent.add(g);B[name]=g;
  return g;
}

// ---------- esqueleto ----------
const root=J('root',scene);root.scale.setScalar(1.3);
const hips=J('hips',root,0,.62,0);
bar(hips,V(0,-.1,0),V(0,.11,0),.21,.24,dark);
bar(hips,V(0,.02,0),V(0,.1,0),.26,.26,leather);
bar(hips,V(0,.06,.23),V(0,-.26,.27),.12,.08,leather).scale.z=.35;
bar(hips,V(0,.06,-.23),V(0,-.26,-.27),.12,.08,leather).scale.z=.35;
bar(hips,V(0,.06,.26),V(0,.06,.29),.06,.05,bone);
const spine=J('spine',hips,0,.08,0);
bar(spine,V(0,0,0),V(0,.28,.06),.23,.31,skin);
bar(spine,V(0,0,.09),V(0,.26,.14),.17,.2,belly);
const chest=J('chest',spine,0,.26,.06);
bar(chest,V(0,-.02,0),V(0,.26,.08),.31,.42,skin);
bar(chest,V(0,.26,.08),V(0,.47,.14),.42,.26,skin);
for(const s of[-1,1])bar(chest,V(s*.17,.14,.3),V(s*.19,.2,.43),.17,.11,belly).scale.y=.7;
// cabeça enterrada direto no peito: sem pescoço
const head=J('head',chest,0,.27,.43);
bar(head,V(0,-.07,0),V(0,.13,0),.18,.17,skin);
bar(head,V(0,.1,0),V(0,.2,0),.17,.09,skin);
for(const s of[-1,1])bar(head,V(s*.15,.135,.125),V(s*.025,.07,.155),.04,.045,dark);
bar(head,V(0,.05,.13),V(0,-.01,.22),.045,.065,dark);
for(const s of[-1,1]){
  bar(head,V(s*.07,.045,.13),V(s*.07,.045,.17),.035,.028,black);
  bar(head,V(s*.07,.045,.168),V(s*.07,.045,.18),.017,.013,eye);
  const ear=J('ear'+(s<0?'R':'L'),head,s*.16,.04,0);bar(ear,V(0,0,0),V(s*.19,.07,-.05),.06,0,skin).scale.z=.5;
}
const jaw=J('jaw',head,0,-.06,.02);
bar(jaw,V(0,-.09,.05),V(0,0,.05),.13,.18,dark);
for(const s of[-1,1])bar(jaw,V(s*.085,-.02,.18),V(s*.11,.11,.22),.03,0,bone);

// braços enormes e pernas curtas
for(const s of[-1,1]){
  const side=s<0?'R':'L';
  const sh=J('shoulder'+side,chest,s*.46,.24,.03);
  bar(sh,V(-s*.08,-.04,0),V(s*.05,.1,0),.19,.11,skin);
  bar(sh,V(0,0,0),V(s*.05,-.34,0),.14,.11,skin);
  bar(sh,V(s*.015,-.06,.03),V(s*.035,-.25,.03),.14,.12,skin);
  const el=J('elbow'+side,sh,s*.05,-.34,0);
  bar(el,V(0,.03,0),V(0,-.31,0),.11,.15,skin);
  bar(el,V(0,-.2,0),V(0,-.29,0),.16,.16,leather);
  const hd=J('hand'+side,el,0,-.31,0);
  bar(hd,V(0,.02,0),V(0,-.14,0),.13,.12,dark);
  for(const x of[-.065,0,.065])bar(hd,V(x,-.08,.09),V(x,-.13,.15),.032,.022,skin);
  const th=J('thigh'+side,hips,s*.17,-.05,0);bar(th,V(0,0,0),V(0,-.26,0),.1,.075,skin);
  const sn=J('shin'+side,th,0,-.26,0);bar(sn,V(0,0,0),V(0,-.24,0),.075,.085,skin);
  const ft=J('foot'+side,sn,0,-.24,0);
  bar(ft,V(0,-.07,.05),V(0,0,.05),.19,.13,dark).scale.z=1.15;
  for(const x of[-.08,0,.08])bar(ft,V(x,-.045,.22),V(x*1.2,-.06,.3),.035,0,bone);
}
// porrete
const club=J('club',B.handR,0,-.07,0);
bar(club,V(0,-.14,0),V(0,.4,0),.045,.055,wood);
bar(club,V(0,.34,0),V(0,.78,0),.07,.16,wood);
bar(club,V(0,.78,0),V(0,.84,0),.16,.09,wood);
for(const y of[.54,.73])bar(club,V(0,y,0),V(0,y+.035,0),.04+y*.14,.045+y*.14,iron);
for(let k=0;k<6;k++){const a=k*Math.PI/3,y=k%2?.62:.69,c=Math.cos(a),s=Math.sin(a);
  bar(club,V(c*.11,y,s*.11),V(c*.22,y,s*.22),.03,0,iron)}
bar(club,V(0,-.17,0),V(0,-.13,0),.065,.065,leather);

// ---------- animação ----------
let mode='idle';
const rx=(name,v)=>B[name].rotation.x=v;
function tick(t){
  for(const k in B)if(k!='root')B[k].rotation.set(0,0,0);
  const b=Math.sin(t*1.6);
  hips.position.y=.62;
  rx('spine',.2);rx('chest',.26+b*.03);
  head.rotation.set(-.3,Math.sin(t*.5)*.25,0);rx('jaw',.08+Math.max(0,b)*.1);
  B.shoulderL.rotation.set(-.3,0,.18);B.shoulderR.rotation.set(-.3,0,-.18);
  rx('elbowL',-.35);rx('elbowR',-.6);rx('club',1.9);
  B.earL.rotation.z=Math.max(0,Math.sin(t*2.7))*.12;B.earR.rotation.z=-B.earL.rotation.z;
  if(mode=='walk'){
    const a=t*3.6,s=Math.sin(a);
    hips.position.y=.6+Math.abs(Math.cos(a))*.04;hips.rotation.z=s*.09;B.chest.rotation.y=-s*.14;
    rx('thighL',-s*.45);rx('thighR',s*.45);
    rx('shinL',Math.max(0,Math.cos(a))*.7);rx('shinR',Math.max(0,-Math.cos(a))*.7);
    rx('shoulderL',-.3+s*.45);rx('shoulderR',-.3-s*.15);
  }else if(mode=='atk'){
    // Golpe DIAGONAL: o porrete sobe para o alto à direita e desce varrendo até embaixo à esquerda
    const p=(t%2)/2,k=(a,c,d)=>key(p,[[0,a],[.4,c],[.52,d],[.74,d],[1,a]]);
    rx('shoulderR',k(-.3,-2.7,-.7));rx('elbowR',k(-.6,-.7,-.1));
    B.shoulderR.rotation.z=k(-.18,-1.05,.85);
    B.shoulderR.rotation.y=k(0,-.35,.4);
    rx('shoulderL',k(-.3,-1.2,.3));
    rx('spine',k(.2,-.2,.5));rx('chest',k(.26,0,.25));
    B.spine.rotation.y=k(0,-.35,.4);B.chest.rotation.y=k(0,-.45,.5);
    B.hips.rotation.y=k(0,-.2,.22);
    rx('jaw',k(.08,.6,.45));
    hips.position.y=k(.62,.63,.54);
    const c=Math.acos(Math.min(1,(hips.position.y-.12)/.5));
    for(const s of['L','R']){rx('thigh'+s,-c);rx('shin'+s,2*c);rx('foot'+s,-c)}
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

