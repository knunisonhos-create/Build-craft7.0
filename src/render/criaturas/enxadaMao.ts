/**
 * Enxada 3D dos agricultores da vila, feita para ser filha direta do joint da mão direita (handR).
 *
 * Sistema local da mão: -Y segue o antebraço (para baixo quando o braço está solto).
 * - O cabo atravessa a mão (a mão segura o cabo entre y≈+0.12 e y≈-0.05).
 * - A lâmina fica na ponta de baixo do cabo, perpendicular a ele, e se estende para -Z local,
 *   que é o lado que aponta para o chão durante o golpe da animação 'enxada'.
 */

import * as THREE from 'three';

export const NOME_ENXADA = 'enxada';
export const COMPRIMENTO_CABO_ENXADA = 0.86;

export function criarMalhaEnxadaMao(): THREE.Group {
  const grp = new THREE.Group();
  grp.name = NOME_ENXADA;
  const matCabo = new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.9, flatShading: true });
  const matLamina = new THREE.MeshStandardMaterial({ color: 0x9aa4b0, roughness: 0.6, metalness: 0.35, flatShading: true });

  const topo = 0.14;
  const ponta = topo - COMPRIMENTO_CABO_ENXADA;
  const cabo = new THREE.Mesh(new THREE.BoxGeometry(0.05, COMPRIMENTO_CABO_ENXADA, 0.05), matCabo);
  cabo.name = 'enxada_cabo';
  cabo.position.set(0, (topo + ponta) * 0.5, 0);
  grp.add(cabo);

  // Lâmina: placa perpendicular ao cabo, descendo a partir da ponta (para -Z local)
  const lamina = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.24), matLamina);
  lamina.name = 'enxada_lamina';
  lamina.position.set(0, ponta + 0.02, -0.12);
  grp.add(lamina);

  grp.userData.pontaCaboY = ponta;
  return grp;
}
