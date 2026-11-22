import { Globe2, Lock, Users } from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { Visibility } from '@/lib/data';
import { useLanguage } from '@/lib/i18n';

export const VISIBILITY_META: Record<Visibility, { label: string; line: string; icon: typeof Lock; tone: string }> = {
  private: { label: 'Private', line: 'Only you', icon: Lock, tone: 'bg-espresso text-ivory' },
  friends: { label: 'Friends', line: 'Mutual followers', icon: Users, tone: 'bg-sage/60 text-espresso' },
  public: { label: 'Public', line: 'Everyone on Swatch', icon: Globe2, tone: 'bg-butter text-espresso' },
};
const ORDER: Visibility[] = ['private', 'friends', 'public'];

export function PrivacySelector({ value, onChange, disabled, compact, testId = 'privacy', className }: {
  value: Visibility; onChange: (v: Visibility) => void; disabled?: boolean; compact?: boolean; testId?: string; className?: string;
}) {
  const { t } = useLanguage();
  return (
    <div role="radiogroup" aria-label={t('Who can see this')} className={cn('grid grid-cols-3 gap-1 rounded-[16px] border border-espresso/12 bg-card p-1', className)} data-testid={`group-${testId}`}>
      {ORDER.map((v) => {
        const m = VISIBILITY_META[v];
        const on = value === v;
        return (
          <button key={v} type="button" role="radio" aria-checked={on} disabled={disabled} onClick={() => onChange(v)}
            className={cn('relative flex min-h-11 flex-col items-center justify-center rounded-[12px] px-1 py-2 text-center transition disabled:opacity-50', on ? 'text-ivory' : 'text-espresso hover:bg-espresso/[0.04]')}
            data-testid={`button-${testId}-${v}`}>
            {on && <motion.span layoutId={`privacy-pill-${testId}`} transition={{ type: 'spring', stiffness: 420, damping: 34 }} className="absolute inset-0 rounded-[12px] bg-espresso" />}
            <span className="relative flex items-center gap-1.5 text-[12.5px] font-semibold"><m.icon className="h-3.5 w-3.5" strokeWidth={1.8} />{t(m.label)}</span>
            {!compact && <span className={cn('relative mt-0.5 text-[10.5px] leading-tight', on ? 'text-ivory/75' : 'text-cocoa')}>{t(m.line)}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function PrivacyBadge({ value, className, testId }: { value?: Visibility; className?: string; testId?: string }) {
  const { t } = useLanguage();
  if (!value) return null;
  const m = VISIBILITY_META[value];
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-[3px] text-[10.5px] font-bold uppercase tracking-[0.1em]', m.tone, className)} title={t(m.line)} data-testid={testId ?? `badge-visibility-${value}`}>
      <m.icon className="h-3 w-3" strokeWidth={2} />{t(m.label)}
    </span>
  );
}

export function SaveError({ message, onRetry, testId = 'status-save-error' }: { message: string; onRetry?: () => void; testId?: string }) {
  const { t } = useLanguage();
  if (!message) return null;
  return (
    <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} role="alert" className="mt-3 rounded-[12px] border border-destructive/25 bg-blush p-3 text-[12.5px] text-espresso" data-testid={testId}>
      {t(message)}{onRetry && <> <button type="button" onClick={onRetry} className="font-semibold underline underline-offset-2" data-testid={`${testId}-retry`}>{t('Retry')}</button></>}
    </motion.p>
  );
}
