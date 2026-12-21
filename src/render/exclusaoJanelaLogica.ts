/**
 * Regra de exclusão da janela inicial fixa no streaming.
 * Chunks dentro da caixa de exclusão são desenhados pela janela inicial; se a malha fixa
 * de um deles for removida (aplanamento da vila/acampamento), ele é "liberado" e passa a
 * ser desenhado pelo streaming — caso contrário ficaria sem chão.
 */
export interface CaixaExclusao {
  cxMin: number;
  cxMax: number;
  czMin: number;
  czMax: number;
}

export function chunkDentroExclusaoJanela(
  ex: CaixaExclusao | null,
  cx: number,
  cz: number,
  liberados: ReadonlySet<string>,
): boolean {
  if (!ex) return false;
  if (liberados.has(`${cx},${cz}`)) return false;
  return cx >= ex.cxMin && cx <= ex.cxMax && cz >= ex.czMin && cz <= ex.czMax;
}

/**
 * Converte o centro guardado em userData.cx/cz de uma malha da janela inicial para
 * coordenadas GLOBAIS de mundo. As malhas usam coordenadas globais e o grupo é deslocado
 * por offsetCena, então userData = centro global + offsetCena (a origem da janela já está
 * embutida no offset; somá-la de novo deslocava a busca e nenhum chunk era removido).
 */
export function centroGlobalChunkJanela(centroUserData: number, offsetCena: number): number {
  return centroUserData - offsetCena;
}
