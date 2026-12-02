import type { Metadata } from 'next';

import { PageLead } from '@/components/public/PageLead';
import { CourseCatalog } from '@/components/public/CourseCatalog';
import { FeaturedVideoSeries } from '@/components/public/VideoSeries';
import { listPublishedVideoSeries } from '@/lib/services/video-series';
import { Container } from '@/components/ui/Section';
import { listPublishedCourses } from '@/lib/services/course-platform';
import { siteConfig } from '@/lib/config/site.config';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Courses',
  alternates: { canonical: '/courses' },
  description: 'Free, step-by-step AI courses for beginners and up. Learn how machine learning, large language models (LLMs), retrieval and AI agents work, one short lesson at a time.',
};

export default async function CoursesPage() {
  const [courses, videoSeries] = await Promise.all([listPublishedCourses().catch(() => []), listPublishedVideoSeries()]);
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'AIML courses',
    numberOfItems: courses.length,
    itemListElement: courses.map((course, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      url: `https://${siteConfig.domain}/courses/${course.slug}`,
      name: course.title,
    })),
  };

  return (
    <div className="pb-24">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }} />
      <Container className="max-w-[1440px]">
        <PageLead
          eyebrow="Courses"
          title="Learn AI step by step."
          description="Short lessons that explain how AI works, from the basics up: watch a video, read the notes, try a quick quiz."
          meta="SHORT LESSONS · QUICK QUIZZES · YOUR OWN NOTES"
        />
        <CourseCatalog courses={courses} />
        <div className="mt-16 empty:hidden">
          <FeaturedVideoSeries seriesList={videoSeries} />
        </div>
      </Container>
    </div>
  );
}
