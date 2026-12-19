import { ASSET_MANIFEST, assetCssPosition } from '../game/alpha/assets';

/**
 * Sprite chibi (super deformed) recortado de uma sheet 4x2 do manifesto
 * Alpha atual. Quando a frente de arte publicar src/game/catalog/assets.ts
 * (ASSET_CATALOG/getAsset, SpriteRef{sheet,cols,rows,col,row}), basta trocar
 * a fonte aqui: backgroundSize cols*100% rows*100% e backgroundPosition
 * col/(cols-1)*100% row/(rows-1)*100% — o resto da UI não muda.
 * Chave desconhecida renderiza nada (fallback gracioso).
 */
export function AlphaSprite({
  assetKey,
  size = 96,
  className = '',
  title,
}: {
  assetKey: string;
  size?: number;
  className?: string;
  title?: string;
}) {
  const asset = ASSET_MANIFEST[assetKey];
  if (!asset) return null;
  return (
    <span
      role={title ? 'img' : undefined}
      aria-label={title}
      title={title}
      className={`inline-block shrink-0 bg-no-repeat drop-shadow-[0_4px_6px_rgba(0,0,0,0.55)] ${className}`}
      style={{
        width: size,
        height: size,
        backgroundImage: `url(${asset.sheet})`,
        backgroundSize: '400% 200%',
        backgroundPosition: assetCssPosition(asset),
      }}
    />
  );
}
