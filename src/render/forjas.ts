/**
 * Gerenciador 3D das duas forjas construíveis no mundo:
 * - Forja de Cobre (forja_cobre): fornalha de pedra e argila com cadinho de cobre e chaminé média.
 * - Forja de Ferro (forja_ferro): alto-forno escuro reforçado com cintas metálicas, brasa branca-laranja e bigorna ao lado.
 */

import * as THREE from 'three';
import type { TipoForja } from '../jogo/recursosForjasLogica';

export interface InstanciaForja3D {
  id: string;
  tipo: TipoForja;
  x: number;
  y: number;
  z: number;
  yaw: number;
  grupo: THREE.Group;
  alvos: THREE.Object3D[];
  chama: THREE.Mesh;
  fumacas: THREE.Mesh[];
  geometrias: THREE.BufferGeometry[];
}

export class GerenciadorForjas {
  readonly grupo = new THREE.Group();
  private readonly forjas = new Map<string, InstanciaForja3D>();
  private readonly matPedraCobre = new THREE.MeshStandardMaterial({
    color: 0x9c6548,
    roughness: 0.92,
    metalness: 0.08,
    flatShading: true,
  });
  private readonly matCobre = new THREE.MeshStandardMaterial({
    color: 0xd9783c,
    roughness: 0.45,
    metalness: 0.55,
    flatShading: true,
  });
  private readonly matAltoForno = new THREE.MeshStandardMaterial({
    color: 0x434a54,
    roughness: 0.88,
    metalness: 0.22,
    flatShading: true,
  });
  private readonly matFerro = new THREE.MeshStandardMaterial({
    color: 0x8b98a8,
    roughness: 0.42,
    metalness: 0.68,
    flatShading: true,
  });
  private readonly matEscuro = new THREE.MeshStandardMaterial({
    color: 0x201714,
    roughness: 0.98,
    flatShading: true,
  });
  private readonly matFogoCobre = new THREE.MeshBasicMaterial({ color: 0xff8c2b });
  private readonly matFogoFerro = new THREE.MeshBasicMaterial({ color: 0xffe082 });
  private readonly matFumaca = new THREE.MeshBasicMaterial({
    color: 0x9aa3ad,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  private readonly matMadeira = new THREE.MeshStandardMaterial({
    color: 0x9b6436,
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  });
  private readonly matMadeiraEscura = new THREE.MeshStandardMaterial({
    color: 0x613b1c,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });
  private readonly matCouroMesa = new THREE.MeshStandardMaterial({
    color: 0x7a4925,
    roughness: 0.85,
    flatShading: true,
  });
  private readonly matPedraCulinaria = new THREE.MeshStandardMaterial({ color: 0x7d756c, roughness: 0.95, flatShading: true });
  private readonly matFerroCulinaria = new THREE.MeshStandardMaterial({ color: 0x3c3f45, roughness: 0.5, metalness: 0.6, flatShading: true });
  private readonly matSopaRoxa = new THREE.MeshStandardMaterial({ color: 0x8a3fd0, roughness: 0.4, flatShading: true });
  private readonly matCogumelo = new THREE.MeshStandardMaterial({ color: 0xd9684f, roughness: 0.8, flatShading: true });
  private readonly matTabuaCorte = new THREE.MeshStandardMaterial({ color: 0xd2a56a, roughness: 0.85, flatShading: true });
  private readonly matTijoloForno = new THREE.MeshStandardMaterial({ color: 0xb4553a, roughness: 0.9, flatShading: true });
  private readonly matTijoloFornoClaro = new THREE.MeshStandardMaterial({ color: 0xd2704c, roughness: 0.88, flatShading: true });
  private readonly matBasePedraForno = new THREE.MeshStandardMaterial({ color: 0x7d756c, roughness: 0.96, flatShading: true });
  private readonly matBrasaForno = new THREE.MeshBasicMaterial({ color: 0xffb347 });
  private readonly matHitbox = new THREE.MeshBasicMaterial({ visible: false });

  adicionarForja(
    id: string,
    tipo: TipoForja,
    x: number,
    y: number,
    z: number,
    yaw: number,
  ): InstanciaForja3D {
    const existente = this.forjas.get(id);
    if (existente) return existente;

    const grupo = new THREE.Group();
    grupo.position.set(x, y, z);
    grupo.rotation.y = yaw;
    const geos: THREE.BufferGeometry[] = [];
    const alvos: THREE.Object3D[] = [];

    const marcar = (obj: THREE.Object3D) => {
      obj.userData.forjaId = id;
      obj.userData.forjaTipo = tipo;
      alvos.push(obj);
      return obj;
    };

    if (tipo === 'mesa_artesanato') {
      // Tampo robusto da bancada de artesanato
      const gTampo = new THREE.BoxGeometry(1.56, 0.14, 0.92);
      geos.push(gTampo);
      const mTampo = new THREE.Mesh(gTampo, this.matMadeira);
      mTampo.position.y = 0.88;
      mTampo.castShadow = true;
      mTampo.receiveShadow = true;
      grupo.add(marcar(mTampo));

      // Prateleira inferior
      const gPrat = new THREE.BoxGeometry(1.36, 0.08, 0.72);
      geos.push(gPrat);
      const mPrat = new THREE.Mesh(gPrat, this.matMadeiraEscura);
      mPrat.position.y = 0.28;
      mPrat.castShadow = true;
      mPrat.receiveShadow = true;
      grupo.add(marcar(mPrat));

      // 4 pernas
      const gPerna = new THREE.BoxGeometry(0.14, 0.86, 0.14);
      geos.push(gPerna);
      for (const [px, pz] of [[-0.64, -0.34], [0.64, -0.34], [-0.64, 0.34], [0.64, 0.34]]) {
        const mP = new THREE.Mesh(gPerna, this.matMadeiraEscura);
        mP.position.set(px, 0.43, pz);
        mP.castShadow = true;
        mP.receiveShadow = true;
        grupo.add(marcar(mP));
      }

      // Tapete de couro / ferramentas sobre o tampo
      const gCouro = new THREE.BoxGeometry(0.56, 0.03, 0.46);
      geos.push(gCouro);
      const mCouro = new THREE.Mesh(gCouro, this.matCouroMesa);
      mCouro.position.set(-0.28, 0.965, 0.02);
      grupo.add(marcar(mCouro));

      const gFerr = new THREE.BoxGeometry(0.32, 0.06, 0.10);
      geos.push(gFerr);
      const mFerr = new THREE.Mesh(gFerr, this.matFerro);
      mFerr.position.set(0.36, 0.98, -0.10);
      mFerr.rotation.y = 0.42;
      grupo.add(marcar(mFerr));

      const gHit = new THREE.BoxGeometry(1.72, 1.25, 1.12);
      geos.push(gHit);
      const mHit = new THREE.Mesh(gHit, this.matHitbox);
      mHit.position.y = 0.62;
      grupo.add(marcar(mHit));

      // Chama invisível só para satisfazer a interface comum
      const gChamaVazia = new THREE.BoxGeometry(0.01, 0.01, 0.01);
      geos.push(gChamaVazia);
      const chamaVazia = new THREE.Mesh(gChamaVazia, this.matHitbox);
      chamaVazia.visible = false;
      grupo.add(chamaVazia);

      this.grupo.add(grupo);
      const inst: InstanciaForja3D = {
        id,
        tipo,
        x,
        y,
        z,
        yaw,
        grupo,
        alvos,
        chama: chamaVazia,
        fumacas: [],
        geometrias: geos,
      };
      this.forjas.set(id, inst);
      return inst;
    }

    if (tipo === 'bancada_culinaria') {
      const caixa = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
        const g = new THREE.BoxGeometry(w, h, d);
        geos.push(g);
        const m = new THREE.Mesh(g, mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        grupo.add(marcar(m));
        return m;
      };
      // Tampo da bancada de cozinha
      caixa(1.62, 0.12, 0.92, this.matMadeira, 0, 0.86, 0);
      // Armário inferior
      caixa(1.44, 0.76, 0.76, this.matMadeiraEscura, 0, 0.40, 0);
      // Portas do armário com puxadores
      caixa(0.62, 0.58, 0.04, this.matMadeira, -0.36, 0.40, 0.39);
      caixa(0.62, 0.58, 0.04, this.matMadeira, 0.36, 0.40, 0.39);
      caixa(0.06, 0.12, 0.04, this.matFerroCulinaria, -0.10, 0.42, 0.42);
      caixa(0.06, 0.12, 0.04, this.matFerroCulinaria, 0.10, 0.42, 0.42);
      // Fogão a lenha de pedra no lado esquerdo
      caixa(0.58, 0.22, 0.62, this.matPedraCulinaria, -0.46, 1.03, 0);
      caixa(0.34, 0.12, 0.04, this.matEscuro, -0.46, 1.0, 0.31);
      const gChama = new THREE.ConeGeometry(0.09, 0.16, 5);
      geos.push(gChama);
      const chama = new THREE.Mesh(gChama, this.matFogoCobre);
      chama.position.set(-0.46, 1.0, 0.30);
      grupo.add(chama);
      // Panela sobre o fogão com sopa roxa
      const gPanela = new THREE.CylinderGeometry(0.2, 0.17, 0.22, 8);
      geos.push(gPanela);
      const panela = new THREE.Mesh(gPanela, this.matFerroCulinaria);
      panela.position.set(-0.46, 1.25, 0);
      panela.castShadow = true;
      grupo.add(marcar(panela));
      const gSopa = new THREE.CylinderGeometry(0.17, 0.17, 0.03, 8);
      geos.push(gSopa);
      const sopa = new THREE.Mesh(gSopa, this.matSopaRoxa);
      sopa.position.set(-0.46, 1.36, 0);
      grupo.add(marcar(sopa));
      caixa(0.26, 0.04, 0.04, this.matMadeiraEscura, -0.22, 1.3, 0.02);
      // Tábua de corte, faca, cogumelos e amoras sobre o tampo
      caixa(0.56, 0.04, 0.46, this.matTabuaCorte, 0.42, 0.94, 0.04);
      caixa(0.30, 0.02, 0.06, this.matFerroCulinaria, 0.46, 0.97, -0.10);
      const gCog = new THREE.SphereGeometry(0.07, 6, 4);
      geos.push(gCog);
      for (const [cx, cz, cor] of [[0.30, 0.12, this.matCogumelo], [0.44, 0.18, this.matCogumelo]] as Array<[number, number, THREE.Material]>) {
        const c = new THREE.Mesh(gCog, cor);
        c.position.set(cx, 0.99, cz);
        grupo.add(marcar(c));
      }
      const gAmora = new THREE.SphereGeometry(0.045, 6, 4);
      geos.push(gAmora);
      for (const [ax, az] of [[0.56, 0.14], [0.62, 0.08], [0.52, 0.06]]) {
        const a = new THREE.Mesh(gAmora, this.matSopaRoxa);
        a.position.set(ax, 0.985, az);
        grupo.add(marcar(a));
      }
      // Tigela de madeira
      const gTigela = new THREE.CylinderGeometry(0.13, 0.08, 0.1, 8);
      geos.push(gTigela);
      const tigela = new THREE.Mesh(gTigela, this.matMadeira);
      tigela.position.set(0.02, 0.97, 0.18);
      grupo.add(marcar(tigela));
      // Prateleira traseira com potes
      caixa(1.2, 0.05, 0.22, this.matMadeiraEscura, 0, 1.62, -0.40);
      caixa(0.07, 0.7, 0.07, this.matMadeiraEscura, -0.56, 1.27, -0.42);
      caixa(0.07, 0.7, 0.07, this.matMadeiraEscura, 0.56, 1.27, -0.42);
      const gPote = new THREE.CylinderGeometry(0.07, 0.06, 0.16, 6);
      geos.push(gPote);
      for (const [px, mat] of [[-0.34, this.matCogumelo], [0.0, this.matSopaRoxa], [0.34, this.matTabuaCorte]] as Array<[number, THREE.Material]>) {
        const pote = new THREE.Mesh(gPote, mat);
        pote.position.set(px, 1.725, -0.40);
        grupo.add(marcar(pote));
      }

      const gHit = new THREE.BoxGeometry(1.8, 1.9, 1.15);
      geos.push(gHit);
      const mHit = new THREE.Mesh(gHit, this.matHitbox);
      mHit.position.y = 0.95;
      grupo.add(marcar(mHit));

      this.grupo.add(grupo);
      const inst: InstanciaForja3D = {
        id,
        tipo,
        x,
        y,
        z,
        yaw,
        grupo,
        alvos,
        chama,
        fumacas: [],
        geometrias: geos,
      };
      this.forjas.set(id, inst);
      return inst;
    }

    if (tipo === 'forno_tijolos_profissional') {
      const caixa = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
        const g = new THREE.BoxGeometry(w, h, d);
        geos.push(g);
        const m = new THREE.Mesh(g, mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        grupo.add(marcar(m));
        return m;
      };
      const cilindro = (
        rt: number,
        rb: number,
        h: number,
        seg: number,
        mat: THREE.Material,
        x: number,
        y: number,
        z: number,
      ) => {
        const g = new THREE.CylinderGeometry(rt, rb, h, seg);
        geos.push(g);
        const m = new THREE.Mesh(g, mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        grupo.add(marcar(m));
        return m;
      };
      // Base de pedra
      cilindro(1.02, 1.1, 0.18, 8, this.matBasePedraForno, 0, 0.09, 0);
      // Corpo quadrado de tijolos com fiadas alternadas
      caixa(1.5, 0.26, 1.4, this.matTijoloForno, 0, 0.31, 0);
      caixa(1.46, 0.26, 1.36, this.matTijoloFornoClaro, 0, 0.57, 0);
      caixa(1.42, 0.26, 1.32, this.matTijoloForno, 0, 0.83, 0);
      // Cúpula de tijolos
      cilindro(0.52, 0.86, 0.34, 8, this.matTijoloFornoClaro, 0, 1.13, 0);
      cilindro(0.24, 0.54, 0.26, 8, this.matTijoloForno, 0, 1.43, 0);
      // Chaminé traseira de tijolos
      caixa(0.34, 0.95, 0.34, this.matTijoloForno, 0.42, 1.55, -0.42);
      caixa(0.42, 0.1, 0.42, this.matTijoloFornoClaro, 0.42, 2.05, -0.42);
      // Boca frontal arqueada com brasa e chama
      caixa(0.62, 0.52, 0.08, this.matEscuro, 0, 0.5, 0.69);
      caixa(0.74, 0.1, 0.1, this.matTijoloFornoClaro, 0, 0.8, 0.7);
      caixa(0.1, 0.56, 0.1, this.matTijoloFornoClaro, -0.34, 0.5, 0.7);
      caixa(0.1, 0.56, 0.1, this.matTijoloFornoClaro, 0.34, 0.5, 0.7);
      const gBrasa = new THREE.BoxGeometry(0.46, 0.08, 0.06);
      geos.push(gBrasa);
      const brasa = new THREE.Mesh(gBrasa, this.matBrasaForno);
      brasa.position.set(0, 0.29, 0.71);
      grupo.add(marcar(brasa));
      const gChama = new THREE.ConeGeometry(0.14, 0.3, 6);
      geos.push(gChama);
      const chama = new THREE.Mesh(gChama, this.matFogoCobre);
      chama.position.set(0, 0.46, 0.72);
      grupo.add(chama);
      // Tijolos empilhados ao lado
      caixa(0.3, 0.1, 0.16, this.matTijoloFornoClaro, -0.95, 0.23, 0.35);
      caixa(0.3, 0.1, 0.16, this.matTijoloForno, -0.95, 0.33, 0.38);

      const gHit = new THREE.BoxGeometry(2.1, 2.2, 1.7);
      geos.push(gHit);
      const mHit = new THREE.Mesh(gHit, this.matHitbox);
      mHit.position.y = 1.05;
      grupo.add(marcar(mHit));

      this.grupo.add(grupo);
      const inst: InstanciaForja3D = {
        id,
        tipo,
        x,
        y,
        z,
        yaw,
        grupo,
        alvos,
        chama,
        fumacas: [],
        geometrias: geos,
      };
      this.forjas.set(id, inst);
      return inst;
    }

    const ehFerro = tipo === 'forja_ferro';
    const matCorpo = ehFerro ? this.matAltoForno : this.matPedraCobre;
    const matMetal = ehFerro ? this.matFerro : this.matCobre;

    // Base hexagonal sólida
    const gBase = new THREE.CylinderGeometry(0.84, 0.92, 0.24, 6);
    geos.push(gBase);
    const mBase = new THREE.Mesh(gBase, matCorpo);
    mBase.position.y = 0.12;
    mBase.castShadow = true;
    mBase.receiveShadow = true;
    grupo.add(marcar(mBase));

    // Corpo principal da forja
    const altCorpo = ehFerro ? 1.18 : 0.92;
    const gCorpo = new THREE.CylinderGeometry(ehFerro ? 0.62 : 0.56, 0.78, altCorpo, 6);
    geos.push(gCorpo);
    const mCorpo = new THREE.Mesh(gCorpo, matCorpo);
    mCorpo.position.y = 0.24 + altCorpo * 0.5;
    mCorpo.castShadow = true;
    mCorpo.receiveShadow = true;
    grupo.add(marcar(mCorpo));

    // Cinta metálica reforçando o corpo
    const gCinta = new THREE.CylinderGeometry(0.73, 0.75, 0.12, 6);
    geos.push(gCinta);
    const mCinta = new THREE.Mesh(gCinta, matMetal);
    mCinta.position.y = 0.62;
    grupo.add(marcar(mCinta));

    // Chaminé
    const altCham = ehFerro ? 0.95 : 0.58;
    const gCham = new THREE.CylinderGeometry(0.24, 0.34, altCham, 6);
    geos.push(gCham);
    const mCham = new THREE.Mesh(gCham, matCorpo);
    mCham.position.y = 0.24 + altCorpo + altCham * 0.5 - 0.06;
    mCham.castShadow = true;
    grupo.add(marcar(mCham));

    // Boca frontal escura + brasa/chama
    const gBoca = new THREE.BoxGeometry(0.46, 0.38, 0.22);
    geos.push(gBoca);
    const mBoca = new THREE.Mesh(gBoca, this.matEscuro);
    mBoca.position.set(0, 0.48, 0.68);
    grupo.add(marcar(mBoca));

    const gChama = new THREE.ConeGeometry(0.18, 0.28, 5);
    geos.push(gChama);
    const chama = new THREE.Mesh(gChama, ehFerro ? this.matFogoFerro : this.matFogoCobre);
    chama.position.set(0, 0.44, 0.70);
    grupo.add(chama);

    // Detalhe lateral: bigorna de ferro na Forja de Ferro ou cadinho de cobre na Forja de Cobre
    if (ehFerro) {
      const gBigBase = new THREE.BoxGeometry(0.36, 0.38, 0.30);
      const gBigTopo = new THREE.BoxGeometry(0.58, 0.18, 0.34);
      geos.push(gBigBase, gBigTopo);
      const mBigBase = new THREE.Mesh(gBigBase, this.matFerro);
      mBigBase.position.set(0.95, 0.19, 0.18);
      mBigBase.castShadow = true;
      const mBigTopo = new THREE.Mesh(gBigTopo, this.matFerro);
      mBigTopo.position.set(0.95, 0.46, 0.18);
      mBigTopo.castShadow = true;
      grupo.add(marcar(mBigBase), marcar(mBigTopo));
    } else {
      const gCadinho = new THREE.CylinderGeometry(0.24, 0.18, 0.34, 6);
      geos.push(gCadinho);
      const mCadinho = new THREE.Mesh(gCadinho, this.matCobre);
      mCadinho.position.set(0.86, 0.17, 0.24);
      mCadinho.castShadow = true;
      grupo.add(marcar(mCadinho));
    }

    // Fumaça animada
    const fumacas: THREE.Mesh[] = [];
    const gFum = new THREE.DodecahedronGeometry(0.18, 0);
    geos.push(gFum);
    for (let i = 0; i < 3; i++) {
      const fm = new THREE.Mesh(gFum, this.matFumaca);
      fm.position.set(0, 0.24 + altCorpo + altCham + i * 0.34, 0);
      grupo.add(fm);
      fumacas.push(fm);
    }

    // Hitbox generosa para facilitar interação com E
    const gHit = new THREE.BoxGeometry(2.1, 1.9, 1.9);
    geos.push(gHit);
    const mHit = new THREE.Mesh(gHit, this.matHitbox);
    mHit.position.set(0.2, 0.95, 0);
    grupo.add(marcar(mHit));

    this.grupo.add(grupo);
    const inst: InstanciaForja3D = {
      id,
      tipo,
      x,
      y,
      z,
      yaw,
      grupo,
      alvos,
      chama,
      fumacas,
      geometrias: geos,
    };
    this.forjas.set(id, inst);
    return inst;
  }

  obterAlvosRaycast(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    for (const f of this.forjas.values()) {
      for (const a of f.alvos) out.push(a);
    }
    return out;
  }

  buscarForjaAlvo(raycaster: THREE.Raycaster, alcance = 4.6): InstanciaForja3D | null {
    const alvos = this.obterAlvosRaycast();
    if (alvos.length === 0) return null;
    const hits = raycaster.intersectObjects(alvos, false);
    if (hits.length === 0 || hits[0].distance > alcance) return null;
    const id = hits[0].object.userData?.forjaId as string | undefined;
    if (!id) return null;
    return this.forjas.get(id) ?? null;
  }

  atualizar(tempo: number): void {
    for (const f of this.forjas.values()) {
      const pulso = 0.88 + Math.sin(tempo * 11 + f.x) * 0.16;
      f.chama.scale.set(pulso, 0.85 + Math.cos(tempo * 14 + f.z) * 0.22, pulso);
      const yTopo = f.tipo === 'forja_ferro' ? 2.3 : 1.7;
      for (let i = 0; i < f.fumacas.length; i++) {
        const fase = (tempo * 0.45 + i * 0.33 + f.x * 0.1) % 1;
        const fm = f.fumacas[i];
        fm.position.y = yTopo + fase * 1.15;
        fm.position.x = Math.sin(tempo * 1.5 + i) * 0.12 * fase;
        const s = 0.65 + fase * 1.1;
        fm.scale.setScalar(s);
      }
    }
  }

  limpar(): void {
    for (const f of this.forjas.values()) {
      this.grupo.remove(f.grupo);
      for (const g of f.geometrias) g.dispose();
    }
    this.forjas.clear();
  }

  dispose(): void {
    this.limpar();
    this.matPedraCobre.dispose();
    this.matCobre.dispose();
    this.matAltoForno.dispose();
    this.matFerro.dispose();
    this.matEscuro.dispose();
    this.matFogoCobre.dispose();
    this.matFogoFerro.dispose();
    this.matFumaca.dispose();
    this.matHitbox.dispose();
  }
}
