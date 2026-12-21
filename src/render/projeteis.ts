/**
 * Projéteis de flecha em 3D (cena principal) e rajadas rápidas de partículas de impacto.
 * Usa geometrias e materiais compartilhados para evitar alocações de GPU por disparo.
 */

import * as THREE from 'three';

const EIXO_FRENTE = new THREE.Vector3(0, 0, -1);

export interface DadosProjetilFlecha {
  grupo: THREE.Group;
  pos: THREE.Vector3;
  posAnt: THREE.Vector3;
  vel: THREE.Vector3;
  dano: number;
  tempoVida: number;
}

export class SistemaProjeteisEImpactos {
  readonly grupo = new THREE.Group();
  readonly flechas: DadosProjetilFlecha[] = [];

  private readonly geoHaste: THREE.CylinderGeometry;
  private readonly geoPontaFerro: THREE.ConeGeometry;
  private readonly geoPontaMadeira: THREE.ConeGeometry;
  private readonly geoPena: THREE.BoxGeometry;
  private readonly matMadeira: THREE.MeshPhongMaterial;
  private readonly matFerro: THREE.MeshPhongMaterial;
  private readonly matPena: THREE.MeshPhongMaterial;

  private readonly maxParticulas = 96;
  private readonly posParticulas: Float32Array;
  private readonly corParticulas: Float32Array;
  private readonly velParticulas: Float32Array;
  private readonly vidaParticulas: Float32Array;
  private readonly geoParticulas: THREE.BufferGeometry;
  private readonly matParticulas: THREE.PointsMaterial;
  private readonly pontosParticulas: THREE.Points;
  private proxParticula = 0;

  constructor() {
    this.geoHaste = new THREE.CylinderGeometry(0.012, 0.012, 0.62, 6);
    this.geoHaste.rotateX(Math.PI * 0.5);
    this.geoHaste.translate(0, 0, -0.31);

    this.geoPontaFerro = new THREE.ConeGeometry(0.028, 0.11, 6);
    this.geoPontaFerro.rotateX(-Math.PI * 0.5);
    this.geoPontaFerro.translate(0, 0, -0.66);

    this.geoPontaMadeira = new THREE.ConeGeometry(0.016, 0.08, 6);
    this.geoPontaMadeira.rotateX(-Math.PI * 0.5);
    this.geoPontaMadeira.translate(0, 0, -0.64);

    this.geoPena = new THREE.BoxGeometry(0.008, 0.048, 0.14);
    this.geoPena.translate(0, 0.022, -0.09);

    this.matMadeira = new THREE.MeshPhongMaterial({ color: 0x8b5a2b, flatShading: true, shininess: 0 });
    this.matFerro = new THREE.MeshPhongMaterial({ color: 0xcbd5e1, flatShading: true, shininess: 24 });
    this.matPena = new THREE.MeshPhongMaterial({ color: 0xf1ece1, flatShading: true, shininess: 0 });

    this.posParticulas = new Float32Array(this.maxParticulas * 3);
    this.corParticulas = new Float32Array(this.maxParticulas * 3);
    this.velParticulas = new Float32Array(this.maxParticulas * 3);
    this.vidaParticulas = new Float32Array(this.maxParticulas);
    for (let i = 0; i < this.maxParticulas; i++) {
      this.posParticulas[i * 3 + 1] = -9999;
    }

    this.geoParticulas = new THREE.BufferGeometry();
    this.geoParticulas.setAttribute('position', new THREE.BufferAttribute(this.posParticulas, 3));
    this.geoParticulas.setAttribute('color', new THREE.BufferAttribute(this.corParticulas, 3));

    this.matParticulas = new THREE.PointsMaterial({
      size: 0.16,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.pontosParticulas = new THREE.Points(this.geoParticulas, this.matParticulas);
    this.pontosParticulas.frustumCulled = false;
    this.grupo.add(this.pontosParticulas);
  }

  dispararFlecha(
    origem: THREE.Vector3,
    direcao: THREE.Vector3,
    velocidade: number,
    dano: number,
    comFerro: boolean,
  ): void {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(this.geoHaste, this.matMadeira));
    g.add(new THREE.Mesh(comFerro ? this.geoPontaFerro : this.geoPontaMadeira, comFerro ? this.matFerro : this.matMadeira));
    for (let k = 0; k < 3; k++) {
      const p = new THREE.Mesh(this.geoPena, this.matPena);
      p.rotation.z = (k * Math.PI * 2) / 3;
      g.add(p);
    }

    const dirNorm = direcao.clone().normalize();
    const pos = origem.clone().addScaledVector(dirNorm, 0.55);
    g.position.copy(pos);
    g.quaternion.setFromUnitVectors(EIXO_FRENTE, dirNorm);
    this.grupo.add(g);

    this.flechas.push({
      grupo: g,
      pos,
      posAnt: pos.clone(),
      vel: dirNorm.multiplyScalar(velocidade),
      dano,
      tempoVida: 0,
    });
  }

  removerFlecha(idx: number): void {
    const f = this.flechas[idx];
    this.grupo.remove(f.grupo);
    this.flechas.splice(idx, 1);
  }

  orientarFlecha(f: DadosProjetilFlecha): void {
    const len = f.vel.length();
    if (len > 1e-4) {
      f.grupo.quaternion.setFromUnitVectors(EIXO_FRENTE, f.vel.clone().multiplyScalar(1 / len));
    }
    f.grupo.position.copy(f.pos);
  }

  emitirImpacto(x: number, y: number, z: number, corHex: number, quantidade = 10): void {
    const cor = new THREE.Color(corHex);
    for (let i = 0; i < quantidade; i++) {
      const idx = this.proxParticula;
      this.proxParticula = (this.proxParticula + 1) % this.maxParticulas;
      const k = idx * 3;
      this.posParticulas[k] = x + (Math.random() - 0.5) * 0.25;
      this.posParticulas[k + 1] = y + (Math.random() - 0.5) * 0.25;
      this.posParticulas[k + 2] = z + (Math.random() - 0.5) * 0.25;

      const ang = Math.random() * Math.PI * 2;
      const velH = 1.4 + Math.random() * 2.8;
      this.velParticulas[k] = Math.cos(ang) * velH;
      this.velParticulas[k + 1] = 1.6 + Math.random() * 2.6;
      this.velParticulas[k + 2] = Math.sin(ang) * velH;

      this.corParticulas[k] = cor.r;
      this.corParticulas[k + 1] = cor.g;
      this.corParticulas[k + 2] = cor.b;
      this.vidaParticulas[idx] = 0.28 + Math.random() * 0.22;
    }
    (this.geoParticulas.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.geoParticulas.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
  }

  atualizarParticulas(dt: number): void {
    let mudou = false;
    for (let i = 0; i < this.maxParticulas; i++) {
      if (this.vidaParticulas[i] <= 0) continue;
      mudou = true;
      this.vidaParticulas[i] -= dt;
      const k = i * 3;
      if (this.vidaParticulas[i] <= 0) {
        this.posParticulas[k + 1] = -9999;
        continue;
      }
      this.velParticulas[k + 1] -= 9.5 * dt;
      this.posParticulas[k] += this.velParticulas[k] * dt;
      this.posParticulas[k + 1] += this.velParticulas[k + 1] * dt;
      this.posParticulas[k + 2] += this.velParticulas[k + 2] * dt;
    }
    if (mudou) {
      (this.geoParticulas.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  limpar(): void {
    for (let i = this.flechas.length - 1; i >= 0; i--) {
      this.grupo.remove(this.flechas[i].grupo);
    }
    this.flechas.length = 0;
    for (let i = 0; i < this.maxParticulas; i++) {
      this.vidaParticulas[i] = 0;
      this.posParticulas[i * 3 + 1] = -9999;
    }
    (this.geoParticulas.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.limpar();
    this.geoHaste.dispose();
    this.geoPontaFerro.dispose();
    this.geoPontaMadeira.dispose();
    this.geoPena.dispose();
    this.matMadeira.dispose();
    this.matFerro.dispose();
    this.matPena.dispose();
    this.geoParticulas.dispose();
    this.matParticulas.dispose();
  }
}
