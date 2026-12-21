import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { SlotEquipamentoId, TipoItemId } from '../jogo/inventarioLogica';

interface PreviaPersonagem3DProps {
  equipados: Record<SlotEquipamentoId, TipoItemId | null>;
}

/**
 * Prévia 3D leve do personagem no menu de inventário.
 * Sem sombras, pixelRatio 1, materiais flat-shaded para manter alto FPS.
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
    escudo?: THREE.Object3D;
    mochila?: THREE.Object3D;
  }>({});

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const largura = 176;
    const altura = 224;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: 'low-power' });
    } catch {
      return;
    }
    renderer.setPixelRatio(1);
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
    camera.position.set(0, 1.38, 3.65);
    camera.lookAt(0, 0.98, 0);

    cena.add(new THREE.HemisphereLight(0xfff1d6, 0x243447, 1.25));
    const dir = new THREE.DirectionalLight(0xffdfb0, 1.4);
    dir.position.set(2.4, 3.8, 3.2);
    cena.add(dir);

    const mat = (cor: number) =>
      new THREE.MeshPhongMaterial({ color: cor, flatShading: true, shininess: 0 });

    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];
    const criarMesh = (geo: THREE.BufferGeometry, cor: number) => {
      geos.push(geo);
      const m = mat(cor);
      mats.push(m);
      return new THREE.Mesh(geo, m);
    };

    const heroi = new THREE.Group();
    cena.add(heroi);

    // Base sutil sob os pés
    const base = criarMesh(new THREE.CylinderGeometry(0.62, 0.68, 0.08, 6), 0x1e2c3a);
    base.position.y = 0.04;
    cena.add(base);

    // Pernas
    const pernaGeo = new THREE.BoxGeometry(0.22, 0.58, 0.22);
    const pernaE = criarMesh(pernaGeo, 0x3b4e66);
    pernaE.position.set(-0.16, 0.37, 0);
    const pernaD = criarMesh(pernaGeo, 0x3b4e66);
    pernaD.position.set(0.16, 0.37, 0);
    heroi.add(pernaE, pernaD);

    // Tronco
    const tronco = criarMesh(new THREE.BoxGeometry(0.56, 0.68, 0.32), 0x5c7356);
    tronco.position.set(0, 1.0, 0);
    heroi.add(tronco);

    // Braços
    const bracoGeo = new THREE.BoxGeometry(0.19, 0.56, 0.19);
    const bracoE = criarMesh(bracoGeo, 0xd8a882);
    bracoE.position.set(-0.4, 1.0, 0);
    const bracoD = criarMesh(bracoGeo, 0xd8a882);
    bracoD.position.set(0.4, 1.0, 0);
    heroi.add(bracoE, bracoD);

    // Cabeça + cabelo + olhos
    const cabeca = criarMesh(new THREE.BoxGeometry(0.46, 0.46, 0.44), 0xe2b690);
    cabeca.position.set(0, 1.58, 0);
    heroi.add(cabeca);

    const cabelo = criarMesh(new THREE.BoxGeometry(0.48, 0.15, 0.46), 0x4b321e);
    cabelo.position.set(0, 1.77, -0.02);
    heroi.add(cabelo);

    const olhoGeo = new THREE.BoxGeometry(0.06, 0.06, 0.03);
    const olhoE = criarMesh(olhoGeo, 0x1a1a1a);
    olhoE.position.set(-0.1, 1.6, 0.22);
    const olhoD = criarMesh(olhoGeo, 0x1a1a1a);
    olhoD.position.set(0.1, 1.6, 0.22);
    heroi.add(olhoE, olhoD);

    // ---- Meshes de equipamentos alternáveis ----
    const elmo = criarMesh(new THREE.CylinderGeometry(0.28, 0.32, 0.28, 6), 0x8f5b34);
    elmo.position.set(0, 1.76, 0);
    elmo.visible = false;
    heroi.add(elmo);

    const adorno = criarMesh(new THREE.OctahedronGeometry(0.1, 0), 0xf4c668);
    adorno.position.set(0.24, 1.52, 0.26);
    adorno.visible = false;
    heroi.add(adorno);

    const armadura = criarMesh(new THREE.BoxGeometry(0.62, 0.56, 0.38), 0x7c4f2d);
    armadura.position.set(0, 1.03, 0);
    armadura.visible = false;
    heroi.add(armadura);

    const botaGeo = new THREE.BoxGeometry(0.26, 0.24, 0.3);
    const botaE = criarMesh(botaGeo, 0x5c361c);
    botaE.position.set(-0.16, 0.18, 0.03);
    botaE.visible = false;
    const botaD = criarMesh(botaGeo, 0x5c361c);
    botaD.position.set(0.16, 0.18, 0.03);
    botaD.visible = false;
    heroi.add(botaE, botaD);

    const armaAdaga = new THREE.Group();
    const lamAdaga = criarMesh(new THREE.BoxGeometry(0.06, 0.34, 0.12), 0xc8d4e0);
    lamAdaga.position.set(0, 0.22, 0);
    const caboAdaga = criarMesh(new THREE.BoxGeometry(0.08, 0.14, 0.08), 0x5b3719);
    armaAdaga.add(lamAdaga, caboAdaga);
    armaAdaga.position.set(0.45, 0.78, 0.2);
    armaAdaga.rotation.x = 0.75;
    armaAdaga.visible = false;
    heroi.add(armaAdaga);

    const armaEspada = new THREE.Group();
    const lamEspada = criarMesh(new THREE.BoxGeometry(0.07, 0.76, 0.12), 0xdce4ec);
    lamEspada.position.set(0, 0.46, 0);
    const guardaEspada = criarMesh(new THREE.BoxGeometry(0.09, 0.06, 0.28), 0xc79b44);
    guardaEspada.position.set(0, 0.08, 0);
    const caboEspada = criarMesh(new THREE.BoxGeometry(0.08, 0.18, 0.08), 0x5b3719);
    caboEspada.position.set(0, -0.02, 0);
    armaEspada.add(lamEspada, guardaEspada, caboEspada);
    armaEspada.position.set(0.46, 0.78, 0.22);
    armaEspada.rotation.x = 0.65;
    armaEspada.visible = false;
    heroi.add(armaEspada);

    const escudo = criarMesh(new THREE.BoxGeometry(0.1, 0.56, 0.44), 0xa87c4b);
    escudo.position.set(-0.5, 0.96, 0.12);
    escudo.visible = false;
    heroi.add(escudo);

    const mochila = criarMesh(new THREE.BoxGeometry(0.44, 0.5, 0.24), 0x8a6642);
    mochila.position.set(0, 1.02, -0.28);
    mochila.visible = false;
    heroi.add(mochila);

    refsEquipRef.current = {
      elmo,
      adorno,
      armadura,
      botaE,
      botaD,
      armaAdaga,
      armaEspada,
      escudo,
      mochila,
    };

    // Sincroniza visibilidade inicial
    elmo.visible = Boolean(equipados.elmo);
    adorno.visible = Boolean(equipados.adorno);
    armadura.visible = Boolean(equipados.armadura);
    botaE.visible = Boolean(equipados.botas);
    botaD.visible = Boolean(equipados.botas);
    armaAdaga.visible = equipados.arma === 'adaga';
    armaEspada.visible = equipados.arma === 'espada';
    escudo.visible = Boolean(equipados.escudo);
    mochila.visible = Boolean(equipados.mochila);

    let rafId = 0;
    const t0 = performance.now();
    const animar = (agora: number) => {
      rafId = window.requestAnimationFrame(animar);
      if (contextoPerdido || renderer.getContext().isContextLost()) return;
      const t = (agora - t0) * 0.001;
      heroi.rotation.y = Math.sin(t * 0.7) * 0.45 + 0.18;
      heroi.position.y = Math.sin(t * 1.9) * 0.025;
      renderer.render(cena, camera);
    };
    rafId = window.requestAnimationFrame(animar);

    return () => {
      window.cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      const gl = renderer.getContext();
      renderer.dispose();
      try {
        if (!gl.isContextLost()) {
          gl.getExtension('WEBGL_lose_context')?.loseContext();
        }
      } catch {
        // ignora falha ao liberar contexto temporário
      }
      refsEquipRef.current = {};
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const r = refsEquipRef.current;
    if (r.elmo) r.elmo.visible = Boolean(equipados.elmo);
    if (r.adorno) r.adorno.visible = Boolean(equipados.adorno);
    if (r.armadura) r.armadura.visible = Boolean(equipados.armadura);
    if (r.botaE) r.botaE.visible = Boolean(equipados.botas);
    if (r.botaD) r.botaD.visible = Boolean(equipados.botas);
    if (r.armaAdaga) {
      r.armaAdaga.visible =
        equipados.arma === 'adaga' ||
        equipados.arma === 'adaga_ferro' ||
        equipados.arma === 'pederneira_pedra';
    }
    if (r.armaEspada) {
      r.armaEspada.visible =
        equipados.arma === 'espada' ||
        equipados.arma === 'espada_ferro' ||
        equipados.arma === 'machado_pedra' ||
        equipados.arma === 'pa_madeira' ||
        equipados.arma === 'martelo_pedra' ||
        equipados.arma === 'martelo_ferro' ||
        equipados.arma === 'foice_ferro' ||
        equipados.arma === 'lanca_madeira' ||
        equipados.arma === 'lanca_militar';
    }
    if (r.escudo) r.escudo.visible = Boolean(equipados.escudo);
    if (r.mochila) r.mochila.visible = Boolean(equipados.mochila);
  }, [equipados]);

  return (
    <div
      ref={containerRef}
      className="h-[224px] w-[176px] overflow-hidden rounded-lg"
      aria-label="Modelo 3D do personagem"
    />
  );
}
