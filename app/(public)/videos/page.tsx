import type { Metadata } from 'next';

import { VideoSeriesTeaser } from '@/components/public/VideoSeries';
import { PageLead } from '@/components/public/PageLead';
import { Container } from '@/components/ui/Section';
import { listPublishedVideoSeries } from '@/lib/services/video-series';
import { releasedParts } from '@/lib/utils/video-series';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Videos',
  alternates: { canonical: '/videos' },
  description: 'Video series that explain how AI works, one part at a time.',
};

export default async function VideosPage() {
  const now = new Date();
  const seriesList = (await listPublishedVideoSeries()).filter((series) => releasedParts(series, now).length > 0);

  return (
    <Container className="max-w-[1200px] pb-24">
      <PageLead
        eyebrow="Videos"
        title="Watch how AI works."
        description="Video series that take one topic apart, a part at a time. Start at part one and watch in order."
      />
      <div className="space-y-8">
        {seriesList.length === 0 ? (
          <p className="py-16 text-center text-muted-foreground">No video series yet. Check back soon.</p>
        ) : (
          seriesList.map((series) => (
            <VideoSeriesTeaser key={series.id} series={series} now={now} feature="first" />
          ))
        )}
      </div>
    </Container>
  );
}
