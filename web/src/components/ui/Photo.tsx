import { useState } from 'react';
import { Footprints } from 'lucide-react';

/** Asks the shop's picture server for a small picture instead of the full one. */
export function smallPhoto(src: string, px: number) {
  if (src.includes('static.nike.com')) return src.replace('/t_default/', `/w_${px},c_limit/`);
  if (src.includes('images.footlocker.com')) return `${src.split('?')[0]}?wid=${px}&hei=${px}&fmt=png-alpha`;
  return src;
}
/** Foot Locker's picture address for one of its own codes. If there is no picture it answers with a drawing of a shoe box. */
export const footLockerPhoto = (code: string) => `https://images.footlocker.com/is/image/EBFL2/${code.replace(/-/g, '').slice(-8)}`;

export function Photo({ src, name, size = 40, className = '' }: { src?: string | null; name: string; size?: number; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <span className={`inline-grid shrink-0 place-items-center overflow-hidden rounded-[10px] bg-[#f3f4f7] ${className}`} style={{ width: size, height: size }}>
      {src && failed !== src
        ? <img src={smallPhoto(src, size <= 64 ? 160 : 480)} alt={size > 100 ? name : ''} width={size} height={size} loading="lazy" decoding="async" className="h-full w-full object-contain mix-blend-multiply" onError={() => setFailed(src)} />
        : <Footprints size={Math.round(size * 0.45)} className="text-[#8b97ab]" aria-hidden />}
    </span>
  );
}
