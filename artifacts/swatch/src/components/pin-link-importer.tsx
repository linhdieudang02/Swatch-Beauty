import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import { Link2, Loader2 } from 'lucide-react';
import { previewPinLink } from '@workspace/api-client-react';
import type { Pin } from '@/lib/data';
import { droppedPinUrl, publicPinUrl } from '@/lib/pin-links';
import { LinkPinPreview } from './link-pin-preview';

type LinkPin = Omit<Pin, 'id'>;
const blank = { title: '', description: '', image: '', siteName: '' };
const inputClass = 'w-full rounded-[12px] border border-espresso/15 bg-card px-3 py-2.5 text-[14px] outline-none focus:border-rose';

export function PinLinkImporter({ onChange }: { onChange: (pin: LinkPin | null) => void }) {
  const [url, setUrl] = useState('');
  const [source, setSource] = useState<string>();
  const [fields, setFields] = useState(blank);
  const [phase, setPhase] = useState<'idle' | 'loading' | 'review' | 'error'>('idle');
  const [manual, setManual] = useState(false);
  const [message, setMessage] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const sequence = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const safeImage = publicPinUrl(fields.image, 4096);
  const imageError = !!fields.image.trim() && !safeImage;
  const preview: LinkPin = { kind: 'link', link: source, title: fields.title.trim() || undefined, description: fields.description.trim() || undefined, img: safeImage, siteName: fields.siteName || undefined };

  useEffect(() => {
    onChange(source && !imageError && (phase === 'review' || (phase === 'error' && manual)) ? {
      kind: 'link', link: source, title: fields.title.trim() || undefined,
      description: fields.description.trim() || undefined, img: safeImage, siteName: fields.siteName || undefined,
    } : null);
  }, [source, fields, safeImage, imageError, phase, manual, onChange]);
  useEffect(() => () => { sequence.current++; controller.current?.abort(); }, []);

  const read = async (raw: string) => {
    const request = ++sequence.current;
    controller.current?.abort();
    setUrl(raw); setManual(false); setFields(blank); setWarnings([]); setMessage(''); onChange(null);
    const normalized = publicPinUrl(raw);
    if (!normalized) { setSource(undefined); setPhase('idle'); setMessage('Paste a public HTTPS link without login credentials or custom ports.'); return; }
    setUrl(normalized); setSource(normalized); setPhase('loading');
    const abort = new AbortController();
    controller.current = abort;
    try {
      const result = await previewPinLink({ url: normalized }, { signal: abort.signal });
      if (sequence.current !== request) return;
      setSource(publicPinUrl(result.url) ?? normalized);
      setFields({ title: result.title ?? '', description: result.description ?? '', image: result.image ?? '', siteName: result.siteName });
      setWarnings(result.warnings);
      setPhase('review');
    } catch (error) {
      if (sequence.current !== request) return;
      const detail = (error as { data?: { error?: string } }).data?.error;
      setMessage(detail || 'The preview could not be imported. Retry, or save the link and enter your own details.');
      setPhase('error');
    }
  };
  const changeUrl = (value: string) => {
    sequence.current++; controller.current?.abort();
    setUrl(value); setSource(undefined); setPhase('idle'); setFields(blank); setMessage(''); setWarnings([]); setManual(false); onChange(null);
  };
  const paste = (e: ClipboardEvent<HTMLInputElement>) => {
    const value = droppedPinUrl(e.clipboardData.getData('text/plain'));
    if (publicPinUrl(value)) { e.preventDefault(); void read(value); }
  };
  const drop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const raw = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
    if (raw) void read(droppedPinUrl(raw));
    else setMessage('Drop a web link here. To add an image file, use Upload.');
  };

  return <div className="space-y-3" data-testid="pin-link-importer">
    <div className="rounded-[16px] border border-dashed border-espresso/25 bg-blush/30 p-4"
      onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }} onDrop={drop}>
      <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold"><Link2 className="h-4 w-4" />Paste or drop a link</div>
      <p className="mb-3 text-[12px] text-cocoa">Instagram, Pinterest, Sephora, YesStyle, Olive Young, Amazon, and supported beauty stores. Pasting or dropping starts the preview automatically.</p>
      <label className="block text-[12px] font-semibold" htmlFor="input-pin-import-url">Source link</label>
      <input id="input-pin-import-url" data-testid="input-pin-import-url" className={`${inputClass} mt-1`} type="url" inputMode="url"
        autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={2048}
        value={url} onChange={e => changeUrl(e.target.value)} onPaste={paste} placeholder="https://www.pinterest.com/pin/…" />
      <button type="button" disabled={phase === 'loading' || !url.trim()} onClick={() => void read(url)}
        className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-espresso px-4 text-[13px] font-semibold text-ivory disabled:opacity-50" data-testid="button-import-pin-link">
        {phase === 'loading' && <Loader2 className="h-4 w-4 animate-spin" />}{phase === 'loading' ? 'Reading public preview…' : phase === 'idle' ? 'Import preview' : 'Retry import'}
      </button>
    </div>
    {message && <p role="alert" className="rounded-xl bg-butter/50 p-3 text-[12px] leading-relaxed">{message}</p>}
    {phase === 'error' && !manual && source && <button type="button" className="min-h-11 text-[13px] font-semibold underline underline-offset-4"
      onClick={() => setManual(true)} data-testid="button-pin-link-manual">Keep link and add details manually</button>}
    {(phase === 'review' || (phase === 'error' && manual)) && <div className="space-y-3">
      {!!warnings.length && <div role="status" className="rounded-xl bg-butter/50 p-3 text-[12px] leading-relaxed">{warnings.map((warning, i) => <p key={i} className={i ? 'mt-2' : ''}>{warning}</p>)}</div>}
      <p className="text-[12px] text-cocoa">Review and edit before pinning. Importing a link does not create a shared product or publish anything to the source site.</p>
      <label className="block text-[12px] font-semibold">Title (optional)<input className={`${inputClass} mt-1`} value={fields.title} maxLength={300}
        onChange={e => setFields(f => ({ ...f, title: e.target.value }))} data-testid="input-pin-import-title" /></label>
      <label className="block text-[12px] font-semibold">Description (optional)<textarea className={`${inputClass} mt-1 resize-none`} rows={3} maxLength={2000}
        value={fields.description} onChange={e => setFields(f => ({ ...f, description: e.target.value }))} data-testid="input-pin-import-description" /></label>
      <label className="block text-[12px] font-semibold">Image URL (optional)<input className={`${inputClass} mt-1`} type="url" maxLength={4096} autoCapitalize="none"
        value={fields.image} onChange={e => setFields(f => ({ ...f, image: e.target.value }))} data-testid="input-pin-import-image" aria-invalid={imageError} /></label>
      {imageError && <p role="alert" className="text-xs text-destructive">Use a public HTTPS image link, or clear this field.</p>}
      <LinkPinPreview pin={preview} />
    </div>}
  </div>;
}
