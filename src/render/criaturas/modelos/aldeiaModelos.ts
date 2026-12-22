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

export const criar_aldea: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const skin=M((x,y)=>{let v=n(10);if(rnd()<.04)v-=22;if(rnd()<.03)v+=14;return[214+v,160+v,122+v*.9]});
const hair=M((x,y)=>{const v=n(14)+Math.sin(x*1.2)*8;return[126+v,62+v*.7,36+v*.5]});
const tunic=M((x,y)=>{const w=((x>>1)+(y>>1))%2?8:-8;const v=n(8)+w;return[146+v,98+v*.8,62+v*.6]});
const dress=M((x,y)=>{const w=((x>>1)+(y>>1))%2?7:-7;const v=n(8)+w;return[150+v,62+v*.7,60+v*.7]});
const dressApron=M((x,y)=>{if(x>=7&&x<=24&&y>=2){const e=(x==7||x==24||y==2),w=(x%4==0||y%4==0)?-8:0,v=n(8)+w,pk=(x>=11&&x<=20&&y>=12&&y<=20&&(x==11||x==20||y==12||y==20))?-26:0;return e?[196+v,188+v,166+v]:[226+v+pk,220+v+pk,200+v+pk]}const w=((x>>1)+(y>>1))%2?7:-7,v=n(8)+w;return[150+v,62+v*.7,60+v*.7]});
const hose=M((x,y)=>{const v=n(8);return[206+v,196+v,176+v]});
const lip=M((x,y)=>{const v=n(8);return[190+v,80+v*.6,84+v*.6]});
const pants=M((x,y)=>{const w=(x+y)%2?5:-5;const v=n(8)+w;return[96+v,80+v,60+v*.8]});
const boot=M((x,y)=>{const v=n(10);if(y%8==0)return[40,28,20];return[72+v,48+v*.8,30+v*.6]});
const belt=M((x,y)=>{const v=n(10);if(x>12&&x<20&&y>8&&y<24)return[190+v,170+v,70];return[70+v,44+v*.7,26]});
const straw=M((x,y)=>{const w=(y%4==0||(x+(y>>2)*3)%6==0)?-20:0;const v=n(10);return[220+v+w,188+v+w,98+v*.6+w]},6,{side:T.DoubleSide});
const wood=M((x,y)=>{const g=Math.sin(x*1.3+Math.sin(y*.4)*1.5)*10,v=n(9)+g;const d=Math.hypot(x-20,y-12)<3?-30:0;return[124+v+d,86+v*.8+d,50+v*.5+d]});
const iron=M((x,y)=>{const v=n(16);return[120+v,124+v,130+v]});
const eyeSide=M((x,y)=>[236+n(6),232+n(6),224]);
const eyeCap=M((x,y)=>{const dx=x-16,dy=y-16,q=dx*dx+dy*dy;if(q<18)return[12,10,8];if(q<80)return[70+n(8),100+n(8),150+n(8)];return[240+n(6),236+n(6),228+n(6)]},1);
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
const root=J('root',scene);root.scale.setScalar(.95);
const hips=J('hips',root,0,.85,0);
hex(hips,.15,.16,.14,pants,0,1,.85);
{const g=new T.CylinderGeometry(.16,.27,.3,6);g.rotateY(Math.PI/6);g.clearGroups();g.addGroup(0,30,0);g.addGroup(30,6,1);g.addGroup(36,36,0);
const m=new T.Mesh(g,[dress,dressApron]);m.position.y=-.11;m.scale.set(1,1,.9);hips.add(m)}
const spine=J('spine',hips,0,.06,0);
{const g=new T.CylinderGeometry(.15,.125,.42,6,3);g.rotateY(Math.PI/6);const P=g.attributes.position;
for(let i=0;i<P.count;i++){const yn=(P.getY(i)+.21)/.42,z=P.getZ(i);if(z>.01&&Math.abs(yn-.667)<.05)P.setZ(i,z+.05)}
const I=g.index.array;for(let t=0;t<108;t+=6){const a=I[t],b=I[t+1],d=I[t+2],c=I[t+4];if(P.getX(a)+P.getX(b)+P.getX(c)+P.getX(d)<-.004)I.set([a,b,c,a,c,d],t)}
const m=new T.Mesh(g,dress);m.position.y=.21;m.scale.set(1,1,.8);spine.add(m)}
hex(spine,.135,.135,.05,belt,.02,1,.82);
const chest=J('chest',spine,0,.34,0);

const neck=J('neck',chest,0,.04,0);hex(neck,.045,.05,.11,skin,.05);
const head=J('head',neck,0,.1,0);
hex(head,.115,.105,.24,skin,.12,1,.95);
for(const s of[-1,1]){
  const g=new T.CylinderGeometry(.027,.027,.012,6);g.rotateX(Math.PI/2);
  const e=new T.Mesh(g,[eyeSide,eyeCap,eyeSide]);e.position.set(s*.045,.14,.094);head.add(e);
  const bg=new T.CylinderGeometry(.008,.008,.06,6);bg.rotateZ(Math.PI/2);
  const b=new T.Mesh(bg,hair);b.position.set(s*.048,.175,.095);b.rotation.z=s*.12;head.add(b);
}
const nose=J('nose',head,0,.1,.09);
{const g=new T.CylinderGeometry(.012,.024,.055,6);g.rotateX(Math.PI/2);const m=new T.Mesh(g,skin);m.position.z=.03;nose.add(m)}
{const g=new T.CylinderGeometry(.011,.011,.05,6);g.rotateZ(Math.PI/2);const m=new T.Mesh(g,lip);m.position.set(0,.06,.094);head.add(m)}
const jaw=J('jaw',head,0,.02,.02);

for(const s of[-1,1]){
  const side=s<0?'L':'R',ear=J('ear'+side,head,s*.112,.12,0);ear.userData.base=0;
  const m=hex(ear,.03,.03,.02,skin,0,1,1.3);m.rotation.z=Math.PI/2;
}
hex(head,.128,.126,.065,hair,.2225,1.1,1).position.z=-.01;
for(const s of[-1,1]){const m=hex(head,.05,.05,.09,hair,.2,1,1.4);m.position.set(s*.1,.2,-.03)}
hex(head,.12,.12,.1,hair,.14,1,.9).position.z=-.07;
hex(head,.1,.075,.22,hair,0,1,.7).position.z=-.095;
const braid1=J('braid1',head,0,.1,-.12);hang(braid1,.05,.045,.16,hair);
const braid2=J('braid2',braid1,0,-.16,0);hang(braid2,.045,.035,.16,hair);hex(braid2,.04,.04,.03,belt,-.16);
// braços
for(const s of[-1,1]){
  const side=s<0?'L':'R';
  const sh=J('shoulder'+side,chest,s*.185,.06,0);hang(sh,.04,.036,.27,skin);hang(sh,.058,.052,.12,dress);
  const el=J('elbow'+side,sh,0,-.27,0);hang(el,.036,.03,.25,skin);
  const hd=J('hand'+side,el,0,-.25,0);hex(hd,.034,.034,.07,skin,-.02);
}
// pernas
for(const s of[-1,1]){
  const side=s<0?'L':'R';
  const th=J('thigh'+side,hips,s*.09,-.05,0);hang(th,.068,.055,.38,hose);
  const sn=J('shin'+side,th,0,-.38,0);hang(sn,.055,.042,.38,hose);hex(sn,.057,.055,.17,boot,-.295);
  const ft=J('foot'+side,sn,0,-.38,0);
  const g=new T.CylinderGeometry(.04,.065,.2,6);g.rotateX(Math.PI/2);
  const f=new T.Mesh(g,boot);f.position.set(0,0,.06);f.scale.y=.6;ft.add(f);
}
const shadow=new T.Object3D();

let mode="idle";
function rest(){
  hips.position.y=.85;hips.rotation.set(0,0,0);spine.rotation.set(0,0,0);chest.rotation.set(.05,0,0);
  head.rotation.set(0,0,0);jaw.rotation.x=0;
  for(const s of['L','R']){
    B['thigh'+s].rotation.set(0,0,0);B['shin'+s].rotation.set(0,0,0);
    B['shoulder'+s].rotation.set(0,0,s=='L'?-.12:.12);B['elbow'+s].rotation.set(0,0,0);
    B['ear'+s].rotation.z=B['ear'+s].userData.base;
  }
  B.shoulderL.rotation.x=.1;B.elbowL.rotation.x=-.3;
  B.shoulderR.rotation.x=.1;B.elbowR.rotation.x=-.3;
}
function tick(t){
  rest();
  const b=Math.sin(t*2.2);
  chest.rotation.x+=b*.025;head.rotation.y=Math.sin(t*.7)*.3;B.braid1.rotation.set(.12+Math.sin(t*2)*.03,0,0);B.braid2.rotation.set(Math.sin(t*2-.6)*.06,0,0);
  if(mode=='walk'){
    const a=t*6,s=Math.sin(a);
    hips.position.y=.85+Math.abs(Math.cos(a))*.03;hips.rotation.y=s*.12;hips.rotation.z=Math.cos(a)*.04;
    chest.rotation.y=-s*.12;
    B.thighL.rotation.x=-s*.65;B.thighR.rotation.x=s*.65;
    B.shinL.rotation.x=Math.max(0,Math.cos(a))*.9;B.shinR.rotation.x=Math.max(0,-Math.cos(a))*.9;
    B.shoulderL.rotation.x=.1+s*.55;B.shoulderR.rotation.x=.1-s*.55;
    head.rotation.z=Math.cos(a)*.05;B.braid1.rotation.set(.25+Math.abs(Math.sin(a))*.2,0,Math.sin(a)*.12);B.braid2.rotation.x=.1+Math.abs(Math.cos(a))*.25;
  }else if(mode=='capinar'){
    // Abaixar / arrancar mato: tronco inclina para frente, quadril desce, braços descem até o chão e puxam
    const p=(t%1.4)/1.4;
    const bend=key(p,[[0,0.15],[.3,0.85],[.62,0.95],[.8,0.35],[1,0.15]]);
    const puxa=key(p,[[0,0],[.3,0],[.5,1],[.62,1],[.8,0],[1,0]]);
    spine.rotation.x=bend*0.55;chest.rotation.x=0.05+bend*0.45;
    hips.position.y=0.85-bend*0.2;
    head.rotation.x=bend*0.35;
    B.thighL.rotation.x=-bend*0.55;B.thighR.rotation.x=-bend*0.5;
    B.shinL.rotation.x=bend*0.95;B.shinR.rotation.x=bend*0.9;
    B.shoulderL.rotation.x=-0.25-bend*1.05+puxa*0.55;B.shoulderR.rotation.x=-0.25-bend*1.05+puxa*0.55;
    B.elbowL.rotation.x=-0.35+bend*0.2-puxa*0.7;B.elbowR.rotation.x=-0.35+bend*0.2-puxa*0.7;
  }else if(mode=='semear'){
    // Jogar sementes: braço direito faz um arco lateral suave varrendo para frente, espalhando sementes
    const p=(t%1.1)/1.1;
    const arco=Math.sin(p*Math.PI*2);
    chest.rotation.x=0.08;spine.rotation.y=-0.15+arco*0.25;
    B.shoulderR.rotation.x=-0.9+arco*0.35;B.shoulderR.rotation.z=0.35+arco*0.75;
    B.elbowR.rotation.x=-0.7+arco*0.3;
    B.shoulderL.rotation.x=-0.55;B.elbowL.rotation.x=-1.1;
    head.rotation.x=0.18;
    hips.position.y=0.85;
  }else if(mode=='enxada'){
    // Capinar com enxada: inclina para frente, levanta a enxada com os dois braços e golpeia para baixo puxando a terra
    const p=(t%1.5)/1.5;
    const sobe=key(p,[[0,0],[.35,1],[.5,1],[.62,0],[1,0]]);
    const puxa=key(p,[[0,0],[.62,0],[.8,1],[1,0]]);
    spine.rotation.x=0.22+puxa*0.12;chest.rotation.x=0.18;
    hips.position.y=0.84;
    head.rotation.x=0.25;
    B.shoulderL.rotation.x=-0.75-sobe*0.95+puxa*0.35;B.shoulderR.rotation.x=-0.75-sobe*0.95+puxa*0.35;
    B.elbowL.rotation.x=-0.55+sobe*0.25;B.elbowR.rotation.x=-0.55+sobe*0.25;
    B.thighL.rotation.x=-0.25;B.thighR.rotation.x=0.2;B.shinL.rotation.x=0.25;B.shinR.rotation.x=0.2;
    if(B.tool){B.tool.rotation.x=1.57-sobe*1.2+puxa*0.4;}
  }else if(mode=='atk'){
    const p=(t%1.2)/1.2;
    B.shoulderR.rotation.x=key(p,[[0,-.9],[.12,-.9],[.22,-1.55],[.32,-1.55],[.45,-.9],[1,-.9]]);
    B.elbowR.rotation.x=key(p,[[0,-1.6],[.12,-1.6],[.22,-.1],[.32,-.1],[.45,-1.6],[1,-1.6]]);
    chest.rotation.x=.12;
    spine.rotation.y=key(p,[[0,0],[.12,0],[.22,-.35],[.32,-.35],[.45,0],[.5,0],[.6,.25],[.7,.25],[.82,0],[1,0]]);
    jaw.rotation.x=0;
    B.shoulderL.rotation.x=key(p,[[0,-.9],[.5,-.9],[.6,-1.55],[.7,-1.55],[.82,-.9],[1,-.9]]);B.elbowL.rotation.x=key(p,[[0,-1.6],[.5,-1.6],[.6,-.1],[.7,-.1],[.82,-1.6],[1,-1.6]]);
    B.thighL.rotation.x=-.35;B.thighR.rotation.x=.3;B.shinL.rotation.x=.3;B.shinR.rotation.x=.35;
    hips.position.y=.83;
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

export const criar_aldeao: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const skin=M((x,y)=>{let v=n(10);if(rnd()<.04)v-=22;if(rnd()<.03)v+=14;return[214+v,160+v,122+v*.9]});
const hair=M((x,y)=>{const v=n(14)+Math.sin(x*1.2)*8;return[84+v,56+v*.8,34+v*.6]});
const tunic=M((x,y)=>{const w=((x>>1)+(y>>1))%2?8:-8;const v=n(8)+w;return[146+v,98+v*.8,62+v*.6]});
const pants=M((x,y)=>{const w=(x+y)%2?5:-5;const v=n(8)+w;return[96+v,80+v,60+v*.8]});
const boot=M((x,y)=>{const v=n(10);if(y%8==0)return[40,28,20];return[72+v,48+v*.8,30+v*.6]});
const belt=M((x,y)=>{const v=n(10);if(x>12&&x<20&&y>8&&y<24)return[190+v,170+v,70];return[70+v,44+v*.7,26]});
const straw=M((x,y)=>{const w=(y%4==0||(x+(y>>2)*3)%6==0)?-20:0;const v=n(10);return[220+v+w,188+v+w,98+v*.6+w]},6,{side:T.DoubleSide});
const wood=M((x,y)=>{const g=Math.sin(x*1.3+Math.sin(y*.4)*1.5)*10,v=n(9)+g;const d=Math.hypot(x-20,y-12)<3?-30:0;return[124+v+d,86+v*.8+d,50+v*.5+d]});
const iron=M((x,y)=>{const v=n(16);return[120+v,124+v,130+v]});
const eyeSide=M((x,y)=>[236+n(6),232+n(6),224]);
const eyeCap=M((x,y)=>{const dx=x-16,dy=y-16,q=dx*dx+dy*dy;if(q<18)return[12,10,8];if(q<80)return[70+n(8),100+n(8),150+n(8)];return[240+n(6),236+n(6),228+n(6)]},1);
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
const hips=J('hips',root,0,.85,0);
hex(hips,.15,.16,.14,pants,0,1,.85);
hex(hips,.19,.21,.18,tunic,-.06,1,.82);
const spine=J('spine',hips,0,.06,0);
hex(spine,.17,.15,.42,tunic,.21,1,.8);
hex(spine,.158,.158,.05,belt,.02,1,.82);
const chest=J('chest',spine,0,.34,0);
const neck=J('neck',chest,0,.04,0);hex(neck,.055,.06,.11,skin,.05);
const head=J('head',neck,0,.1,0);
hex(head,.115,.105,.24,skin,.12,1,.95);
for(const s of[-1,1]){
  const g=new T.CylinderGeometry(.024,.024,.012,6);g.rotateX(Math.PI/2);
  const e=new T.Mesh(g,[eyeSide,eyeCap,eyeSide]);e.position.set(s*.045,.14,.094);head.add(e);
  const bg=new T.CylinderGeometry(.012,.012,.06,6);bg.rotateZ(Math.PI/2);
  const b=new T.Mesh(bg,hair);b.position.set(s*.048,.175,.095);b.rotation.z=s*.12;head.add(b);
}
const nose=J('nose',head,0,.1,.09);
{const g=new T.CylinderGeometry(.014,.03,.07,6);g.rotateX(Math.PI/2);const m=new T.Mesh(g,skin);m.position.z=.03;nose.add(m)}
{const g=new T.CylinderGeometry(.014,.014,.11,6);g.rotateZ(Math.PI/2);const m=new T.Mesh(g,hair);m.position.set(0,.068,.094);head.add(m)}
const jaw=J('jaw',head,0,.02,.02);
hex(jaw,.06,.05,.05,skin,-.01).position.z=.04;
for(const s of[-1,1]){
  const side=s<0?'L':'R',ear=J('ear'+side,head,s*.112,.12,0);ear.userData.base=0;
  const m=hex(ear,.03,.03,.02,skin,0,1,1.3);m.rotation.z=Math.PI/2;
}
hex(head,.12,.115,.14,hair,.18).position.z=-.03;
hex(head,.105,.13,.1,straw,.285);
hex(head,.27,.27,.022,straw,.243);
hex(head,.131,.131,.03,belt,.255);
// braços
for(const s of[-1,1]){
  const side=s<0?'L':'R';
  const sh=J('shoulder'+side,chest,s*.21,.06,0);hang(sh,.045,.04,.27,skin);hang(sh,.058,.05,.2,tunic);
  const el=J('elbow'+side,sh,0,-.27,0);hang(el,.042,.034,.25,skin);
  const hd=J('hand'+side,el,0,-.25,0);hex(hd,.04,.04,.07,skin,-.02);
}
// pernas
for(const s of[-1,1]){
  const side=s<0?'L':'R';
  const th=J('thigh'+side,hips,s*.09,-.05,0);hang(th,.075,.06,.38,pants);
  const sn=J('shin'+side,th,0,-.38,0);hang(sn,.06,.045,.38,pants);hex(sn,.062,.06,.17,boot,-.295);
  const ft=J('foot'+side,sn,0,-.38,0);
  const g=new T.CylinderGeometry(.04,.065,.2,6);g.rotateX(Math.PI/2);
  const f=new T.Mesh(g,boot);f.position.set(0,0,.06);f.scale.y=.6;ft.add(f);
}
const shadow=new T.Object3D();

let mode="idle";
function rest(){
  hips.position.y=.85;hips.rotation.set(0,0,0);spine.rotation.set(0,0,0);chest.rotation.set(.05,0,0);
  head.rotation.set(0,0,0);jaw.rotation.x=0;
  for(const s of['L','R']){
    B['thigh'+s].rotation.set(0,0,0);B['shin'+s].rotation.set(0,0,0);
    B['shoulder'+s].rotation.set(0,0,s=='L'?-.12:.12);B['elbow'+s].rotation.set(0,0,0);
    B['ear'+s].rotation.z=B['ear'+s].userData.base;
  }
  B.shoulderL.rotation.x=.1;B.elbowL.rotation.x=-.3;
  B.shoulderR.rotation.x=.1;B.elbowR.rotation.x=-.3;
}
function tick(t){
  rest();
  const b=Math.sin(t*2.2);
  chest.rotation.x+=b*.025;head.rotation.y=Math.sin(t*.7)*.3;
  if(mode=='walk'){
    const a=t*6,s=Math.sin(a);
    hips.position.y=.85+Math.abs(Math.cos(a))*.03;hips.rotation.y=s*.12;hips.rotation.z=Math.cos(a)*.04;
    chest.rotation.y=-s*.12;
    B.thighL.rotation.x=-s*.65;B.thighR.rotation.x=s*.65;
    B.shinL.rotation.x=Math.max(0,Math.cos(a))*.9;B.shinR.rotation.x=Math.max(0,-Math.cos(a))*.9;
    B.shoulderL.rotation.x=.1+s*.55;B.shoulderR.rotation.x=.1-s*.55;
    head.rotation.z=Math.cos(a)*.05;
  }else if(mode=='capinar'){
    // Abaixar / arrancar mato: tronco inclina para frente, quadril desce, braços descem até o chão e puxam
    const p=(t%1.4)/1.4;
    const bend=key(p,[[0,0.15],[.3,0.85],[.62,0.95],[.8,0.35],[1,0.15]]);
    const puxa=key(p,[[0,0],[.3,0],[.5,1],[.62,1],[.8,0],[1,0]]);
    spine.rotation.x=bend*0.55;chest.rotation.x=0.05+bend*0.45;
    hips.position.y=0.85-bend*0.2;
    head.rotation.x=bend*0.35;
    B.thighL.rotation.x=-bend*0.55;B.thighR.rotation.x=-bend*0.5;
    B.shinL.rotation.x=bend*0.95;B.shinR.rotation.x=bend*0.9;
    B.shoulderL.rotation.x=-0.25-bend*1.05+puxa*0.55;B.shoulderR.rotation.x=-0.25-bend*1.05+puxa*0.55;
    B.elbowL.rotation.x=-0.35+bend*0.2-puxa*0.7;B.elbowR.rotation.x=-0.35+bend*0.2-puxa*0.7;
  }else if(mode=='semear'){
    // Jogar sementes: braço direito faz um arco lateral suave varrendo para frente, espalhando sementes
    const p=(t%1.1)/1.1;
    const arco=Math.sin(p*Math.PI*2);
    chest.rotation.x=0.08;spine.rotation.y=-0.15+arco*0.25;
    B.shoulderR.rotation.x=-0.9+arco*0.35;B.shoulderR.rotation.z=0.35+arco*0.75;
    B.elbowR.rotation.x=-0.7+arco*0.3;
    B.shoulderL.rotation.x=-0.55;B.elbowL.rotation.x=-1.1;
    head.rotation.x=0.18;
    hips.position.y=0.85;
  }else if(mode=='enxada'){
    // Capinar com enxada: inclina para frente, levanta a enxada com os dois braços e golpeia para baixo puxando a terra
    const p=(t%1.5)/1.5;
    const sobe=key(p,[[0,0],[.35,1],[.5,1],[.62,0],[1,0]]);
    const puxa=key(p,[[0,0],[.62,0],[.8,1],[1,0]]);
    spine.rotation.x=0.22+puxa*0.12;chest.rotation.x=0.18;
    hips.position.y=0.84;
    head.rotation.x=0.25;
    B.shoulderL.rotation.x=-0.75-sobe*0.95+puxa*0.35;B.shoulderR.rotation.x=-0.75-sobe*0.95+puxa*0.35;
    B.elbowL.rotation.x=-0.55+sobe*0.25;B.elbowR.rotation.x=-0.55+sobe*0.25;
    B.thighL.rotation.x=-0.25;B.thighR.rotation.x=0.2;B.shinL.rotation.x=0.25;B.shinR.rotation.x=0.2;
    if(B.tool){B.tool.rotation.x=1.57-sobe*1.2+puxa*0.4;}
  }else if(mode=='atk'){
    const p=(t%1.2)/1.2;
    B.shoulderR.rotation.x=key(p,[[0,-.9],[.12,-.9],[.22,-1.55],[.32,-1.55],[.45,-.9],[1,-.9]]);
    B.elbowR.rotation.x=key(p,[[0,-1.6],[.12,-1.6],[.22,-.1],[.32,-.1],[.45,-1.6],[1,-1.6]]);
    chest.rotation.x=.12;
    spine.rotation.y=key(p,[[0,0],[.12,0],[.22,-.35],[.32,-.35],[.45,0],[.5,0],[.6,.25],[.7,.25],[.82,0],[1,0]]);
    jaw.rotation.x=0;
    B.shoulderL.rotation.x=key(p,[[0,-.9],[.5,-.9],[.6,-1.55],[.7,-1.55],[.82,-.9],[1,-.9]]);B.elbowL.rotation.x=key(p,[[0,-1.6],[.5,-1.6],[.6,-.1],[.7,-.1],[.82,-1.6],[1,-1.6]]);
    B.thighL.rotation.x=-.35;B.thighR.rotation.x=.3;B.shinL.rotation.x=.3;B.shinR.rotation.x=.35;
    hips.position.y=.83;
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

export const criar_guarda: FabricaCriaturaHex = (cache, usarSombras) => {
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const n=a=>(rnd()-.5)*2*a;

// ---------- texturas 32x32 com ruído ----------
let _mSeq=0;
const tex=(fn,rep)=>criarTex32(fn,rep,cache);
const M=(fn,rep,o)=>{const k="m"+(_mSeq++);let mat=cache.cache.get(k);if(!mat){mat=new T.MeshPhongMaterial(Object.assign({map:tex(fn,rep),flatShading:true,shininess:0,specular:0},o));cache.cache.set(k,mat);cache.materiais.push(mat);}return mat;};
const skin=M((x,y)=>{let v=n(10);if(rnd()<.04)v-=22;if(rnd()<.03)v+=14;return[214+v,160+v,122+v*.9]});
const hair=M((x,y)=>{const v=n(14)+Math.sin(x*1.2)*8;return[84+v,56+v*.8,34+v*.6]});
const tunic=M((x,y)=>{const w=((x>>1)+(y>>1))%2?8:-8;const v=n(8)+w;return[146+v,98+v*.8,62+v*.6]});
const pants=M((x,y)=>{const w=(x+y)%2?5:-5;const v=n(8)+w;return[70+v,66+v,74+v]});
const steel=M((x,y)=>{const v=n(10)+(y%7==0?-8:0);if((x==3||x==28)&&y%10==5)return[70,72,80];if(rnd()<.03)return[205,210,220];return[150+v,156+v,166+v]});
const mail=M((x,y)=>{const ox=(((y>>3)&1)*4+x)%8,oy=y%8,d=Math.hypot(ox-3.5,oy-3.5),v=n(8);if(d>=1.6&&d<=3.7){const b=d<2.6;return[(b?176:140)+v,(b?181:145)+v,(b?192:156)+v]}return[42+v*.5,44+v*.5,52+v*.5]});
const tabBlue=M((x,y)=>{const w=(x+y)%2?5:-5;const v=n(8)+w;return[44+v,76+v,150+v]});
const tabFront=M((x,y)=>{if(x>=6&&x<=25){const v=n(8)+((x+y)%2?5:-5);if(x==6||x==25||y==31)return[210+v,172+v,60];if((x>=14&&x<=17&&y>=6&&y<=24)||(y>=11&&y<=14&&x>=9&&x<=22))return[230+v,188+v,60+v];return[44+v,76+v,150+v]}const v=n(10)+(y%7==0?-8:0);return[150+v,156+v,166+v]});
const plume=M((x,y)=>{const v=n(14);return[180+v,40+v*.5,36+v*.5]});
const boot=M((x,y)=>{const v=n(10);if(y%8==0)return[40,28,20];return[72+v,48+v*.8,30+v*.6]});
const belt=M((x,y)=>{const v=n(10);if(x>12&&x<20&&y>8&&y<24)return[190+v,170+v,70];return[70+v,44+v*.7,26]});
const straw=M((x,y)=>{const w=(y%4==0||(x+(y>>2)*3)%6==0)?-20:0;const v=n(10);return[220+v+w,188+v+w,98+v*.6+w]},6,{side:T.DoubleSide});
const wood=M((x,y)=>{const g=Math.sin(x*1.3+Math.sin(y*.4)*1.5)*10,v=n(9)+g;const d=Math.hypot(x-20,y-12)<3?-30:0;return[124+v+d,86+v*.8+d,50+v*.5+d]});
const iron=M((x,y)=>{const v=n(16);return[120+v,124+v,130+v]});
const eyeSide=M((x,y)=>[236+n(6),232+n(6),224]);
const eyeCap=M((x,y)=>{const dx=x-16,dy=y-16,q=dx*dx+dy*dy;if(q<18)return[12,10,8];if(q<80)return[70+n(8),100+n(8),150+n(8)];return[240+n(6),236+n(6),228+n(6)]},1);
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

// ---------- esqueleto ----------
const root=J('root',scene);
const hips=J('hips',root,0,.85,0);
hex(hips,.15,.16,.14,pants,0,1,.85);
hex(hips,.19,.22,.16,mail,-.05,1,.85);
hex(hips,.09,.1,.3,tabBlue,-.15,1,.18).position.z=.17;
hex(hips,.09,.1,.3,tabBlue,-.15,1,.18).position.z=-.17;
const spine=J('spine',hips,0,.06,0);
{const g=new T.CylinderGeometry(.18,.15,.42,6);g.rotateY(Math.PI/6);g.clearGroups();g.addGroup(0,30,0);g.addGroup(30,6,1);g.addGroup(36,36,0);
const m=new T.Mesh(g,[steel,tabFront]);m.position.y=.21;m.scale.set(1,1,.85);spine.add(m)}
hex(spine,.158,.158,.05,belt,.02,1,.82);
const chest=J('chest',spine,0,.34,0);
const neck=J('neck',chest,0,.04,0);hex(neck,.055,.06,.11,skin,.05);hex(neck,.09,.105,.06,steel,.02);
const head=J('head',neck,0,.1,0);
hex(head,.115,.105,.24,skin,.12,1,.95);
for(const s of[-1,1]){
  const g=new T.CylinderGeometry(.024,.024,.012,6);g.rotateX(Math.PI/2);
  const e=new T.Mesh(g,[eyeSide,eyeCap,eyeSide]);e.position.set(s*.045,.14,.094);head.add(e);
  const bg=new T.CylinderGeometry(.012,.012,.06,6);bg.rotateZ(Math.PI/2);
  const b=new T.Mesh(bg,hair);b.position.set(s*.048,.175,.095);b.rotation.z=s*.12;head.add(b);
}
const nose=J('nose',head,0,.1,.09);
{const g=new T.CylinderGeometry(.014,.03,.07,6);g.rotateX(Math.PI/2);const m=new T.Mesh(g,skin);m.position.z=.03;nose.add(m)}
{const g=new T.CylinderGeometry(.014,.014,.11,6);g.rotateZ(Math.PI/2);const m=new T.Mesh(g,hair);m.position.set(0,.068,.094);head.add(m)}
const jaw=J('jaw',head,0,.02,.02);
hex(jaw,.06,.05,.05,skin,-.01).position.z=.04;
for(const s of[-1,1]){
  const side=s<0?'L':'R',ear=J('ear'+side,head,s*.112,.12,0);ear.userData.base=0;
  const m=hex(ear,.03,.03,.02,skin,0,1,1.3);m.rotation.z=Math.PI/2;
}
hex(head,.128,.122,.15,steel,.185,1.12,1).position.z=-.03;
hex(head,.13,.13,.025,steel,.205,1.12,1).position.z=-.01;
hex(head,.13,.126,.075,steel,.2225,1.12,1).position.z=-.01;
hex(head,.012,.012,.13,steel,.145).position.z=.1;
hex(head,.12,.12,.06,hair,.08,1.05,1).position.z=-.04;
hex(head,.03,.04,.1,plume,.32,.6,1.8);
// braços
for(const s of[-1,1]){
  const side=s<0?'L':'R';
  const sh=J('shoulder'+side,chest,s*.23,.06,0);hang(sh,.052,.046,.27,mail);hex(sh,.07,.1,.09,steel,0,1.1,1.1).rotation.z=s*.25;hex(sh,.08,.1,.06,steel,-.07,1.1,1.1).rotation.z=s*.2;
  const el=J('elbow'+side,sh,0,-.27,0);hang(el,.045,.038,.25,mail);hex(el,.05,.042,.15,steel,-.15);
  const hd=J('hand'+side,el,0,-.25,0);hex(hd,.048,.048,.08,steel,-.02);
}
// lança
const tool=J('tool',B.handR,0,0,0);tool.rotation.x=Math.PI/2;
hex(tool,.017,.018,1.3,wood,0);
hex(tool,.02,.02,.04,steel,-.65);
hex(tool,.025,.025,.03,plume,.58);
hex(tool,.032,.032,.05,steel,.65);
hex(tool,0,.045,.2,steel,.75);
// pernas
for(const s of[-1,1]){
  const side=s<0?'L':'R';
  const th=J('thigh'+side,hips,s*.09,-.05,0);hang(th,.075,.06,.38,pants);hex(th,.082,.07,.22,steel,-.13);
  const sn=J('shin'+side,th,0,-.38,0);hang(sn,.06,.045,.38,pants);hex(sn,.068,.052,.26,steel,-.17);hex(sn,.064,.06,.1,boot,-.33);hex(sn,.07,.07,.07,steel,0);
  const ft=J('foot'+side,sn,0,-.38,0);
  const g=new T.CylinderGeometry(.04,.065,.2,6);g.rotateX(Math.PI/2);
  const f=new T.Mesh(g,boot);f.position.set(0,0,.06);f.scale.y=.6;ft.add(f);
}
const shadow=new T.Object3D();

let mode="idle";
function rest(){
  hips.position.y=.85;hips.rotation.set(0,0,0);spine.rotation.set(0,0,0);chest.rotation.set(.05,0,0);
  head.rotation.set(0,0,0);jaw.rotation.x=0;
  for(const s of['L','R']){
    B['thigh'+s].rotation.set(0,0,0);B['shin'+s].rotation.set(0,0,0);
    B['shoulder'+s].rotation.set(0,0,s=='L'?-.12:.12);B['elbow'+s].rotation.set(0,0,0);
    B['ear'+s].rotation.z=B['ear'+s].userData.base;
  }
  B.shoulderL.rotation.x=.1;B.elbowL.rotation.x=-.3;
  B.shoulderR.rotation.x=-.5;B.elbowR.rotation.x=-1;B.tool.rotation.x=1.57;
}
function tick(t){
  rest();
  const b=Math.sin(t*2.2);
  chest.rotation.x+=b*.025;head.rotation.y=Math.sin(t*.7)*.3;
  if(mode=='walk'){
    const a=t*6,s=Math.sin(a);
    hips.position.y=.85+Math.abs(Math.cos(a))*.03;hips.rotation.y=s*.12;hips.rotation.z=Math.cos(a)*.04;
    chest.rotation.y=-s*.12;
    B.thighL.rotation.x=-s*.65;B.thighR.rotation.x=s*.65;
    B.shinL.rotation.x=Math.max(0,Math.cos(a))*.9;B.shinR.rotation.x=Math.max(0,-Math.cos(a))*.9;
    B.shoulderL.rotation.x=.1+s*.55;B.shoulderR.rotation.x=-.5-s*.12;
    head.rotation.z=Math.cos(a)*.05;
  }else if(mode=='atk'){
    const p=(t%1.4)/1.4;
    B.shoulderR.rotation.x=key(p,[[0,-.5],[.25,-.3],[.4,-1.3],[.5,-1.3],[.8,-.5],[1,-.5]]);B.tool.rotation.x=key(p,[[0,1.57],[.25,3],[.5,3],[.8,1.57],[1,1.57]]);
    B.elbowR.rotation.x=key(p,[[0,-1],[.25,-1.5],[.4,-.2],[.5,-.2],[.8,-1],[1,-1]]);
    chest.rotation.x=.12;
    spine.rotation.y=key(p,[[0,0],[.25,.3],[.4,-.2],[.5,-.2],[.8,0],[1,0]]);
    jaw.rotation.x=0;
    B.shoulderL.rotation.x=key(p,[[0,.1],[.25,-.9],[.5,-.9],[.8,.1],[1,.1]]);B.elbowL.rotation.x=key(p,[[0,-.3],[.25,-.8],[.5,-.8],[.8,-.3],[1,-.3]]);
    B.thighL.rotation.x=-.35;B.thighR.rotation.x=.3;B.shinL.rotation.x=.3;B.shinR.rotation.x=.35;
    hips.position.y=.83;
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
