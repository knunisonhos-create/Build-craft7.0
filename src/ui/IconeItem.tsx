import { useMemo } from 'react';
import { CATALOGO_ITENS, type TipoItemId } from '../jogo/inventarioLogica';
import { obterDataUrlSpritePixelArt } from './pixelArtSprites';

interface IconeItemProps {
  itemId: TipoItemId;
  className?: string;
}

export function IconeItem({ itemId, className = 'h-9 w-9' }: IconeItemProps) {
  const src = useMemo(() => obterDataUrlSpritePixelArt(itemId), [itemId]);
  const nome = CATALOGO_ITENS[itemId]?.nome ?? itemId;

  return (
    <img
      src={src}
      alt={nome}
      draggable={false}
      style={{ imageRendering: 'pixelated' }}
      className={`select-none object-contain drop-shadow-[0_2px_2px_rgba(0,0,0,0.65)] ${className}`}
    />
  );
}
