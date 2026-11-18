import { Link2 } from 'lucide-react';
import type { Pin } from '@/lib/data';
import { publicPinUrl } from '@/lib/pin-links';

export function LinkPinPreview({ pin }: { pin: Pick<Pin, 'img' | 'title' | 'description' | 'link' | 'siteName'> }) {
  const url = publicPinUrl(pin.link ?? '');
  const image = publicPinUrl(pin.img ?? '', 4096);
  return <div className="overflow-hidden rounded-[14px] border border-espresso/10 bg-card text-espresso" data-testid="link-pin-preview">
    {image && <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" className="max-h-[360px] w-full object-cover"
      onError={e => { e.currentTarget.style.display = 'none'; }} onLoad={e => { e.currentTarget.style.display = 'block'; }} />}
    <div className="p-3">
      <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-cocoa"><Link2 className="h-3.5 w-3.5 shrink-0" />{pin.siteName || (url ? new URL(url).hostname.replace(/^www\./, '') : 'Saved link')}</div>
      <div className="serif break-words text-[18px] leading-tight">{pin.title || 'Saved inspiration'}</div>
      {pin.description && <p className="mt-2 line-clamp-3 break-words text-[12px] leading-relaxed text-cocoa">{pin.description}</p>}
    </div>
  </div>;
}
