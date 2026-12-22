/**
 * Sistema de chuva localizada na GPU (THREE.Points para cortinas distantes) +
 * chuveiro 3D em primeira pessoa (THREE.LineSegments com gotas alongadas)
 * centrado dinamicamente ao redor do jogador sempre que ele está próximo ou
 * dentro de uma zona de chuva ativa.
 */

import * as THREE from 'three';
import { mulberry32 } from '../gen/ruido';
import { MAX_ZONAS_CHUVA, type ZonaChuva } from '../jogo/mundoAtivo';
import { ELEV_MAX_META } from '../tipos';

const NUM_GOTAS_LOCAIS = 1100;
const RAIO_CHUVA_LOCAL = 24;
const ALTURA_CHUVA_LOCAL = 18;

export class SistemaChuva {
  readonly pontos: THREE.Points;
  readonly linhas: THREE.LineSegments;
  private readonly material: THREE.ShaderMaterial;
  private readonly geometria: THREE.BufferGeometry;
  private readonly geoLinhas: THREE.BufferGeometry;
  private readonly matLinhas: THREE.LineBasicMaterial;
  private readonly posLinhas: Float32Array;
  private readonly sementesLocais: Float32Array;
  private readonly vecZonas: THREE.Vector4[];
  private numZonas = 0;

  constructor(tamanhoMapa: number, mapaMeta: THREE.DataTexture, quantidade = 2200) {
    const rng = mulberry32(918273);
    const pos = new Float32Array(quantidade * 3);
    const seeds = new Float32Array(quantidade * 4);

    for (let i = 0; i < quantidade; i++) {
      pos[i * 3] = Math.sqrt(rng());
      pos[i * 3 + 1] = rng();
      pos[i * 3 + 2] = rng() * Math.PI * 2;

      seeds[i * 4] = rng() * Math.PI * 2;
      seeds[i * 4 + 1] = 0.85 + rng() * 0.45;
      seeds[i * 4 + 2] = i % MAX_ZONAS_CHUVA;
      seeds[i * 4 + 3] = 0.8 + rng() * 0.55;
    }

    this.vecZonas = Array.from({ length: MAX_ZONAS_CHUVA }, () => new THREE.Vector4(0, 0, 0, 0));

    this.geometria = new THREE.BufferGeometry();
    this.geometria.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.geometria.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTempo: { value: 0 },
        uVento: { value: new THREE.Vector2(1, 0.5) },
        uTamanhoMapa: { value: tamanhoMapa },
        uElevMax: { value: ELEV_MAX_META },
        uMapaMeta: { value: mapaMeta },
        uPixelRatio: { value: 1 },
        uZoom: { value: 1 },
        uNumZonas: { value: 0 },
        uZonas: { value: this.vecZonas },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTempo;
        uniform vec2 uVento;
        uniform float uTamanhoMapa;
        uniform float uElevMax;
        uniform sampler2D uMapaMeta;
        uniform float uPixelRatio;
        uniform float uZoom;
        uniform float uNumZonas;
        uniform vec4 uZonas[4];

        varying float vAlpha;
        varying float vAng;
        varying vec3 vCor;

        vec3 srgbParaLinear(vec3 c) {
          return pow(max(c, vec3(0.0)), vec3(2.2));
        }

        void main() {
          if (uNumZonas < 0.5) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 0.0;
            vAlpha = 0.0;
            return;
          }

          int zi = int(mod(aSeed.z, uNumZonas));
          vec4 zona = uZonas[0];
          if (zi == 1) zona = uZonas[1];
          else if (zi == 2) zona = uZonas[2];
          else if (zi == 3) zona = uZonas[3];

          if (zona.z <= 0.5 || zona.w <= 0.01) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 0.0;
            vAlpha = 0.0;
            return;
          }

          float raio = zona.z;
          float ang = position.z;
          float distDisk = position.x * raio;
          float vel = aSeed.y;
          float hMax = 16.0;
          float queda = mod(position.y * hMax - uTempo * 17.5 * vel + aSeed.x, hMax);
          float fracAlt = queda / hMax;

          vec2 ventoNorm = normalize(uVento + vec2(0.001, 0.001));
          vec2 posXZ = zona.xy + vec2(cos(ang), sin(ang)) * distDisk + ventoNorm * ((hMax - queda) * 0.14);

          vec2 uv = (posXZ + uTamanhoMapa * 0.5) / uTamanhoMapa;
          float yChao = 1.0;
          if (uv.x >= 0.01 && uv.x <= 0.99 && uv.y >= 0.01 && uv.y <= 0.99) {
            vec4 meta = texture2D(uMapaMeta, uv);
            float aByte = floor(meta.a * 255.0 + 0.5);
            yChao = aByte > 0.5 ? ((aByte - 1.0) / 254.0) * uElevMax : 0.0;
          }
          float wy = yChao + 0.25 + queda;

          float bordaDisk = smoothstep(raio, raio * 0.45, distDisk);
          float fadeVert = smoothstep(0.0, 0.10, fracAlt) * smoothstep(1.0, 0.80, fracAlt);

          vAlpha = bordaDisk * fadeVert * (0.45 + 0.35 * zona.w);
          vAng = -0.14 + uVento.x * 0.10;
          vCor = srgbParaLinear(vec3(0.80, 0.90, 1.0));

          gl_Position = projectionMatrix * modelViewMatrix * vec4(posXZ.x, wy, posXZ.y, 1.0);
          gl_PointSize = clamp(8.0 * uPixelRatio, 6.0, 14.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        varying float vAng;
        varying vec3 vCor;

        void main() {
          if (vAlpha <= 0.005) discard;
          vec2 c = gl_PointCoord - 0.5;
          float cs = cos(vAng);
          float sn = sin(vAng);
          vec2 rc = vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs);
          float distX = abs(rc.x);
          float distY = abs(rc.y);
          if (distX > 0.18 || distY > 0.48) discard;
          float corteX = 1.0 - smoothstep(0.06, 0.18, distX);
          float corteY = 1.0 - smoothstep(0.22, 0.48, distY);
          float alpha = corteX * corteY * vAlpha;
          if (alpha <= 0.005) discard;
          gl_FragColor = vec4(vCor, alpha);
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    this.pontos = new THREE.Points(this.geometria, this.material);
    this.pontos.frustumCulled = false;
    this.pontos.renderOrder = 8;
    this.pontos.visible = false;

    // Chuva 3D local com traços longos caindo ao redor do jogador (sempre visível em 1ª pessoa)
    const rngLocal = mulberry32(441987);
    this.posLinhas = new Float32Array(NUM_GOTAS_LOCAIS * 2 * 3);
    this.sementesLocais = new Float32Array(NUM_GOTAS_LOCAIS * 4);
    for (let i = 0; i < NUM_GOTAS_LOCAIS; i++) {
      this.sementesLocais[i * 4] = (rngLocal() * 2 - 1) * RAIO_CHUVA_LOCAL; // ox
      this.sementesLocais[i * 4 + 1] = rngLocal() * ALTURA_CHUVA_LOCAL;     // fase Y
      this.sementesLocais[i * 4 + 2] = (rngLocal() * 2 - 1) * RAIO_CHUVA_LOCAL; // oz
      this.sementesLocais[i * 4 + 3] = 0.85 + rngLocal() * 0.55;            // velocidade
    }
    this.geoLinhas = new THREE.BufferGeometry();
    this.geoLinhas.setAttribute('position', new THREE.BufferAttribute(this.posLinhas, 3));
    this.matLinhas = new THREE.LineBasicMaterial({
      color: 0xcbe4ff,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.linhas = new THREE.LineSegments(this.geoLinhas, this.matLinhas);
    this.linhas.frustumCulled = false;
    this.linhas.renderOrder = 9;
    this.linhas.visible = false;
  }

  definirZonas(zonas: ZonaChuva[], tamanhoMapa: number): void {
    const metade = tamanhoMapa * 0.5;
    const n = Math.min(MAX_ZONAS_CHUVA, zonas.length);
    this.numZonas = n;
    this.material.uniforms.uNumZonas.value = n;
    for (let i = 0; i < MAX_ZONAS_CHUVA; i++) {
      if (i < n) {
        const z = zonas[i];
        this.vecZonas[i].set(z.x - metade + 0.5, z.y - metade + 0.5, z.raio, z.intensidade);
      } else {
        this.vecZonas[i].set(0, 0, 0, 0);
      }
    }
  }

  atualizarMapa(tamanhoMapa: number, mapaMeta: THREE.DataTexture): void {
    this.material.uniforms.uTamanhoMapa.value = tamanhoMapa;
    this.material.uniforms.uMapaMeta.value = mapaMeta;
  }

  atualizar(
    tempo: number,
    ventoX: number,
    ventoZ: number,
    zoom: number,
    pixelRatio: number,
    visivel: boolean,
    centroX = 0,
    centroY = 2,
    centroZ = 0,
    intensidadeLocal = 0,
  ): void {
    const temZonas = visivel && this.numZonas > 0;
    this.pontos.visible = temZonas;
    if (temZonas) {
      const u = this.material.uniforms;
      u.uTempo.value = tempo;
      u.uVento.value.set(ventoX, ventoZ);
      u.uZoom.value = zoom;
      u.uPixelRatio.value = pixelRatio;
    }

    // Verifica se o jogador está dentro ou muito próximo de alguma zona de chuva
    let intensidade = intensidadeLocal;
    if (intensidade <= 0.01 && this.numZonas > 0) {
      for (let zi = 0; zi < this.numZonas; zi++) {
        const z = this.vecZonas[zi];
        if (z.z <= 0.5 || z.w <= 0.01) continue;
        const d = Math.hypot(centroX - z.x, centroZ - z.y);
        if (d < z.z + 10) {
          const fator = Math.max(0, Math.min(1, (z.z + 10 - d) / (z.z * 0.35 + 10)));
          intensidade = Math.max(intensidade, fator * z.w);
        }
      }
    }

    const mostrarLocal = visivel && intensidade > 0.02;
    this.linhas.visible = mostrarLocal;
    if (!mostrarLocal) return;

    this.matLinhas.opacity = Math.min(0.75, 0.28 + intensidade * 0.48);
    const velBase = 17.5;
    const compGota = 0.65 + intensidade * 0.45;
    const inclX = ventoX * 0.16;
    const inclZ = ventoZ * 0.16;
    const span = RAIO_CHUVA_LOCAL * 2;
    const yBase = centroY - 4.0;
    const ativas = Math.max(220, Math.floor(NUM_GOTAS_LOCAIS * (0.35 + 0.65 * intensidade)));

    for (let i = 0; i < NUM_GOTAS_LOCAIS; i++) {
      const pIdx = i * 6;
      if (i >= ativas) {
        this.posLinhas[pIdx] = 0;
        this.posLinhas[pIdx + 1] = -999;
        this.posLinhas[pIdx + 2] = 0;
        this.posLinhas[pIdx + 3] = 0;
        this.posLinhas[pIdx + 4] = -999;
        this.posLinhas[pIdx + 5] = 0;
        continue;
      }
      const ox = this.sementesLocais[i * 4];
      const faseY = this.sementesLocais[i * 4 + 1];
      const oz = this.sementesLocais[i * 4 + 2];
      const vel = this.sementesLocais[i * 4 + 3];

      const queda = ((faseY - tempo * velBase * vel) % ALTURA_CHUVA_LOCAL + ALTURA_CHUVA_LOCAL) % ALTURA_CHUVA_LOCAL;
      const wx = centroX + ((((ox + ventoX * tempo * 1.6) % span) + span + RAIO_CHUVA_LOCAL) % span) - RAIO_CHUVA_LOCAL;
      const wz = centroZ + ((((oz + ventoZ * tempo * 1.6) % span) + span + RAIO_CHUVA_LOCAL) % span) - RAIO_CHUVA_LOCAL;
      const wy = yBase + queda;

      this.posLinhas[pIdx] = wx;
      this.posLinhas[pIdx + 1] = wy;
      this.posLinhas[pIdx + 2] = wz;
      this.posLinhas[pIdx + 3] = wx + inclX;
      this.posLinhas[pIdx + 4] = wy + compGota;
      this.posLinhas[pIdx + 5] = wz + inclZ;
    }

    (this.geoLinhas.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.geometria.dispose();
    this.material.dispose();
    this.geoLinhas.dispose();
    this.matLinhas.dispose();
  }
}
