import Link from 'next/link';

import { DashboardPageHeader } from '@/components/cms/DashboardPageHeader';
import FilmWorkflowFiles from '@/components/cms/FilmWorkflowFiles';
import dbConnect from '@/lib/db/connection';
import Subscriber from '@/lib/models/Subscriber';
import { FILM_WORKFLOW_SOURCE, filmFilesReady, getFilmFiles } from '@/lib/services/film-workflow';

export const dynamic = 'force-dynamic';

export default async function FilmWorkflowPage() {
  await dbConnect();
  const [files, confirmed, pending] = await Promise.all([
    getFilmFiles(),
    Subscriber.countDocuments({ source: FILM_WORKFLOW_SOURCE, status: 'confirmed' }),
    Subscriber.countDocuments({ source: FILM_WORKFLOW_SOURCE, status: 'pending' }),
  ]);
  const tiles = [
    { label: 'Sign-up page', value: filmFilesReady(files) ? 'Open' : 'Closed' },
    { label: 'Confirmed', value: confirmed.toLocaleString() },
    { label: 'Waiting to confirm', value: pending.toLocaleString() },
  ];

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Letters"
        title="Film workflow"
        description="The free download on /tuesday. Sign-ups open once both files are here. They stay private: only confirmed readers get a link."
        action={
          <Link href="/tuesday" className="inline-flex h-10 items-center rounded-xl border border-border px-4 text-sm font-semibold transition-colors hover:bg-secondary">
            See the page
          </Link>
        }
      />
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-xl border border-border bg-card p-4">
            <dt className="text-2xs text-muted-foreground">{tile.label}</dt>
            <dd className="mt-1 font-mono text-2xl">{tile.value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground">Counts are new readers who joined through this page. People already on your list also get the files, but aren’t counted here.</p>
      <FilmWorkflowFiles files={files} />
    </div>
  );
}
