import type { Metadata } from 'next';
import Link from 'next/link';

import { Container } from '@/components/ui/Section';
import { isValidFilmLink } from '@/lib/services/film-workflow';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Your Tuesday workflow', robots: { index: false, follow: false }, referrer: 'no-referrer' };

const linkClass = 'underline decoration-primary decoration-2 underline-offset-4';
const titleClass = 'mt-3 font-serif text-[clamp(2rem,5vw,2.75rem)] font-medium leading-[1.1] tracking-[-0.02em]';

export default async function TuesdayDownloadPage({ searchParams }: { searchParams: Promise<{ r?: string; t?: string; status?: string }> }) {
  const { r, t, status } = await searchParams;

  if (!isValidFilmLink(r, t)) {
    const failed = status === 'error';
    return (
      <Container className="max-w-xl py-16 sm:py-24">
        <p className="text-eyebrow text-primary">Tuesday</p>
        <h1 className={titleClass}>{failed ? 'The file couldn’t be fetched just now.' : 'That link isn’t complete.'}</h1>
        <p className="mt-4 text-[17px] leading-[1.6] text-muted-foreground">
          {failed
            ? 'Your link still works. Open it again from the email in a minute.'
            : 'Open it again from the email, or ask for a new one with the same address.'}
        </p>
        <p className="mt-6 text-sm text-muted-foreground">
          <Link href="/tuesday" className={linkClass}>Send me the link again</Link> or <Link href="/contact" className={linkClass}>contact me</Link>.
        </p>
      </Container>
    );
  }

  const href = (file: string) => `/api/film-workflow/download?r=${r}&t=${t}&file=${file}`;
  return (
    <Container className="max-w-xl py-16 sm:py-24">
      <p className="text-eyebrow text-primary">Tuesday</p>
      <h1 className={titleClass}>Here’s the whole workflow.</h1>
      <p className="mt-4 text-[17px] leading-[1.6] text-muted-foreground">
        Start with the guide. It’s made to be read on a phone in about 20 minutes. The code can wait until you’re at a computer.
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <a href={href('guide')} rel="nofollow" className="inline-flex h-12 items-center justify-center rounded-lg bg-primary px-6 text-[15px] font-medium text-primary-foreground transition-colors hover:bg-primary/90">
          Download the guide (PDF)
        </a>
        <a href={href('code')} rel="nofollow" className="inline-flex h-12 items-center justify-center rounded-lg border border-foreground px-6 text-[15px] font-medium transition-colors hover:bg-secondary">
          Download the code (ZIP)
        </a>
      </div>
      <p className="mt-6 text-sm leading-[1.6] text-muted-foreground">
        This link is yours and keeps working, so you can come back to it from the email. Stuck somewhere? <Link href="/contact" className={linkClass}>Ask me</Link>.
      </p>
    </Container>
  );
}
