import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * Compact page header for public pages: eyebrow, title and one line of context,
 * sized so the page's real content (cards, player, form, text) starts in the
 * first screen on a 1366×768 laptop and a 390×844 phone.
 */
export function PageLead({
  eyebrow,
  title,
  description,
  meta,
  aside,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Small mono line (counts, filters) shown under the description. */
  meta?: ReactNode;
  /** Optional right-hand slot on wide screens (a control, not an illustration). */
  aside?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn('flex flex-col gap-4 pb-6 pt-8 sm:pb-8 sm:pt-10 lg:flex-row lg:items-end lg:justify-between lg:gap-10', className)}>
      <div className="max-w-3xl">
        {eyebrow ? <p className="text-eyebrow text-primary">{eyebrow}</p> : null}
        <h1 className="mt-2 font-serif text-[clamp(1.875rem,3.6vw,2.625rem)] font-medium leading-[1.08] tracking-[-0.02em] text-foreground">
          {title}
        </h1>
        {description ? (
          <p className="mt-3 max-w-2xl text-[16px] leading-[1.55] text-muted-foreground sm:text-[17px]">{description}</p>
        ) : null}
        {meta ? <p className="mt-3 font-mono text-[12px] tracking-[0.06em] text-muted-foreground">{meta}</p> : null}
      </div>
      {aside ? <div className="w-full lg:w-auto lg:shrink-0">{aside}</div> : null}
    </header>
  );
}
