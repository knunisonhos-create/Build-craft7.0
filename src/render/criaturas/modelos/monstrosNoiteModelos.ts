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

export const criar_bruxa: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const cloth=(r,g,b,o)=>M((x,y)=>{const v=n(8)+((x+y)%2?4:-4)+(x%9==0?-8:0);return[r+v,g+v,b+v]},6,o);
const robe=cloth(52,38,66),hatM=cloth(38,30,48),cape=cloth(30,26,36,{side:T.DoubleSide}),purple=cloth(110,54,128);
const skin=M((x,y)=>{let v=n(12);if(rnd()<.05)v-=30;return[148+v,164+v,118+v*.7]});
const hair=M((x,y)=>{const v=n(16)+Math.sin(x*1.6)*14;return[168+v,168+v,174+v]});
const wood=M((x,y)=>{const v=n(9)+Math.sin(x*1.3+Math.sin(y*.4)*1.5)*10;return[78+v,54+v*.8,36+v*.5]});
const black=M((x,y)=>[18+n(4),14+n(4),20]);
const gold=M((x,y)=>{const v=n(12);return[190+v,160+v,62]});
const eye=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0xc8ff30});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})();
const magic=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0x5cff7a,transparent:true,opacity:.85});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})();
const stone=M((x,y)=>{const v=n(12);return[66+v,62+v,72+v]},8);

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
const root=J('root',scene);
const hips=J('hips',root,0,.72,0);
bar(hips,V(0,-.66,0),V(0,.06,0),.33,.15,robe);
for(let k=0;k<6;k++){const a=k*Math.PI/3,x=Math.sin(a)*.29,z=Math.cos(a)*.29;bar(hips,V(x,-.6,z),V(x*1.08,-.71,z*1.08),.07,0,robe)}
const spine=J('spine',hips,0,.04,0);
bar(spine,V(0,0,0),V(0,.24,0),.15,.16,robe);hex(spine,.158,.158,.04,gold,.02);
const chest=J('chest',spine,0,.23,0);
bar(chest,V(0,0,0),V(0,.2,.04),.17,.12,robe);
bar(chest,V(0,.02,-.08),V(0,.19,-.1),.12,.11,robe);
const capeJ=J('cape',chest,0,.18,-.16);
bar(capeJ,V(0,0,0),V(0,-.72,-.12),.11,.27,cape).scale.z=.3;
const neck=J('neck',chest,0,.19,.06);hex(neck,.04,.045,.09,skin,.02);bar(neck,V(0,-.02,0),V(0,.04,0),.13,.07,purple);
const head=J('head',neck,0,.06,.02);
bar(head,V(0,0,0),V(0,.2,0),.085,.11,skin);
for(const s of[-1,1]){
  bar(head,V(s*.042,.125,.075),V(s*.044,.126,.1),.022,.02,black);
  bar(head,V(s*.044,.126,.098),V(s*.044,.126,.108),.011,.01,eye);
  bar(head,V(s*.01,.145,.105),V(s*.085,.175,.09),.013,.011,hair);
  for(const [z,l] of[[.04,.3],[-.03,.36]])bar(head,V(s*.1,.18,z),V(s*.15,.18-l,z-.01),.04,0,hair);
}
bar(head,V(0,.11,.08),V(0,.085,.19),.03,.022,skin);bar(head,V(0,.085,.19),V(0,.03,.215),.022,.004,skin);
hex(head,.012,.012,.012,black,.095).position.set(.018,.095,.17);
bar(head,V(-.04,.045,.085),V(.04,.045,.085),.01,.01,black);
bar(head,V(0,.015,.06),V(0,-.035,.14),.038,.008,skin);
bar(head,V(0,.02,-.08),V(0,-.14,-.1),.08,.02,hair);
// chapéu
const hat=J('hat',head,0,.19,0);
hex(hat,.25,.26,.022,hatM,0);hex(hat,.12,.128,.04,purple,.03);hex(hat,.035,.035,.04,gold,.03).position.z=.11;
bar(hat,V(0,.04,0),V(0,.24,-.02),.12,.065,hatM);bar(hat,V(0,.24,-.02),V(.03,.37,-.1),.065,.03,hatM);bar(hat,V(.03,.37,-.1),V(.08,.38,-.21),.03,0,hatM);
for(const s of[-1,1]){
  const side=s<0?'R':'L';
  const sh=J('shoulder'+side,chest,s*.17,.13,.02);bar(sh,V(0,.02,0),V(s*.01,-.21,0),.065,.055,robe);
  const el=J('elbow'+side,sh,s*.01,-.21,0);bar(el,V(0,0,0),V(0,-.19,0),.05,.085,robe);
  const hd=J('hand'+side,el,0,-.2,0);hex(hd,.03,.028,.06,skin,-.02);
  for(const x of[-.022,0,.022])bar(hd,V(x,-.04,.01),V(x*1.5,-.12,.035),.01,0,skin);
}
// cajado
const staff=J('staff',B.handR,0,-.03,.02);
bar(staff,V(0,-.6,0),V(.015,.1,0),.018,.023,wood);bar(staff,V(.015,.1,0),V(-.01,.5,0),.023,.028,wood);
for(const s of[-1,1])bar(staff,V(-.01,.48,0),V(s*.085,.63,0),.022,0,wood);
const orb=J('orb',staff,-.01,.61,0);hex(orb,.03,.055,.05,magic,.025);hex(orb,.055,.03,.05,magic,-.025);
const sparks=[];for(let i=0;i<8;i++){const q=hex(orb,.012,.012,.024,magic);sparks.push(q)}
const shadow=new T.Object3D();

let mode="idle";
const rx=(name,v)=>B[name].rotation.x=v;
function tick(t){
  for(const k in B)if(k!='root')B[k].rotation.set(0,0,0);
  hips.position.y=.72;
  spine.rotation.x=.22;chest.rotation.x=.2+Math.sin(t*1.5)*.025;
  head.rotation.set(-.3,Math.sin(t*.55)*.35,Math.sin(t*.9)*.06);
  rx('shoulderL',-.35);rx('elbowL',-.8+Math.sin(t*3)*.06);rx('shoulderR',-.4);rx('elbowR',-.7);
  B.shoulderL.rotation.z=.12;B.shoulderR.rotation.z=-.2;
  rx('cape',.05+Math.sin(t*1.5)*.03);
  let power=0;
  if(mode=='walk'){
    const a=t*4.5;
    hips.position.y=.72+Math.abs(Math.cos(a))*.02;hips.rotation.z=Math.sin(a)*.05;chest.rotation.y=Math.sin(a)*.08;
    rx('cape',.25+Math.abs(Math.sin(a))*.1);rx('shoulderL',-.35+Math.sin(a)*.35);rx('shoulderR',-.4-Math.sin(a)*.1);
  }else if(mode=='atk'){
    const p=(t%2)/2;
    power=key(p,[[0,0],[.45,1],[.75,1],[1,0]]);
    rx('shoulderR',-.4-power*1.1);rx('elbowR',-.7+power*.4);
    rx('shoulderL',-.35-power*1.5);rx('elbowL',-.8+power*.6);
    spine.rotation.x=key(p,[[0,.22],[.45,-.05],[.58,.35],[.75,.32],[1,.22]]);
  }
  // mantém o cajado quase em pé
  rx('staff',-(spine.rotation.x+chest.rotation.x+B.shoulderR.rotation.x+B.elbowR.rotation.x)+power*.35);
  orb.scale.setScalar(1+Math.sin(t*4)*.08+power*.8);orb.rotation.y=t*2;
  sparks.forEach((q,i)=>{const g=t*(2+power*4)+i*.785,r=.09+power*.07;q.position.set(Math.cos(g)*r,Math.sin(g*1.7+i)*.07,Math.sin(g)*r)});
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

export const criar_esqueleto: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const bone=M((x,y)=>{let v=n(12);if(rnd()<.05)v-=45;if(y%13==0)v-=20;return[208+v,200+v,166+v*.8]},3);
const rot=M((x,y)=>{const v=n(18);if(rnd()<.08)return[110+v,40,38];return[92+v,116+v,70+v*.6]});
const rag=M((x,y)=>{const v=n(10)+((x+y)%2?5:-5);return[70+v,54+v,46+v]},6,{side:T.DoubleSide});
const rust=M((x,y)=>{const v=n(12);if(rnd()<.16)return[138+v,78+v*.6,40];return[118+v,120+v,124+v]});
const blade=M((x,y)=>{const v=n(9);if(rnd()<.07)return[128+v,80,48];return[182+v,188+v,196+v]});
const leather=M((x,y)=>{const v=n(10);return[80+v,52+v*.7,30]});
const black=M((x,y)=>[18+n(4),16+n(4),14]);
const glow=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0x8dff5a});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})();
const stone=M((x,y)=>{const v=n(14);if(rnd()<.06)return[96+v,112+v,64];return[92+v,82+v,70+v]},8);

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
const root=J('root',scene);
const hips=J('hips',root,0,.85,0);
hex(hips,.14,.09,.11,bone,0,1,.65);
hex(hips,.145,.15,.05,leather,.04,1,.7);
for(const [x,z,h,w] of[[0,.1,.26,.08],[0,-.1,.32,.09],[-.11,.06,.18,.05]]){const q=hex(hips,w*.8,w,h,rag,-h/2,1,.15);q.position.x=x;q.position.z=z}
const spine=J('spine',hips,0,.06,0);
for(let k=0;k<7;k++)hex(spine,.035,.04,.045,bone,.02+k*.06).position.z=-.05;
const chest=J('chest',spine,0,.34,0);
// costelas
[[.04,.17],[-.03,.165],[-.1,.15],[-.17,.125]].forEach(([y,w])=>{
  for(const s of[-1,1]){const a=V(s*.02,y,-.07),b=V(s*w,y-.02,-.04),c=V(s*w*.9,y-.05,.07),d=V(s*.02,y-.05,.11);
    bar(chest,a,b,.018,.016,bone);bar(chest,b,c,.016,.015,bone);bar(chest,c,d,.015,.013,bone)}
});
bar(chest,V(0,.02,.11),V(0,-.2,.11),.024,.014,bone);
bar(chest,V(-.19,.07,0),V(.19,.07,0),.022,.022,bone);
const neck=J('neck',chest,0,.04,0);hex(neck,.032,.038,.13,bone,.06);
const head=J('head',neck,0,.1,0);
hex(head,.115,.095,.18,bone,.14,1,.95);
for(const s of[-1,1]){
  bar(head,V(s*.045,.14,.07),V(s*.045,.14,.093),.033,.033,black);
  bar(head,V(s*.045,.14,.09),V(s*.045,.14,.099),.012,.012,glow);
}
bar(head,V(0,.095,.085),V(0,.095,.096),.018,.008,black);
bar(head,V(-.075,.19,.08),V(-.1,.09,.06),.028,.018,rot);
const jaw=J('jaw',head,0,.06,0);
hex(jaw,.08,.06,.045,bone,-.035,1,.8).position.z=.035;
for(let k=-2;k<=2;k++){bar(head,V(k*.022,.055,.087),V(k*.022,.03,.087),.008,.006,bone)}
// elmo
hex(head,.135,.137,.035,rust,.195);
hex(head,.095,.132,.07,rust,.245);
hex(head,0,.095,.07,rust,.315);
bar(head,V(0,.2,.12),V(0,.11,.113),.018,.011,rust);
for(const s of[-1,1])bar(head,V(s*.12,.19,0),V(s*.115,.07,.02),.04,.022,rust);
// braços (o lado direito do personagem fica em x negativo)
for(const s of[-1,1]){
  const side=s<0?'R':'L';
  const sh=J('shoulder'+side,chest,s*.21,.06,0);hex(sh,.04,.04,.05,bone);hang(sh,.024,.02,.27,bone);
  const el=J('elbow'+side,sh,0,-.27,0);hex(el,.028,.028,.04,bone);
  for(const x of[-.014,.014])bar(el,V(x,0,0),V(x,-.25,0),.014,.012,bone);
  const hd=J('hand'+side,el,0,-.25,0);hex(hd,.036,.03,.06,bone,-.025);
}
hex(B.shoulderL,.05,.085,.08,rust,.015);
hex(B.shoulderR,.045,.035,.16,rot,-.13);
// espada
const tool=J('tool',B.handR,0,-.02,0);
hex(tool,.018,.018,.14,leather,0);
hex(tool,.028,.028,.035,rust,-.085);
bar(tool,V(0,.08,-.09),V(0,.08,.09),.018,.018,rust);
hex(tool,.035,.038,.52,blade,.35,.3,1);
hex(tool,0,.035,.12,blade,.67,.3,1);
// pernas
for(const s of[-1,1]){
  const side=s<0?'R':'L';
  const th=J('thigh'+side,hips,s*.09,-.05,0);hex(th,.042,.042,.05,bone);hang(th,.03,.025,.38,bone);
  const sn=J('shin'+side,th,0,-.38,0);hex(sn,.037,.037,.05,bone);hang(sn,.026,.02,.38,bone);
  if(s>0)hex(sn,.04,.035,.15,rot,-.12);
  const ft=J('foot'+side,sn,0,-.38,0);
  bar(ft,V(0,-.005,-.03),V(0,-.02,.14),.035,.022,bone);
}
const shadow=new T.Object3D();

let mode="idle";
const rx=(name,v)=>B[name].rotation.x=v;
function tick(t){
  for(const k in B)if(k!='root')B[k].rotation.set(0,0,0);
  hips.position.y=.85;
  spine.rotation.x=.12;chest.rotation.x=.05+Math.sin(t*1.8)*.03;
  head.rotation.set(0,Math.sin(t*.6)*.3,.18+Math.sin(t*1.3)*.05);
  jaw.rotation.x=.08+Math.max(0,Math.sin(t*2.3))*.2;
  B.shoulderL.rotation.z=.14;B.shoulderR.rotation.z=-.14;
  rx('shoulderL',.05);rx('elbowL',-.2);rx('shoulderR',-.35);rx('elbowR',-.9);rx('tool',2.1);
  if(mode=='walk'){
    const a=t*3.5,s=Math.sin(a);
    hips.position.y=.84+Math.abs(Math.cos(a))*.025;hips.rotation.z=s*.07;spine.rotation.x=.22;
    rx('thighL',-s*.45);rx('thighR',s*.3);
    rx('shinL',Math.max(0,Math.cos(a))*.7);rx('shinR',Math.max(0,-Math.cos(a))*.3);
    rx('shoulderL',-1.35+s*.12);rx('elbowL',-.15);
  }else if(mode=='atk'){
    const p=(t%1.6)/1.6;
    rx('shoulderR',key(p,[[0,-.35],[.4,-2.6],[.52,-.9],[.72,-.9],[1,-.35]]));
    rx('elbowR',key(p,[[0,-.9],[.4,-.5],[.52,-.2],[.72,-.2],[1,-.9]]));
    rx('tool',key(p,[[0,2.1],[.4,1.57],[.52,2.4],[.72,2.4],[1,2.1]]));
    spine.rotation.set(key(p,[[0,.12],[.4,-.1],[.52,.4],[.72,.4],[1,.12]]),key(p,[[0,0],[.4,-.4],[.52,.35],[.72,.3],[1,0]]),0);
    jaw.rotation.x=key(p,[[0,.1],[.4,.5],[.6,.45],[1,.1]]);
    rx('shoulderL',-.9);rx('elbowL',-.4);
    rx('thighL',-.35);rx('thighR',.3);rx('shinL',.3);rx('shinR',.1);hips.position.y=.83;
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

export const criar_gosma: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const shiny={shininess:45,specular:0x55506a};
const goo=M((x,y)=>{const q=Math.sin(x*.39+Math.sin(y*.39)*2)*Math.sin(y*.39),v=n(6);return q>.55?[46+v,38+v,62+v]:[17+v,15+v,23+v]},3,shiny);
const flesh=M((x,y)=>{const v=n(10);return[92+v,8,20+v*.5]});
const fang=M((x,y)=>{const v=n(8);return[224+v,218+v,198+v]});
const eye=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0xff1420});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})();
const stone=M((x,y)=>{const v=n(12);return[98+v,94+v,100+v]},8);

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
const root=J('root',scene);
// poça derretida e pingos espalhados
const pool=J('pool',root,0,0,0);
hex(pool,.5,.62,.05,goo,.028);
for(let k=0;k<11;k++){const a=k*.571+n(.2),d=.52+rnd()*.22,r=.07+rnd()*.09;hex(pool,r*.6,r,.035,goo,.02).position.set(Math.sin(a)*d,.02,Math.cos(a)*d)}
const body=J('body',root,0,0,0);
const lathe=pts=>new T.Mesh(new T.LatheGeometry(pts.map(p=>new T.Vector2(...p)),6,Math.PI/6),goo);
body.add(lathe([[.001,.01],[.48,.02],[.36,.12],[.3,.27],[.33,.44],[.3,.58]]));
const topo=J('head',body,0,.55,0);
topo.add(lathe([[.3,.02],[.29,.1],[.19,.22],[.001,.27]]));
// olhos vermelhos inclinados
for(const s of[-1,1]){
  bar(topo,V(s*.045,.055,.26),V(s*.17,.135,.215),.028,.006,eye);
  bar(topo,V(s*.02,.1,.25),V(s*.2,.19,.18),.035,.015,goo);
}
// boca: fundo vermelho escuro, dentes de cima e mandíbula móvel
hex(topo,.17,.17,.11,flesh,-.09,1,.3).position.z=.245;
for(let i=-3;i<=3;i++){const x=i*.048,l=Math.abs(i)==2?.1:.055;bar(topo,V(x,-.025,.29),V(x*1.02,-.025-l,.305),.019,0,fang)}
const jaw=J('jaw',topo,0,-.13,.14);
bar(jaw,V(0,-.02,0),V(0,-.035,.16),.15,.19,goo).scale.z=.4;
for(let i=-3;i<=3;i++){const x=i*.046,l=Math.abs(i)==1?.085:.05;bar(jaw,V(x,-.01,.17),V(x,-.01+l,.175),.017,0,fang)}
// gosma escorrendo
const drips=[[-.3,.5,.12,.2],[.31,.46,.1,.26],[-.18,.3,.27,.15],[.2,.27,.28,.12],[-.28,.66,-.08,.18],[.24,.7,-.14,.22],[0,.45,-.32,.24]].map(([x,y,z,l])=>{
  const g=new T.Group();g.position.set(x,y,z);body.add(g);bar(g,V(0,.03,0),V(0,-l,0),.04,.012,goo);hex(g,.012,.028,.045,goo,-l-.015);return g});
// tentáculos
const tents=[[.27,.45,0,1.4,.9],[-.27,.45,0,-1.4,.9],[.18,.62,-.15,2.5,.45],[-.18,.62,-.15,-2.5,.45],[.3,.18,.08,.9,1.3],[-.3,.18,.08,-.9,1.3]].map(([x,y,z,yaw,pitch],i)=>{
  const base=J('tent'+i,body,x,y,z);base.rotation.order='YXZ';const segs=[base];let p=base;
  for(let k=0;k<7;k++){bar(p,V(0,0,0),V(0,.11,0),.06-k*.0078,.06-(k+1)*.0078,goo);if(k<6){p=J('tent'+i+'_'+(k+1),p,0,.11,0);segs.push(p)}}
  return{base,segs,yaw,pitch,i}});
const shadow=new T.Object3D();

let mode="idle";
function tick(t){
  const atk=mode=='atk',p=(t%1.8)/1.8;
  const hit=atk?key(p,[[0,0],[.35,-1],[.52,1],[.72,.9],[1,0]]):0;
  const s=1+Math.sin(t*2.2)*.05;body.scale.set(1/Math.sqrt(s),s,1/Math.sqrt(s));
  body.position.set(0,0,0);body.rotation.set(0,0,Math.sin(t*1.3)*.04);
  topo.rotation.set(Math.sin(t*1.7)*.05,Math.sin(t*.7)*.2,0);
  jaw.rotation.x=.16+Math.sin(t*3)*.06;pool.position.z=0;
  drips.forEach((d,i)=>d.scale.y=.75+((t*.35+i*.37)%1)*.55);
  for(const q of tents){
    q.base.rotation.set(q.pitch,q.yaw,0);
    q.segs.forEach((g,k)=>{if(k){g.rotation.x=.1+Math.sin(t*2.4-k*.8+q.i)*.2;g.rotation.z=Math.cos(t*1.8-k*.7+q.i*2)*.18}});
  }
  if(mode=='walk'){
    const a=t*3.5,w=Math.sin(a);
    body.scale.set(1-w*.06,1+w*.1,1+w*.12);body.position.z=w*.08;body.rotation.x=.12+w*.08;pool.position.z=Math.sin(a-.9)*.05;
    for(const q of tents){q.base.rotation.x=q.pitch+Math.sin(a+q.i*2)*.45;q.base.rotation.y=q.yaw+Math.cos(a+q.i*2)*.3}
  }else if(atk){
    body.position.z=hit*.18;body.rotation.x=hit*.3;
    jaw.rotation.x=key(p,[[0,.16],[.35,.9],[.52,1.05],[.62,.05],[.75,.5],[1,.16]]);
    const f=Math.max(0,hit),back=Math.max(0,-hit);
    for(const q of tents){
      // todos os tentáculos recuam e depois chicoteiam para a frente
      q.base.rotation.y=q.yaw*(1-f*.75);q.base.rotation.x=q.pitch+f*(1.45-q.pitch)-back*.5;
      q.segs.forEach((g,k)=>{if(k){g.rotation.x=g.rotation.x*(1-f)+back*.3;g.rotation.z*=1-f*.8}});
      q.base.scale.y=1+f*.45;
    }
  }
  if(!atk)for(const q of tents)q.base.scale.y=1;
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

export const criar_ladra: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const skin=M((x,y)=>{let v=n(10);if(rnd()<.04)v-=22;if(rnd()<.03)v+=14;return[214+v,160+v,122+v*.9]});
const hair=M((x,y)=>{const v=n(14)+Math.sin(x*1.2)*8;return[44+v,32+v*.8,36+v*.6]});
const shirt=M((x,y)=>{const w=((x>>1)+(y>>1))%2?6:-6;const v=n(8)+w;return[84+v,90+v,82+v*.9]});
const vest=M((x,y)=>{const v=n(10)+(y%8==0?-14:0);return[78+v,52+v*.8,36+v*.6]});
const cloak=M((x,y)=>{const w=((x>>1)+(y>>1))%2?5:-5;const v=n(8)+w;return[62+v,44+v,64+v]});
const bandana=M((x,y)=>{const w=((x>>2)+(y>>2))%2?10:-10;const v=n(8)+w;return[170+v,40+v*.5,46+v*.5]});
const pants=M((x,y)=>{const w=(x+y)%2?5:-5;const v=n(8)+w;return[56+v,52+v,64+v]});
const boot=M((x,y)=>{const v=n(10);if(y%8==0)return[30,22,16];return[58+v,40+v*.8,28+v*.6]});
const belt=M((x,y)=>{const v=n(10);if(x>12&&x<20&&y>8&&y<24)return[220+v,184+v,70];return[54+v,36+v*.7,24]});
const wood=M((x,y)=>{const g=Math.sin(x*1.3+Math.sin(y*.4)*1.5)*10,v=n(9)+g;return[104+v,70+v*.8,42+v*.5]});
const steel=M((x,y)=>{const v=n(10)+(y%7==0?-8:0);if(rnd()<.03)return[220,226,236];return[170+v,176+v,188+v]});
const scar=M((x,y)=>[150+n(6),62+n(6),70+n(6)]);
const eyeSide=M((x,y)=>[236+n(6),232+n(6),224]);
const eyeCap=M((x,y)=>{const dx=x-16,dy=y-16,q=dx*dx+dy*dy;if(q<18)return[12,10,8];if(q<80)return[60+n(8),132+n(8),84+n(8)];return[240+n(6),236+n(6),228+n(6)]},1);
const stone=M((x,y)=>{const v=n(12);const l=(y%11==0||(x+(Math.floor(y/11)%2)*8)%16==0)?-30:0;return[118+v+l,116+v+l,112+v+l]},8);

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
const V=(x,y,z)=>new T.Vector3(x,y,z);
function bar(p,a,b,ra,rb,m){const d=b.clone().sub(a),q=new T.Mesh(new T.CylinderGeometry(rb,ra,d.length(),6),m);
  q.position.copy(a).addScaledVector(d,.5);q.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());p.add(q);return q}

// ---------- esqueleto ----------
const root=J('root',scene);root.scale.setScalar(.95);
const hips=J('hips',root,0,.85,0);
hex(hips,.15,.16,.14,pants,0,1,.85);
hex(hips,.175,.2,.14,vest,-.07,1,.82);
// bolsa de moedas e bainha do punhal no cinto
hex(hips,.045,.055,.09,vest,-.12,1,1).position.set(.17,-.12,.04);
hex(hips,.012,.016,.07,belt,-.07,1,1).position.set(.17,-.04,.04);
{const b=hex(hips,.02,.02,.22,wood,0);b.position.set(-.17,-.12,.02);b.rotation.z=.15}
const spine=J('spine',hips,0,.06,0);
{const g=new T.CylinderGeometry(.15,.125,.42,6);g.rotateY(Math.PI/6);const m=new T.Mesh(g,shirt);m.position.y=.21;m.scale.set(1,1,.8);spine.add(m)}
hex(spine,.158,.133,.3,vest,.17,1,.84);
hex(spine,.14,.14,.05,belt,.02,1,.82);
const chest=J('chest',spine,0,.34,0);
const neck=J('neck',chest,0,.04,0);hex(neck,.045,.05,.11,skin,.05);hex(neck,.1,.12,.07,cloak,0,1,.9);
const head=J('head',neck,0,.1,0);
hex(head,.115,.105,.24,skin,.12,1,.95);
for(const s of[-1,1]){
  const g=new T.CylinderGeometry(.027,.027,.012,6);g.rotateX(Math.PI/2);
  const e=new T.Mesh(g,[eyeSide,eyeCap,eyeSide]);e.position.set(s*.045,.14,.094);head.add(e);
  // sobrancelhas franzidas, mais baixas por dentro
  const bg=new T.CylinderGeometry(.01,.01,.06,6);bg.rotateZ(Math.PI/2);
  const b=new T.Mesh(bg,hair);b.position.set(s*.048,.172,.097);b.rotation.z=s*.4;head.add(b);
}
bar(head,V(.052,.205,.097),V(.07,.108,.094),.006,.006,scar); // cicatriz no olho esquerdo
bar(head,V(.062,.19,.097),V(.082,.15,.096),.006,.006,scar);
// bandana vermelha cobrindo nariz e boca, com nó atrás
hex(head,.122,.116,.115,bandana,.06,1,1.0);
bar(head,V(0,.085,.09),V(0,.115,.12),.03,.012,bandana);
bar(head,V(0,.07,-.1),V(.05,.02,-.2),.022,0,bandana);bar(head,V(0,.07,-.1),V(-.05,.0,-.19),.022,0,bandana);
const jaw=J('jaw',head,0,.02,.02);
for(const s of[-1,1]){
  const side=s<0?'L':'R',ear=J('ear'+side,head,s*.112,.12,0);
  const m=hex(ear,.03,.03,.02,skin,0,1,1.3);m.rotation.z=Math.PI/2;
  hex(ear,.012,.012,.012,belt,-.03).rotation.z=0; // argola dourada
}
// capuz: topo, fundo caído nas costas e ponta para trás
hex(head,.135,.13,.14,cloak,.26,1.06,1.06).position.z=-.02;
hex(head,.135,.13,.28,cloak,.09,1.0,.55).position.z=-.085;
bar(head,V(0,.3,-.06),V(0,.22,-.22),.09,0,cloak);
// braços: manga, braçadeira de couro e luva sem dedos
for(const s of[-1,1]){
  const side=s<0?'L':'R';
  const sh=J('shoulder'+side,chest,s*.185,.06,0);hang(sh,.05,.046,.27,shirt);
  const el=J('elbow'+side,sh,0,-.27,0);hang(el,.044,.038,.25,shirt);hex(el,.05,.046,.13,vest,-.14);
  const hd=J('hand'+side,el,0,-.25,0);hex(hd,.04,.04,.08,vest,-.02);
}
// punhal na mão direita
const tool=J('tool',B.handR,0,0,0);tool.rotation.x=Math.PI/2;
hex(tool,.014,.015,.1,wood,0);
hex(tool,.034,.034,.014,steel,.06);
hex(tool,.018,.018,.016,belt,-.055);
hex(tool,.003,.02,.26,steel,.2,1,.45);
// pernas: calça, bota alta e canos dobrados
for(const s of[-1,1]){
  const side=s<0?'L':'R';
  const th=J('thigh'+side,hips,s*.09,-.05,0);hang(th,.068,.055,.38,pants);
  const sn=J('shin'+side,th,0,-.38,0);hang(sn,.055,.042,.38,pants);hex(sn,.058,.056,.21,boot,-.275);hex(sn,.07,.068,.05,boot,-.18);
  const ft=J('foot'+side,sn,0,-.38,0);
  const g=new T.CylinderGeometry(.04,.065,.2,6);g.rotateX(Math.PI/2);
  const f=new T.Mesh(g,boot);f.position.set(0,0,.06);f.scale.y=.6;ft.add(f);
}
const shadow=new T.Object3D();

let mode="idle";
// postura de repouso: agachada, pronta para o golpe; a mão direita segura o punhal na frente
function rest(){
  hips.position.y=.82;hips.rotation.set(0,0,0);spine.rotation.set(0,0,0);chest.rotation.set(.14,0,0);
  head.rotation.set(0,0,0);jaw.rotation.x=0;
  for(const s of['L','R']){
    B['thigh'+s].rotation.set(s=='L'?-.28:.2,0,0);B['shin'+s].rotation.set(s=='L'?.45:.35,0,0);
    B['shoulder'+s].rotation.set(0,0,s=='L'?-.14:.14);B['elbow'+s].rotation.set(0,0,0);
    B['ear'+s].rotation.z=0;
  }
  B.shoulderL.rotation.x=-.2;B.elbowL.rotation.x=-.5;
  B.shoulderR.rotation.x=-.5;B.elbowR.rotation.x=-1.1;
}
function tick(t){
  rest();
  const b=Math.sin(t*2.2);
  chest.rotation.x+=b*.025;head.rotation.y=Math.sin(t*.7)*.35;
  B.shoulderR.rotation.x+=Math.sin(t*1.8)*.05;
  if(mode=='walk'){
    const a=t*6,s=Math.sin(a);
    hips.position.y=.84+Math.abs(Math.cos(a))*.03;hips.rotation.y=s*.12;hips.rotation.z=Math.cos(a)*.04;
    chest.rotation.y=-s*.12;chest.rotation.x=.2;
    B.thighL.rotation.x=-s*.65;B.thighR.rotation.x=s*.65;
    B.shinL.rotation.x=Math.max(0,Math.cos(a))*.9;B.shinR.rotation.x=Math.max(0,-Math.cos(a))*.9;
    B.shoulderL.rotation.x=-.1+s*.55;
    head.rotation.z=Math.cos(a)*.05;
  }else if(mode=='atk'){
    const p=(t%1.2)/1.2;
    B.shoulderR.rotation.x=key(p,[[0,-.5],[.2,-.1],[.32,-1.5],[.42,-1.5],[.7,-.5],[1,-.5]]);
    B.elbowR.rotation.x=key(p,[[0,-1.1],[.2,-1.7],[.32,-.1],[.42,-.1],[.7,-1.1],[1,-1.1]]);
    chest.rotation.x=.22;
    spine.rotation.y=key(p,[[0,0],[.2,.4],[.32,-.35],[.42,-.35],[.7,0],[1,0]]);
    B.shoulderL.rotation.x=key(p,[[0,-.2],[.2,-1],[.42,.3],[.7,-.2],[1,-.2]]);
    B.thighL.rotation.x=key(p,[[0,-.28],[.32,-.7],[.7,-.28],[1,-.28]]);B.thighR.rotation.x=.35;B.shinL.rotation.x=.5;B.shinR.rotation.x=.5;
    hips.position.y=key(p,[[0,.82],[.2,.8],[.32,.76],[.7,.82],[1,.82]]);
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

export const criar_lobo: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const tone=(r,g,b)=>M((x,y)=>{let v=n(10)+((x*5+(y>>2))%7==0?-14:0);if(rnd()<.04)v+=20;return[r+v,g+v,b+v]});
const fur=tone(70,72,78),darkFur=tone(44,46,52),light=tone(108,110,116);
const black=M((x,y)=>[16+n(5),14+n(5),16+n(5)]);
const bone=M((x,y)=>{const v=n(8);return[228+v,222+v,200+v]});
const eye=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0xff1a10});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})();
const stone=M((x,y)=>{const v=n(14);if(rnd()<.06)return[90+v,108+v,62];return[112+v,100+v,86+v]},8);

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
const body=J('body',root,0,.6,0);
seg(body,.17,.12,.36,fur,-.24);
seg(body,.21,.17,.34,fur,.1,1,1.1,.01);
seg(body,.13,.21,.14,light,.34,1,1.1,.01);
bar(body,V(0,.03,.3),V(0,.17,.47),.15,.1,fur);
bar(body,V(0,.14,-.05),V(0,.2,.35),.08,.11,darkFur);
const head=J('head',body,0,.17,.46);
seg(head,.1,.135,.2,fur,.06);
seg(head,.05,.085,.2,light,.25,1,.8,-.015);
seg(head,.035,.05,.19,darkFur,.24,1,.7,.03);
bar(head,V(0,0,.34),V(0,0,.385),.038,.026,black);
for(const s of[-1,1]){
  bar(head,V(s*.065,.045,.13),V(s*.092,.048,.17),.022,.018,eye);
  bar(head,V(s*.03,.095,.17),V(s*.12,.085,.13),.022,.018,darkFur);
  bar(head,V(s*.08,-.02,.04),V(s*.19,-.07,-.02),.055,0,light);
  bar(head,V(s*.03,-.05,.31),V(s*.032,-.095,.31),.011,0,bone);
  const ear=J('ear'+(s<0?'R':'L'),head,s*.07,.1,.01);
  bar(ear,V(0,0,0),V(s*.04,.17,-.02),.055,0,darkFur);
}
const jaw=J('jaw',head,0,-.075,.07);
seg(jaw,.035,.075,.25,darkFur,.125,1,.6);
for(const s of[-1,1])bar(jaw,V(s*.022,.015,.22),V(s*.022,.055,.22),.009,0,bone);
// cauda
const tail1=J('tail1',body,0,.05,-.4);bar(tail1,V(0,0,0),V(0,-.07,-.2),.05,.085,fur);
const tail2=J('tail2',tail1,0,-.07,-.2);bar(tail2,V(0,0,0),V(0,-.07,-.17),.085,.06,fur);bar(tail2,V(0,-.07,-.17),V(0,-.12,-.29),.06,0,darkFur);
// pernas
const legs=[];
for(const [N,x,z,front,ph] of[['FL',1,.22,1,0],['FR',-1,.22,1,Math.PI],['BL',1,-.3,0,Math.PI*1.5],['BR',-1,-.3,0,Math.PI*.5]]){
  const hip=J('hip'+N,body,x*.13,-.1,z);bar(hip,V(0,.05,0),V(0,-.23,0),front?.075:.1,.04,fur);
  const knee=J('knee'+N,hip,0,-.23,0);bar(knee,V(0,0,0),V(0,-.22,0),.042,.028,light);
  const foot=J('foot'+N,knee,0,-.22,0);bar(foot,V(0,0,0),V(0,-.06,.025),.032,.052,darkFur);
  legs.push({N,front,ph,hip,knee,foot});
}
const shadow=new T.Object3D();

let mode="idle";
function leg(l,swing,lift){const h=(l.front?.2:-.25)+swing,k=(l.front?-.4:.5)+lift;l.hip.rotation.x=h;l.knee.rotation.x=k;l.foot.rotation.x=-h-k}
function tick(t){
  body.position.set(0,.6+Math.sin(t*2.4)*.004,0);body.rotation.set(0,0,0);
  head.rotation.set(Math.sin(t*1.2)*.04,Math.sin(t*.7)*.3,0);jaw.rotation.x=.08+Math.sin(t*5)*.04;
  tail1.rotation.set(0,Math.sin(t*1.8)*.2,0);tail2.rotation.y=Math.sin(t*1.8-.7)*.2;
  B.earL.rotation.z=Math.max(0,Math.sin(t*2.7))*-.12;B.earR.rotation.z=Math.max(0,Math.sin(t*2.1+2))*.12;
  for(const l of legs)leg(l,0,0);
  if(mode=='walk'){
    const a=t*5.5;
    body.position.y=.597+Math.abs(Math.cos(a))*.012;head.rotation.set(.12+Math.sin(a*2)*.05,0,0);tail1.rotation.set(.15,Math.sin(a)*.2,0);
    for(const l of legs){const w=a+l.ph;leg(l,Math.sin(w)*.35,Math.max(0,-Math.cos(w))*.7)}
  }else if(mode=='atk'){
    const p=(t%1.4)/1.4;
    head.rotation.set(key(p,[[0,.1],[.35,.25],[.5,-.2],[.62,.15],[1,.1]]),0,key(p,[[0,0],[.62,0],[.72,.25],[.82,-.25],[.92,0],[1,0]]));
    jaw.rotation.x=key(p,[[0,.1],[.35,.2],[.52,.75],[.62,0],[1,.1]]);
    body.position.z=key(p,[[0,0],[.35,-.1],[.58,.2],[.75,.18],[1,0]]);
    body.position.y=key(p,[[0,.6],[.35,.55],[.55,.66],[.75,.6],[1,.6]]);
    tail1.rotation.x=.4;
    const run=key(p,[[0,0],[.35,0],[.52,1],[.75,0],[1,0]]),low=key(p,[[0,0],[.35,.45],[.55,0],[1,0]]);
    for(const l of legs){leg(l,(l.front?-.55:.55)*run,low+run*.2);l.hip.rotation.x-=low*.5}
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

export const criar_lobisomem_quad: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const tone=(r,g,b)=>M((x,y)=>{let v=n(12)+((x*5+(y>>2))%7==0?-16:0);if(rnd()<.04)v+=22;return[r+v,g+v,b+v]});
const fur=tone(78,62,52),darkFur=tone(42,34,32),light=tone(122,104,88);
const black=M((x,y)=>[16+n(5),12+n(5),12+n(5)]);
const bone=M((x,y)=>{const v=n(8);return[228+v,220+v,196+v]});
const eye=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0xffc400});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})();
const stone=M((x,y)=>{const v=n(14);if(rnd()<.06)return[70+v,92+v,60];return[92+v,90+v,96+v]},8);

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
const body=J('body',root,0,.73,0);
bar(body,V(0,-.05,-.36),V(0,.02,-.02),.15,.17,fur);
bar(body,V(0,.02,-.04),V(0,.09,.3),.17,.3,fur);
bar(body,V(0,.09,.3),V(0,.1,.45),.3,.17,fur);
bar(body,V(0,-.02,.05),V(0,-.01,.4),.13,.18,light);
for(let k=0;k<9;k++){const z=.44-k*.085,y=k<5?.36-k*.035:.2-(k-4)*.025;bar(body,V(0,y-.07,z),V(0,y+.08,z-.12),.065,0,darkFur)}
const head=J('head',body,0,.14,.52);
bar(head,V(0,-.03,-.12),V(0,0,.03),.14,.13,fur);
seg(head,.11,.135,.18,fur,.08);
seg(head,.058,.095,.2,light,.26,1,.85,-.015);
seg(head,.04,.06,.2,darkFur,.24,1,.65,.035);
bar(head,V(0,0,.35),V(0,0,.395),.042,.028,black);
for(const s of[-1,1]){
  bar(head,V(s*.065,.048,.13),V(s*.094,.05,.175),.021,.017,eye);
  bar(head,V(s*.02,.08,.19),V(s*.13,.1,.13),.03,.022,darkFur);
  bar(head,V(s*.09,-.02,.04),V(s*.23,-.09,-.05),.065,0,fur);
  bar(head,V(s*.038,-.045,.31),V(s*.04,-.12,.315),.015,0,bone);
  const ear=J('ear'+(s<0?'R':'L'),head,s*.085,.1,0);bar(ear,V(0,0,0),V(s*.07,.2,-.06),.062,0,darkFur);
}
const jaw=J('jaw',head,0,-.075,.08);seg(jaw,.045,.085,.25,darkFur,.125,1,.6);
for(const s of[-1,1])bar(jaw,V(s*.03,.015,.22),V(s*.03,.075,.22),.012,0,bone);
const tail1=J('tail1',body,0,0,-.36);bar(tail1,V(0,0,0),V(0,-.08,-.22),.055,.09,fur);
const tail2=J('tail2',tail1,0,-.08,-.22);bar(tail2,V(0,0,0),V(0,-.08,-.18),.09,.065,fur);bar(tail2,V(0,-.08,-.18),V(0,-.14,-.32),.065,0,darkFur);
const legs=[];
for(const [N,s,front,ph] of[['FL',1,1,0],['FR',-1,1,Math.PI],['BL',1,0,Math.PI*1.5],['BR',-1,0,Math.PI*.5]]){
  const u=front?.34:.3,d=front?.32:.3;
  const hip=J('hip'+N,body,s*(front?.27:.17),front?-.01:-.1,front?.3:-.3);
  if(front)hex(hip,.09,.12,.14,fur,0);
  bar(hip,V(0,.04,0),V(0,-u,0),front?.11:.125,.06,fur);
  const knee=J('knee'+N,hip,0,-u,0);bar(knee,V(0,0,0),V(0,-d,0),front?.075:.055,front?.055:.038,darkFur);
  const foot=J('foot'+N,knee,0,-d,0),fy=front?-.07:-.08;
  bar(foot,V(0,.01,0),V(0,fy+.025,.04),.05,.075,darkFur);
  for(const x of[-.045,0,.045])bar(foot,V(x,fy+.025,.08),V(x*1.3,fy,.17),.017,0,bone);
  legs.push({N,s,front,ph,hip,knee,foot});
}
const shadow=new T.Object3D();

let mode="idle";
// ângulos das pernas em relação ao chão: a inclinação do tronco é compensada
function leg(l,swing,lift,h,k){h=(h===undefined?(l.front?.2:-.45):h)+swing;k=(k===undefined?(l.front?-.4:.9):k)+lift;
  l.hip.rotation.set(h-body.rotation.x,0,0);l.knee.rotation.x=k;l.foot.rotation.x=-h-k}
// stand: 0 = nas quatro patas, 1 = em pé
let stand=1,last=0;
const mix=(a,b)=>a+(b-a)*stand;
function arm(l,h,k,z){leg(l,0,0,h,k);l.foot.rotation.x=l.foot.rotation.x*(1-stand)+(.45-h-k)*stand;l.hip.rotation.z=l.s*z}
function tick(t){
  const dt=Math.min(t-last,.1);last=t;
  stand+=((mode=='run'?0:1)-stand)*Math.min(1,dt*7);
  for(const n in B)if(n!='root')B[n].rotation.set(0,0,0);
  body.position.set(0,mix(.73,.9)+Math.sin(t*2.4)*.008,.12*stand);
  body.rotation.x=-1.05*stand;
  head.rotation.set(.95*stand+Math.sin(t*1.2)*.05,Math.sin(t*.7)*.3,0);jaw.rotation.x=.12+Math.sin(t*4.8)*.05;
  tail1.rotation.set(.85*stand,Math.sin(t*1.8)*.2,0);tail2.rotation.y=Math.sin(t*1.8-.7)*.25;
  B.earL.rotation.z=Math.max(0,Math.sin(t*2.7))*-.12;B.earR.rotation.z=Math.max(0,Math.sin(t*2.1+2))*.12;
  const pose=()=>{for(const l of legs){
    if(l.front)arm(l,mix(.2,-.15),mix(-.4,-.55),.18*stand);else leg(l,0,0,mix(-.45,-.55),mix(.9,1.1))}};
  pose();
  if(mode=='walk'){
    const a=t*5;
    body.position.y+=Math.abs(Math.cos(a))*.025;body.rotation.z=Math.sin(a)*.04;body.rotation.y=Math.sin(a)*.1;
    for(const l of legs){const w=a+l.ph;
      if(l.front)arm(l,-.15+Math.sin(w+Math.PI/2*(l.s<0?1:-1))*.05-Math.sin(a)*l.s*.4,-.55,.18);
      else leg(l,Math.sin(a)*l.s*.4,Math.max(0,-Math.cos(a)*l.s)*.6,-.55,1.1)}
  }else if(mode=='run'){
    const a=t*10;
    body.position.y+=Math.sin(a)*.08;body.rotation.x+=Math.cos(a)*.14;
    head.rotation.set(.95*stand+.1-Math.cos(a)*.14,0,0);jaw.rotation.x=.3+Math.sin(a)*.1;tail1.rotation.x+=.55+Math.sin(a)*.2;
    for(const l of legs){const w=a+(l.front?0:2.4)+(l.s<0?.5:0);leg(l,Math.sin(w)*.7,Math.max(0,-Math.cos(w))*(l.front?-1.3:.8))}
  }else if(mode=='atk'){
    // dois golpes de garra em pé: direita e depois esquerda
    const p=(t%1.8)/1.8;
    body.rotation.x+=key(p,[[0,0],[.18,-.12],[.3,.4],[.5,0],[.62,.4],[.8,.1],[1,0]]);
    body.rotation.y=key(p,[[0,0],[.18,-.45],[.3,.45],[.5,.45],[.62,-.45],[.8,-.2],[1,0]]);
    body.position.z+=key(p,[[0,0],[.18,-.05],[.3,.14],[.5,.1],[.62,.2],[1,0]]);
    jaw.rotation.x=key(p,[[0,.15],[.18,.7],[.45,.55],[.62,.75],[.85,.15],[1,.15]]);
    const slash=(l,o)=>{const q=(p-o+1)%1;
      arm(l,key(q,[[0,-.15],[.18,-2.4],[.3,-.6],[.45,-.2],[1,-.15]]),key(q,[[0,-.55],[.18,-.9],[.3,-.2],[1,-.55]]),
        key(q,[[0,.18],[.18,.7],[.3,-.25],[.45,.18],[1,.18]]))};
    slash(legs[1],0);slash(legs[0],.32);
    leg(legs[2],-.3,0,-.55,1.1);leg(legs[3],.25,0,-.55,1.1);
  }else if(mode=='howl'){
    const p=(t%4)/4,up=key(p,[[0,0],[.2,1],[.82,1],[1,0]]),tremor=Math.sin(t*22)*.025*up;
    body.rotation.x-=.2*up;
    head.rotation.set(.95-.6*up+tremor,0,0);
    jaw.rotation.x=.12+key(p,[[0,0],[.22,0],[.34,.55],[.75,.5],[.86,0],[1,0]]);
    B.earL.rotation.x=B.earR.rotation.x=-.5*up;tail1.rotation.x+=.2*up;
    for(const l of legs)if(l.front)arm(l,-.15+.75*up,-.55+.2*up,.18+.5*up);else leg(l,0,0,-.55,1.1);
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

export const criar_lobisomem_bipe: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
// pelo: fiapos escuros e pontos claros
const fur=(r,g,b)=>M((x,y)=>{let v=n(9)+(((x*3+y*5)%9==0)?-18:0);if(rnd()<.06)v+=18;return[r+v,g+v*.9,b+v*.8]});
const coat=fur(88,74,68),dark=fur(46,38,40),light=fur(140,122,110);
const pants=M((x,y)=>{const w=(x+y)%2?5:-5;const v=n(8)+w;return[88+v,72+v,52+v*.8]});
const black=M((x,y)=>[16+n(4),14+n(4),14+n(4)]);
const claw=M((x,y)=>{const v=n(8);return[230+v,222+v,198+v]});
const tooth=M((x,y)=>{const v=n(8);return[244+v,238+v,218+v]});
const gum=M((x,y)=>{const v=n(8);return[160+v,52+v,60+v]});
const eyeMat=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0xffd21a});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})(),pupil=(()=>{const k="b"+(_mSeq++);let bm=cache.cache.get(k);if(!bm){bm=new T.MeshBasicMaterial({color:0x100a06});cache.cache.set(k,bm);cache.materiais.push(bm);}return bm;})();
const ground=M((x,y)=>{const v=n(12);if(rnd()<.05)return[120+v,86+v,50];return[70+v,98+v*1.1,66+v*.5]},8);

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
// cilindro hexagonal deitado ao longo de z (a ponta fina fica na frente)
function seg(p,rt,rb,len,m,z,sx,sy,y){const g=new T.CylinderGeometry(rt,rb,len,6);g.rotateY(Math.PI/6);g.rotateX(Math.PI/2);
  const q=new T.Mesh(g,m);q.position.set(0,y||0,z||0);q.scale.set(sx||1,sy||1,1);p.add(q);return q}
const V=(x,y,z)=>new T.Vector3(x,y,z);
function bar(p,a,b,ra,rb,m){const d=b.clone().sub(a),q=new T.Mesh(new T.CylinderGeometry(rb,ra,d.length(),6),m);
  q.position.copy(a).addScaledVector(d,.5);q.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());p.add(q);return q}

// ---------- esqueleto ----------
const root=J('root',scene);root.scale.setScalar(1.25);
const hips=J('hips',root,0,.85,0);
hex(hips,.17,.18,.16,coat,0,1,.9);
hex(hips,.19,.21,.2,pants,-.05,1,.92);
const spine=J('spine',hips,0,.06,0);
hex(spine,.2,.17,.44,coat,.22,1,.85);
for(let k=0;k<4;k++)bar(spine,V(0,.1+k*.09,-.14),V(0,.15+k*.09,-.25),.035,0,dark); // crista de pelos nas costas
const chest=J('chest',spine,0,.36,0);
hex(chest,.27,.2,.3,coat,.06,1,.85);
hex(chest,.2,.17,.28,light,.04,.75,.12).position.z=.19;
const neck=J('neck',chest,0,.2,.02);hex(neck,.11,.13,.14,coat,.05);
for(let i=0;i<10;i++){const a=i/10*Math.PI*2,ux=Math.cos(a),uz=Math.sin(a);bar(neck,V(ux*.1,.02,uz*.1),V(ux*.21,-.06,uz*.21-.02),.05,0,dark)} // juba eriçada
const head=J('head',neck,0,.12,.02);
// cabeça de lobo: crânio, focinho, nariz
seg(head,.1,.115,.18,coat,0,1.05,1,.1);
seg(head,.045,.07,.2,coat,.17,1,.75,.06);
seg(head,.03,.04,.04,black,.285,1.2,.8,.07);
bar(head,V(0,.105,.06),V(0,.12,.25),.03,.02,dark);
const jaw=J('jaw',head,0,.02,.04);
seg(jaw,.04,.06,.2,coat,.12,1,.5,-.02);
seg(jaw,.03,.045,.17,gum,.12,.85,.3,.005);
for(const s of[-1,1]){
  const side=s<0?'R':'L';
  // presas e dentes
  bar(head,V(s*.036,.03,.24),V(s*.038,-.03,.247),.014,0,tooth);
  bar(jaw,V(s*.03,.01,.21),V(s*.032,.075,.214),.013,0,tooth);
  for(let k=0;k<3;k++){bar(head,V(s*.045,.034,.13+k*.035),V(s*.046,.0,.132+k*.035),.008,0,tooth);bar(jaw,V(s*.04,.01,.07+k*.035),V(s*.041,.04,.072+k*.035),.008,0,tooth)}
  // olhos amarelos furiosos
  const e=J('eye'+side,head,s*.055,.145,.075);
  const g=new T.CylinderGeometry(.021,.021,.01,6);g.rotateX(Math.PI/2);e.add(new T.Mesh(g,eyeMat));
  const g2=new T.CylinderGeometry(.006,.006,.012,6);g2.rotateX(Math.PI/2);const p=new T.Mesh(g2,pupil);p.scale.set(.5,3,1);p.position.z=.002;e.add(p);
  bar(head,V(s*.09,.185,.08),V(s*.02,.158,.1),.016,.012,dark); // sobrancelha franzida
  bar(head,V(s*.09,.06,0),V(s*.19,.02,-.09),.045,0,coat);       // pelo das bochechas
  // orelhas pontudas
  const ear=J('ear'+side,head,s*.065,.2,-.02);
  bar(ear,V(0,0,0),V(s*.03,.14,-.02),.045,0,coat);bar(ear,V(0,.005,.02),V(s*.028,.11,0),.028,0,pants);
}
// braços enormes, mãos com garras
for(const s of[-1,1]){
  const side=s<0?'L':'R';
  const sh=J('shoulder'+side,chest,s*.31,.1,0);hex(sh,.13,.12,.15,coat,0);hang(sh,.085,.07,.3,coat);
  const el=J('elbow'+side,sh,0,-.3,0);hang(el,.075,.058,.32,coat);
  const hd=J('hand'+side,el,0,-.32,0);hex(hd,.07,.065,.1,coat,-.05);
  for(const i of[-1.5,-.5,.5,1.5])bar(hd,V(i*.028,-.1,.01),V(i*.028,-.2,.05),.014,0,claw);
}
// pernas peludas, calça rasgada e pés com garras
for(const s of[-1,1]){
  const side=s<0?'L':'R';
  const th=J('thigh'+side,hips,s*.12,-.06,0);hang(th,.1,.075,.38,coat);hang(th,.115,.11,.22,pants);
  for(let i=0;i<6;i++){const a=i/6*Math.PI*2,ux=Math.cos(a),uz=Math.sin(a);bar(th,V(ux*.108,-.22,uz*.108),V(ux*.108,-.29-(i%2)*.04,uz*.108),.035,0,pants)}
  const sn=J('shin'+side,th,0,-.38,0);hang(sn,.075,.055,.38,coat);
  const ft=J('foot'+side,sn,0,-.38,0);seg(ft,.05,.07,.2,coat,.07,1,.5,-.01);
  for(const i of[-1,0,1])bar(ft,V(i*.035,-.01,.16),V(i*.035,-.035,.225),.014,0,claw);
}
// cauda peluda
const tail=J('tail',hips,0,-.02,-.17);
bar(tail,V(0,0,0),V(0,-.14,-.12),.06,.07,coat);bar(tail,V(0,-.14,-.12),V(0,-.32,-.1),.07,0,dark);
const shadow=new T.Object3D();

let mode="idle";
// postura de repouso: corcunda, joelhos dobrados, braços longos pendurados à frente
function rest(){
  hips.position.y=.82;hips.rotation.set(0,0,0);spine.rotation.set(.35,0,0);chest.rotation.set(.22,0,0);
  neck.rotation.set(.25,0,0);head.rotation.set(-.45,0,0);jaw.rotation.x=0;
  tail.rotation.set(.2,0,0);
  for(const s of['L','R']){
    B['thigh'+s].rotation.set(-.25,0,0);B['shin'+s].rotation.set(.45,0,0);B['foot'+s].rotation.set(-.2,0,0);
    B['shoulder'+s].rotation.set(.15,0,s=='L'?-.2:.2);B['elbow'+s].rotation.set(-.3,0,0);
    B['ear'+s].rotation.z=0;
  }
}
function tick(t){
  rest();
  const b=Math.sin(t*1.8);
  spine.rotation.x+=b*.025;chest.rotation.x+=b*.03;
  head.rotation.y=Math.sin(t*.6)*.3;
  jaw.rotation.x=.08+Math.sin(t*3)*.05; // ofegante
  tail.rotation.y=Math.sin(t*1.5)*.2;
  B.shoulderL.rotation.x+=Math.sin(t*1.1)*.05;B.shoulderR.rotation.x-=Math.sin(t*1.1)*.05;
  B.earL.rotation.z=-Math.pow(Math.max(0,Math.sin(t*1.9)),8)*.3;B.earR.rotation.z=Math.pow(Math.max(0,Math.sin(t*1.4+2)),8)*.3;
  if(mode=='walk'){
    const a=t*4.5,s=Math.sin(a);
    hips.position.y=.82+Math.abs(Math.cos(a))*.04;hips.rotation.y=s*.15;hips.rotation.z=Math.cos(a)*.05;
    chest.rotation.y=-s*.2;chest.rotation.z=Math.cos(a)*.05;
    B.thighL.rotation.x=-.25-s*.6;B.thighR.rotation.x=-.25+s*.6;
    B.shinL.rotation.x=.45+Math.max(0,Math.cos(a))*.8;B.shinR.rotation.x=.45+Math.max(0,-Math.cos(a))*.8;
    B.shoulderL.rotation.x=.15+s*.55;B.shoulderR.rotation.x=.15-s*.55;
    head.rotation.set(-.45+Math.sin(a*2)*.05,-s*.15,Math.cos(a)*.05);
    tail.rotation.y=-s*.3;
  }else if(mode=='atk'){
    const p=(t%1.5)/1.5;
    B.shoulderR.rotation.x=key(p,[[0,.15],[.12,-2.3],[.3,.5],[.45,.15],[1,.15]]);
    B.elbowR.rotation.x=key(p,[[0,-.3],[.12,-.7],[.3,-.1],[.45,-.3],[1,-.3]]);
    B.shoulderR.rotation.z=key(p,[[0,.2],[.12,.5],[.3,-.2],[.45,.2],[1,.2]]);
    B.shoulderL.rotation.x=key(p,[[0,.15],[.5,.15],[.62,-2.3],[.8,.5],[.95,.15],[1,.15]]);
    B.elbowL.rotation.x=key(p,[[0,-.3],[.5,-.3],[.62,-.7],[.8,-.1],[.95,-.3],[1,-.3]]);
    B.shoulderL.rotation.z=key(p,[[0,-.2],[.5,-.2],[.62,-.5],[.8,.2],[.95,-.2],[1,-.2]]);
    spine.rotation.y=key(p,[[0,0],[.12,-.5],[.3,.45],[.5,0],[.62,.5],[.8,-.45],[1,0]]);
    spine.rotation.x=.45;chest.rotation.x=.25;
    jaw.rotation.x=key(p,[[0,.1],[.12,.7],[.45,.7],[.55,.2],[.62,.7],[.9,.7],[1,.1]]);
    hips.position.y=.78;
    B.thighL.rotation.x=-.6;B.thighR.rotation.x=-.1;B.shinL.rotation.x=.7;B.shinR.rotation.x=.4;
  }else if(mode=='howl'){
    const h=key((t%3.6)/3.6,[[0,0],[.2,1],[.8,1],[1,0]]);
    spine.rotation.x=.35-.35*h;chest.rotation.x=.22-.45*h;neck.rotation.x=.25-.6*h;head.rotation.x=-.45-.1*h;head.rotation.y=0;
    jaw.rotation.x=.08+h*(.55+Math.sin(t*14)*.03);
    for(const s of['L','R']){B['shoulder'+s].rotation.z=(s=='L'?-1:1)*(.2+.6*h);B['elbow'+s].rotation.x=-.3-.5*h}
    hips.position.y=.82+.03*h;tail.rotation.x=.2+.5*h;
    B.earL.rotation.z=0;B.earR.rotation.z=0;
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
