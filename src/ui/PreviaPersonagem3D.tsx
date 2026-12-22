import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { SlotEquipamentoId, TipoItemId } from '../jogo/inventarioLogica';

interface PreviaPersonagem3DProps {
  equipados: Record<SlotEquipamentoId, TipoItemId | null>;
}

/**
 * Prévia 3D do personagem aventureiro no menu de equipamentos,
 * modelado no mesmo estilo hexagonal e texturizado 32×32 dos aldeões do jogo.
 * Suporta arrastar com o mouse para girar e reflete os equipamentos vestidos.
 */
export function PreviaPersonagem3D({ equipados }: PreviaPersonagem3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const refsEquipRef = useRef<{
    elmo?: THREE.Object3D;
    adorno?: THREE.Object3D;
    armadura?: THREE.Object3D;
    botaE?: THREE.Object3D;
    botaD?: THREE.Object3D;
    armaAdaga?: THREE.Object3D;
    armaEspada?: THREE.Object3D;
    armaMachado?: THREE.Object3D;
    armaPicareta?: THREE.Object3D;
    armaMartelo?: THREE.Object3D;
    armaLanca?: THREE.Object3D;
    armaArco?: THREE.Object3D;
    escudo?: THREE.Object3D;
    mochila?: THREE.Object3D;
  }>({});

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const largura = 188;
    const altura = 240;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: 'low-power' });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(largura, altura);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    let contextoPerdido = false;
    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      contextoPerdido = true;
    };
    const onContextRestored = () => {
      contextoPerdido = false;
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const cena = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, largura / altura, 0.1, 20);
    camera.position.set(0, 1.35, 3.85);
    camera.lookAt(0, 1.02, 0);

    cena.add(new THREE.HemisphereLight(0xfff1d6, 0x263648, 1.3));
    const dir = new THREE.DirectionalLight(0xffdfb0, 1.45);
    dir.position.set(2.5, 4.0, 3.2);
    cena.add(dir);
    const fill = new THREE.DirectionalLight(0x9ec5ff, 0.45);
    fill.position.set(-2.5, 1.8, -2.0);
    cena.add(fill);

    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];
    const texs: THREE.CanvasTexture[] = [];

    let seed = 19;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const n = (a: number) => (rnd() - 0.5) * 2 * a;

    const criarTex = (fn: (x: number, y: number) => [number, number, number], rep = 1) => {
      const c = document.createElement('canvas');
      c.width = 32;
      c.height = 32;
      const ctx = c.getContext('2d');
      if (ctx) {
        const im = ctx.createImageData(32, 32);
        for (let y = 0; y < 32; y++) {
          for (let x = 0; x < 32; x++) {
            const p = fn(x, y);
            const k = (y * 32 + x) * 4;
            im.data[k] = Math.max(0, Math.min(255, p[0]));
            im.data[k + 1] = Math.max(0, Math.min(255, p[1]));
            im.data[k + 2] = Math.max(0, Math.min(255, p[2]));
            im.data[k + 3] = 255;
          }
        }
        ctx.putImageData(im, 0, 0);
      }
      const t = new THREE.CanvasTexture(c);
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rep, rep);
      t.colorSpace = THREE.SRGBColorSpace;
      texs.push(t);
      return t;
    };

    const M = (fn: (x: number, y: number) => [number, number, number], rep = 1, extra?: THREE.MeshPhongMaterialParameters) => {
      const m = new THREE.MeshPhongMaterial({
        map: criarTex(fn, rep),
        flatShading: true,
        shininess: 0,
        specular: 0x000000,
        ...extra,
      });
      mats.push(m);
      return m;
    };

    const skin = M(() => {
      let v = n(10);
      if (rnd() < 0.04) v -= 20;
      if (rnd() < 0.03) v += 14;
      return [216 + v, 162 + v, 124 + v * 0.9];
    });
    const hair = M((x) => {
      const v = n(13) + Math.sin(x * 1.1) * 8;
      return [94 + v, 56 + v * 0.7, 34 + v * 0.5];
    });
    const tunic = M((x, y) => {
      const w = ((x >> 1) + (y >> 1)) % 2 ? 7 : -7;
      const v = n(8) + w;
      return [72 + v, 114 + v * 0.9, 68 + v * 0.6];
    });
    const vest = M((x, y) => {
      const w = (x + y) % 3 === 0 ? -8 : 4;
      const v = n(9) + w;
      return [122 + v, 78 + v * 0.7, 44 + v * 0.5];
    });
    const capeMat = M((_x, y) => {
      const w = y % 4 === 0 ? -10 : 0;
      const v = n(8) + w;
      return [138 + v, 46 + v * 0.6, 44 + v * 0.6];
    }, 1, { side: THREE.DoubleSide });
    const pants = M((x, y) => {
      const w = (x + y) % 2 ? 5 : -5;
      const v = n(8) + w;
      return [74 + v, 68 + v, 62 + v * 0.9];
    });
    const bootMat = M((_x, y) => {
      const v = n(10);
      if (y % 8 === 0) return [42, 28, 18];
      return [84 + v, 54 + v * 0.8, 32 + v * 0.6];
    });
    const beltMat = M((x, y) => {
      const v = n(8);
      if (x > 11 && x < 21 && y > 8 && y < 24) return [214 + v, 178 + v, 74];
      return [68 + v, 42 + v * 0.7, 24];
    });
    const woodMat = M((x, y) => {
      const g = Math.sin(x * 1.3 + Math.sin(y * 0.4) * 1.5) * 10;
      const v = n(8) + g;
      return [132 + v, 90 + v * 0.8, 52 + v * 0.5];
    });
    const ironMat = M(() => {
      const v = n(14);
      return [154 + v, 162 + v, 174 + v];
    }, 1, { shininess: 22 });
    const goldMat = M(() => {
      const v = n(10);
      return [222 + v, 180 + v * 0.8, 72 + v * 0.5];
    }, 1, { shininess: 28 });
    const eyeSide = M(() => [238 + n(6), 234 + n(6), 226]);
    const eyeCap = M((x, y) => {
      const dx = x - 16;
      const dy = y - 16;
      const q = dx * dx + dy * dy;
      if (q < 18) return [12, 10, 8];
      if (q < 84) return [56 + n(8), 118 + n(8), 92 + n(8)];
      return [240 + n(6), 236 + n(6), 228 + n(6)];
    });

    const hex = (
      pai: THREE.Object3D,
      rt: number,
      rb: number,
      h: number,
      m: THREE.Material | THREE.Material[],
      x = 0,
      y = 0,
      z = 0,
      sx = 1,
      sz = 1,
    ) => {
      const g = new THREE.CylinderGeometry(rt, rb, h, 6);
      geos.push(g);
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, 1, sz);
      pai.add(mesh);
      return mesh;
    };

    const heroi = new THREE.Group();
    cena.add(heroi);

    hex(cena, 0.72, 0.78, 0.1, ironMat, 0, 0.05, 0, 1, 1);

    const pernaE = new THREE.Group();
    pernaE.position.set(-0.17, 0.52, 0);
    hex(pernaE, 0.125, 0.115, 0.44, pants, 0, -0.02, 0, 1, 1.05);
    hex(pernaE, 0.135, 0.145, 0.28, bootMat, 0, -0.32, 0.03, 1.02, 1.25);
    heroi.add(pernaE);

    const pernaD = new THREE.Group();
    pernaD.position.set(0.17, 0.52, 0);
    hex(pernaD, 0.125, 0.115, 0.44, pants, 0, -0.02, 0, 1, 1.05);
    hex(pernaD, 0.135, 0.145, 0.28, bootMat, 0, -0.32, 0.03, 1.02, 1.25);
    heroi.add(pernaD);

    const torso = new THREE.Group();
    torso.position.set(0, 1.06, 0);
    heroi.add(torso);
    hex(torso, 0.34, 0.28, 0.66, tunic, 0, 0.04, 0, 1.05, 0.74);
    hex(torso, 0.29, 0.34, 0.22, tunic, 0, -0.34, 0, 1.04, 0.78);
    hex(torso, 0.31, 0.31, 0.11, beltMat, 0, -0.22, 0, 1.06, 0.78);
    hex(torso, 0.36, 0.32, 0.24, vest, 0, 0.24, 0, 1.06, 0.76);
    const alcaGeo = new THREE.BoxGeometry(0.1, 0.68, 0.52);
    geos.push(alcaGeo);
    const alca = new THREE.Mesh(alcaGeo, vest);
    alca.position.set(0, 0.04, 0.01);
    alca.rotation.z = -0.52;
    torso.add(alca);

    const capaGeo = new THREE.CylinderGeometry(0.28, 0.42, 0.78, 6, 1, true, Math.PI * 0.65, Math.PI * 0.7);
    geos.push(capaGeo);
    const capa = new THREE.Mesh(capaGeo, capeMat);
    capa.position.set(0, -0.02, -0.04);
    torso.add(capa);

    const cabeca = new THREE.Group();
    cabeca.position.set(0, 1.56, 0);
    heroi.add(cabeca);
    hex(cabeca, 0.11, 0.12, 0.16, skin, 0, -0.1, 0);
    hex(cabeca, 0.29, 0.26, 0.42, skin, 0, 0.14, 0, 1.02, 0.96);
    hex(cabeca, 0.045, 0.055, 0.11, skin, 0, 0.1, 0.26, 0.9, 1.1);
    const olhoGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.04, 6);
    geos.push(olhoGeo);
    for (const lado of [-1, 1]) {
      const olho = new THREE.Mesh(olhoGeo, [eyeSide, eyeCap, eyeSide]);
      olho.rotation.x = Math.PI / 2;
      olho.position.set(lado * 0.11, 0.16, 0.245);
      cabeca.add(olho);
    }
    hex(cabeca, 0.31, 0.32, 0.18, hair, 0, 0.34, -0.02, 1.05, 1.02);
    hex(cabeca, 0.28, 0.26, 0.26, hair, 0, 0.14, -0.14, 1.02, 0.65);

    const bracoE = new THREE.Group();
    bracoE.position.set(-0.41, 1.32, 0);
    heroi.add(bracoE);
    hex(bracoE, 0.11, 0.095, 0.32, tunic, 0, -0.14, 0);
    hex(bracoE, 0.092, 0.082, 0.26, vest, 0, -0.38, 0.02);
    hex(bracoE, 0.08, 0.075, 0.12, skin, 0, -0.54, 0.03);

    const bracoD = new THREE.Group();
    bracoD.position.set(0.41, 1.32, 0);
    heroi.add(bracoD);
    hex(bracoD, 0.11, 0.095, 0.32, tunic, 0, -0.14, 0);
    hex(bracoD, 0.092, 0.082, 0.26, vest, 0, -0.38, 0.02);
    hex(bracoD, 0.08, 0.075, 0.12, skin, 0, -0.54, 0.03);

    const elmo = new THREE.Group();
    hex(elmo, 0.32, 0.33, 0.22, ironMat, 0, 0.31, 0, 1.06, 1.04);
    hex(elmo, 0.06, 0.06, 0.16, goldMat, 0, 0.44, 0, 0.6, 1.6);
    cabeca.add(elmo);

    const adorno = new THREE.Group();
    hex(adorno, 0.24, 0.24, 0.07, goldMat, 0, 0.34, 0.06, 1.05, 0.85);
    torso.add(adorno);

    const armadura = new THREE.Group();
    hex(armadura, 0.37, 0.31, 0.56, ironMat, 0, 0.06, 0, 1.08, 0.8);
    torso.add(armadura);

    const botaE = hex(pernaE, 0.15, 0.16, 0.31, ironMat, 0, -0.32, 0.04, 1.04, 1.3);
    const botaD = hex(pernaD, 0.15, 0.16, 0.31, ironMat, 0, -0.32, 0.04, 1.04, 1.3);

    const mochila = new THREE.Group();
    mochila.position.set(0, 0.06, -0.32);
    const mCorpo = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.24), vest);
    geos.push(mCorpo.geometry);
    mochila.add(mCorpo);
    const rolo = hex(mochila, 0.1, 0.1, 0.44, capeMat, 0, 0.28, 0, 1, 1);
    rolo.rotation.z = Math.PI / 2;
    torso.add(mochila);

    const escudo = new THREE.Group();
    escudo.position.set(-0.14, -0.44, 0.16);
    escudo.rotation.y = -0.35;
    const escBase = hex(escudo, 0.34, 0.34, 0.08, woodMat, 0, 0, 0);
    escBase.rotation.x = Math.PI / 2;
    const escBossa = hex(escudo, 0.11, 0.11, 0.11, ironMat, 0, 0, 0.04);
    escBossa.rotation.x = Math.PI / 2;
    bracoE.add(escudo);

    const montarArma = (tipo: 'adaga' | 'espada' | 'machado' | 'picareta' | 'martelo' | 'lanca' | 'arco') => {
      const g = new THREE.Group();
      g.position.set(0.02, -0.54, 0.14);
      g.rotation.x = Math.PI * 0.36;
      if (tipo === 'adaga') {
        hex(g, 0.028, 0.028, 0.16, woodMat, 0, 0, 0);
        hex(g, 0.035, 0.008, 0.28, ironMat, 0, 0.22, 0);
      } else if (tipo === 'espada') {
        hex(g, 0.03, 0.03, 0.22, woodMat, 0, -0.02, 0);
        const guarda = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.055), goldMat);
        geos.push(guarda.geometry);
        guarda.position.set(0, 0.1, 0);
        g.add(guarda);
        hex(g, 0.042, 0.012, 0.68, ironMat, 0, 0.45, 0, 0.45, 1.2);
      } else if (tipo === 'machado') {
        hex(g, 0.032, 0.032, 0.62, woodMat, 0, 0.22, 0);
        const lamina = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.22), ironMat);
        geos.push(lamina.geometry);
        lamina.position.set(0, 0.46, 0.09);
        g.add(lamina);
      } else if (tipo === 'picareta') {
        hex(g, 0.03, 0.03, 0.62, woodMat, 0, 0.22, 0);
        const ponta = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.42), ironMat);
        geos.push(ponta.geometry);
        ponta.position.set(0, 0.5, 0);
        g.add(ponta);
      } else if (tipo === 'martelo') {
        hex(g, 0.034, 0.034, 0.6, woodMat, 0, 0.2, 0);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.28), ironMat);
        geos.push(cab.geometry);
        cab.position.set(0, 0.48, 0);
        g.add(cab);
      } else if (tipo === 'lanca') {
        hex(g, 0.028, 0.028, 1.15, woodMat, 0, 0.35, 0);
        hex(g, 0.045, 0.008, 0.26, ironMat, 0, 1.0, 0);
      } else if (tipo === 'arco') {
        const arcoMesh = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.028, 6, 12, Math.PI), woodMat);
        geos.push(arcoMesh.geometry);
        arcoMesh.rotation.z = -Math.PI / 2;
        arcoMesh.position.set(0, 0.18, 0.12);
        g.add(arcoMesh);
      }
      bracoD.add(g);
      return g;
    };

    const armaAdaga = montarArma('adaga');
    const armaEspada = montarArma('espada');
    const armaMachado = montarArma('machado');
    const armaPicareta = montarArma('picareta');
    const armaMartelo = montarArma('martelo');
    const armaLanca = montarArma('lanca');
    const armaArco = montarArma('arco');

    refsEquipRef.current = {
      elmo,
      adorno,
      armadura,
      botaE,
      botaD,
      armaAdaga,
      armaEspada,
      armaMachado,
      armaPicareta,
      armaMartelo,
      armaLanca,
      armaArco,
      escudo,
      mochila,
    };

    let arrastando = false;
    let ultimoX = 0;
    let rotUsuario = 0.25;
    const dom = renderer.domElement;
    dom.style.cursor = 'grab';
    const onDown = (e: PointerEvent) => {
      arrastando = true;
      ultimoX = e.clientX;
      dom.style.cursor = 'grabbing';
      dom.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!arrastando) return;
      rotUsuario += (e.clientX - ultimoX) * 0.015;
      ultimoX = e.clientX;
    };
    const onUp = (e: PointerEvent) => {
      arrastando = false;
      dom.style.cursor = 'grab';
      if (dom.hasPointerCapture(e.pointerId)) dom.releasePointerCapture(e.pointerId);
    };
    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerup', onUp);

    let frameId = 0;
    let t = 0;
    const animar = () => {
      frameId = requestAnimationFrame(animar);
      if (contextoPerdido) return;
      t += 0.018;
      if (!arrastando) {
        rotUsuario += 0.004;
      }
      heroi.rotation.y = rotUsuario;
      heroi.position.y = Math.sin(t * 2.1) * 0.018;
      bracoE.rotation.x = Math.sin(t * 2.0) * 0.05;
      bracoD.rotation.x = -Math.sin(t * 2.0) * 0.05;
      renderer.render(cena, camera);
    };
    animar();

    return () => {
      cancelAnimationFrame(frameId);
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerup', onUp);
      dom.removeEventListener('webglcontextlost', onContextLost);
      dom.removeEventListener('webglcontextrestored', onContextRestored);
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const tx of texs) tx.dispose();
      renderer.dispose();
      if (dom.parentElement === container) {
        container.removeChild(dom);
      }
    };
  }, []);

  useEffect(() => {
    const r = refsEquipRef.current;
    if (r.elmo) r.elmo.visible = equipados.elmo !== null;
    if (r.adorno) r.adorno.visible = equipados.adorno !== null;
    if (r.armadura) r.armadura.visible = equipados.armadura !== null;
    if (r.botaE) r.botaE.visible = equipados.botas !== null;
    if (r.botaD) r.botaD.visible = equipados.botas !== null;
    if (r.mochila) r.mochila.visible = equipados.mochila !== null;
    if (r.escudo) r.escudo.visible = equipados.escudo !== null;

    const arma = equipados.arma;
    if (r.armaAdaga) r.armaAdaga.visible = arma === 'adaga' || Boolean(arma?.startsWith('foice_'));
    if (r.armaEspada) r.armaEspada.visible = Boolean(arma?.startsWith('espada_'));
    if (r.armaMachado) r.armaMachado.visible = Boolean(arma?.startsWith('machado_'));
    if (r.armaPicareta) r.armaPicareta.visible = Boolean(arma?.startsWith('picareta_')) || arma === 'pa_madeira';
    if (r.armaMartelo) r.armaMartelo.visible = Boolean(arma?.startsWith('martelo_'));
    if (r.armaLanca) r.armaLanca.visible = Boolean(arma?.startsWith('lanca_'));
    if (r.armaArco) r.armaArco.visible = Boolean(arma?.startsWith('arco_'));
  }, [equipados]);

  return (
    <div
      ref={containerRef}
      className="flex h-[240px] w-[188px] items-center justify-center rounded-xl border border-amber-200/20 bg-gradient-to-b from-[#172634] via-[#101c28] to-[#0b131c] shadow-inner"
      title="Arraste para girar o aventureiro"
    />
  );
}
