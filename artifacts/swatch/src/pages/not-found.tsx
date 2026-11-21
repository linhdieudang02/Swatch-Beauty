import { Link } from 'wouter';
import { Empty } from '@/components/kit';
import { Localized } from '@/lib/i18n';

export default function NotFound() {
  return (
    <Localized>
    <div className="flex min-h-[60dvh] items-center justify-center px-5" data-testid="page-not-found">
      <Empty
        title="This page wandered off"
        line="The link may be old, or the board was tidied away. Head back and keep browsing."
        action={<Link href="/" data-testid="link-not-found-home" className="inline-flex h-11 items-center rounded-full bg-espresso px-5 text-[14px] font-semibold text-ivory transition active:scale-[0.97]">Back to Feed</Link>}
      />
    </div>
    </Localized>
  );
}
