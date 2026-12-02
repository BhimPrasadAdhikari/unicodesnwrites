import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  Award,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  FileText,
  ListChecks,
  MousePointerClick,
  PlayCircle,
  Users,
} from 'lucide-react';

import { Container } from '@/components/ui/Section';
import { SiteIconCell } from '@/components/ui/SiteIcon';
import { getPublishedCourseBySlug } from '@/lib/services/course-platform';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/config/auth';
import { getEnrollment } from '@/lib/services/course-enrollment';
import { CourseEnrollmentAction } from '@/components/public/CourseEnrollmentAction';
import { CourseTrailer } from '@/components/public/CourseTrailer';
import AnalyticsTracker from '@/components/analytics/AnalyticsTracker';
import { siteConfig } from '@/lib/config/site.config';

type PageProps = { params: Promise<{ slug: string }> };

function formatDuration(minutes: number) {
  return minutes < 90 ? `${minutes} min` : `${Math.round(minutes / 60)} hours`;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const course = await getPublishedCourseBySlug(slug);
  if (!course)
    return {
      title: 'Course not found',
      robots: { index: false, follow: false },
    };
  const canonical = `/courses/${course.slug}`;
  return {
    title: course.title,
    description: course.summary,
    keywords: [...course.tags, course.topic.replaceAll('-', ' '), 'AIML course', 'interactive AI learning'],
    alternates: { canonical },
    openGraph: {
      type: 'website',
      url: canonical,
      title: course.title,
      description: course.summary,
      images: course.coverImage ? [{ url: course.coverImage, alt: course.title }] : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title: course.title,
      description: course.summary,
      images: course.coverImage ? [course.coverImage] : undefined,
    },
  };
}

export default async function CourseDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const course = await getPublishedCourseBySlug(slug);
  if (!course) notFound();
  const session = await getServerSession(authOptions);
  const enrollment = session?.user?.id && session.user.role !== 'admin' ? await getEnrollment(session.user.id, slug) : null;
  const enrolled = session?.user.role === 'admin' || Boolean(enrollment?.enrollment);
  const completedSlugs = new Set<string>(enrollment?.enrollment?.completedLessonSlugs ?? []);
  const lessonOrder = course.modules.flatMap((module) => module.lessons.map((lesson) => lesson.slug));
  // Resume at the last lesson opened if it isn't finished, else the first unfinished one.
  const lastOpened = enrollment?.enrollment?.lastLessonSlug;
  const resumeLessonSlug =
    (lastOpened && lessonOrder.includes(lastOpened) && !completedSlugs.has(lastOpened) ? lastOpened : null) ??
    lessonOrder.find((lessonSlug) => !completedSlugs.has(lessonSlug)) ??
    course.firstLessonSlug;
  const firstLesson = course.modules.flatMap((module) => module.lessons)[0];
  // Open the part the learner is in; for a new learner, the first part.
  const openModuleKey =
    course.modules.find((module) => module.lessons.some((lesson) => lesson.slug === (enrolled ? resumeLessonSlug : course.firstLessonSlug)))?.key ??
    course.modules[0]?.key;
  const lessons = course.modules.flatMap((module) => module.lessons);
  const videoCount = lessons.filter((lesson) => lesson.hasVideo).length;
  const interactiveCount = lessons.filter((lesson) => lesson.hasInteractive).length;
  const facts = [
    { icon: BarChart3, label: `${course.level.charAt(0).toUpperCase()}${course.level.slice(1)} level` },
    { icon: Clock3, label: `${formatDuration(course.durationMinutes)} to finish` },
    { icon: BookOpen, label: `${course.lessonCount} lessons in ${course.modules.length} parts` },
    ...(videoCount ? [{ icon: PlayCircle, label: `${videoCount} video lessons` }] : []),
    ...(interactiveCount ? [{ icon: MousePointerClick, label: `${interactiveCount} hands-on interactives` }] : []),
    ...(course.quizCount ? [{ icon: ListChecks, label: `${course.quizCount} quiz questions` }] : []),
    { icon: Award, label: 'Certificate when you finish' },
  ];
  const enrollmentAction = course.firstLessonSlug ? (
    <CourseEnrollmentAction
      slug={course.slug}
      firstLessonSlug={enrolled ? resumeLessonSlug : course.firstLessonSlug}
      authenticated={Boolean(session?.user?.id)}
      verified={Boolean(session?.user?.emailVerified || session?.user?.role === 'admin')}
      enrolled={enrolled}
    />
  ) : null;
  const courseUrl = `https://${siteConfig.domain}/courses/${course.slug}`;
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: course.title,
    description: course.summary,
    url: courseUrl,
    image: course.coverImage || undefined,
    provider: {
      '@type': 'Person',
      name: course.instructorName,
      url: `https://${siteConfig.domain}/about`,
    },
    educationalLevel: course.level,
    about: course.topic.replaceAll('-', ' '),
    keywords: course.tags.join(', '),
    teaches: course.learningOutcomes,
    timeRequired: `PT${course.durationMinutes}M`,
    isAccessibleForFree: true,
    inLanguage: 'en',
    hasCourseInstance: {
      '@type': 'CourseInstance',
      courseMode: 'online',
      courseWorkload: `PT${course.durationMinutes}M`,
      instructor: { '@type': 'Person', name: course.instructorName },
    },
    offers: {
      '@type': 'Offer',
      price: 0,
      priceCurrency: 'INR',
      availability: 'https://schema.org/InStock',
      url: courseUrl,
    },
  };

  return (
    <div className="pb-24">
      <AnalyticsTracker
        event="course_view"
        metadata={{
          courseId: course.id,
          slug: course.slug,
          topic: course.topic,
          level: course.level,
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, '\\u003c'),
        }}
      />
      <section className="border-b border-border py-12 sm:py-16">
        <Container className="max-w-6xl">
          <div className="grid gap-10 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-14">
            <div>
              <p className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[12px] uppercase tracking-[0.06em] text-muted-foreground">
                <span className="text-primary">Free course</span>
                <span aria-hidden="true">·</span>
                <span>{course.level}</span>
                <span aria-hidden="true">·</span>
                <span>{course.topic.replaceAll('-', ' ')}</span>
              </p>
              <h1 className="text-title">{course.title}</h1>
              <p className="mt-4 max-w-xl font-serif text-[18px] leading-[1.5] text-muted-foreground sm:mt-5 sm:text-[21px]">{course.summary}</p>
              <div className="mt-6 flex flex-wrap items-center gap-3 sm:mt-8">
                {enrollmentAction}
                <a href="#curriculum" className="inline-flex h-12 items-center rounded-lg px-4 text-[15px] font-medium text-muted-foreground transition-colors hover:text-foreground">
                  See the lessons
                </a>
              </div>
              <ul className="mt-7 flex flex-wrap gap-2" aria-label="Course at a glance">
                {[`${course.lessonCount} lessons`, formatDuration(course.durationMinutes), course.level, 'Certificate'].map((pill) => (
                  <li key={pill} className="rounded-full border border-border px-3 py-1 font-mono text-[12px] capitalize text-muted-foreground">
                    {pill}
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-xs text-muted-foreground">Created and taught by {course.instructorName}</p>
            </div>

            {course.introVideoId ? (
              <CourseTrailer
                videoId={course.introVideoId}
                title={`${course.title}: trailer`}
                caption={firstLesson?.title || course.title}
              />
            ) : (
              <div className="hidden overflow-hidden rounded-2xl border border-border bg-card lg:block">
                <SiteIconCell kind="courses" label={`COURSE · ${course.level.toUpperCase()}`} iconSize={96} className="min-h-[240px]" />
              </div>
            )}
          </div>
        </Container>
      </section>

      <nav aria-label="Course sections" className="sticky top-16 z-30 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <Container className="flex max-w-6xl gap-6 overflow-x-auto text-sm [scrollbar-width:none]">
          {[
            ['#outcomes', 'What you will learn'],
            ['#curriculum', 'Lessons'],
            ['#audience', 'Who it’s for'],
            ['#about', 'About'],
          ].map(([href, label]) => (
            <a key={href} href={href} className="shrink-0 border-b-2 border-transparent py-3.5 text-muted-foreground transition-colors hover:border-primary hover:text-foreground">
              {label}
            </a>
          ))}
        </Container>
      </nav>

      <Container className="max-w-6xl py-12 sm:py-14">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-12">
        <div className="min-w-0 space-y-14">
        <section id="outcomes" aria-labelledby="outcomes-title" className="scroll-mt-32 rounded-2xl border border-border bg-card p-6 sm:p-8">
          <h2 id="outcomes-title" className="font-serif text-2xl font-medium">What you will learn</h2>
          <ul className="mt-6 grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {course.learningOutcomes.map((outcome) => (
              <li key={outcome} className="flex gap-3 text-[15px] leading-6">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
                {outcome}
              </li>
            ))}
          </ul>
        </section>

        <section id="curriculum" aria-labelledby="curriculum-title" className="scroll-mt-32">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="curriculum-title" className="font-serif text-2xl font-medium">Lessons</h2>
            <p className="font-mono text-[12px] text-muted-foreground">
              {course.modules.length} parts · {course.lessonCount} lessons · {formatDuration(course.durationMinutes)}
            </p>
          </div>
          <div className="mt-5 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {course.modules.map((module, moduleIndex) => {
              const minutes = module.lessons.reduce((total, lesson) => total + lesson.durationMinutes, 0);
              const done = module.lessons.filter((lesson) => completedSlugs.has(lesson.slug)).length;
              return (
                <details key={module.key} open={module.key === openModuleKey} className="group/module">
                  <summary className="flex cursor-pointer list-none items-start gap-4 px-5 py-4 transition-colors hover:bg-secondary/50 [&::-webkit-details-marker]:hidden">
                    <span className="mt-0.5 w-8 shrink-0 font-mono text-[13px] text-muted-foreground">{String(moduleIndex + 1).padStart(2, '0')}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[17px] font-medium leading-snug">{module.title}</span>
                      <span className="mt-1 block text-sm leading-6 text-muted-foreground">{module.description}</span>
                    </span>
                    <span className="hidden shrink-0 pt-1 text-right font-mono text-[12px] text-muted-foreground sm:block">
                      {enrolled && done ? `${done}/${module.lessons.length} done` : `${module.lessons.length} ${module.lessons.length === 1 ? 'lesson' : 'lessons'}`} · {minutes} min
                    </span>
                    <ChevronDown className="mt-1 h-5 w-5 shrink-0 text-muted-foreground transition group-open/module:rotate-180" />
                  </summary>
                  <ol className="mb-4 ml-14 mr-3 space-y-0.5">
                    {module.lessons.map((lesson) => {
                      const complete = completedSlugs.has(lesson.slug);
                      return (
                        <li key={lesson.key}>
                          <Link
                            href={`/courses/${course.slug}/learn/${lesson.slug}`}
                            className="group flex items-center gap-3 rounded-lg px-3 py-2 transition hover:bg-secondary"
                          >
                            {complete ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-label="Completed" />
                            ) : lesson.hasVideo ? (
                              <PlayCircle className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-label="Video lesson" />
                            ) : (
                              <FileText className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-label="Reading lesson" />
                            )}
                            <span className="min-w-0 flex-1 text-[15px] group-hover:text-primary">{lesson.title}</span>
                            <span className="shrink-0 font-mono text-[12px] text-muted-foreground">{lesson.durationMinutes} min</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ol>
                </details>
              );
            })}
          </div>
        </section>

        {course.audience.length || course.prerequisites.length ? (
          <section id="audience" className="grid scroll-mt-32 gap-4 sm:grid-cols-2">
            {course.audience.length ? (
              <div className="rounded-2xl border border-border bg-card p-6">
                <h2 className="font-serif text-xl font-medium">Who it&apos;s for</h2>
                <ul className="mt-4 space-y-3 text-sm leading-6 text-muted-foreground">
                  {course.audience.map((item) => (
                    <li key={item} className="flex gap-2.5"><Users className="mt-1 h-4 w-4 shrink-0 text-primary" />{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {course.prerequisites.length ? (
              <div className="rounded-2xl border border-border bg-card p-6">
                <h2 className="font-serif text-xl font-medium">Before you start</h2>
                <ul className="mt-4 space-y-3 text-sm leading-6 text-muted-foreground">
                  {course.prerequisites.map((item) => (
                    <li key={item} className="flex gap-2.5"><Check className="mt-1 h-4 w-4 shrink-0 text-primary" />{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        ) : null}

        <section id="about" aria-labelledby="about-title" className="scroll-mt-32">
          <h2 id="about-title" className="font-serif text-2xl font-medium">About this course</h2>
          <div className="mt-4 max-w-2xl space-y-4 text-[16px] leading-7 text-muted-foreground">
            {course.description.split(/\n\s*\n/).map((paragraph) => (
              <p key={paragraph.slice(0, 40)}>{paragraph}</p>
            ))}
          </div>
        </section>

        </div>

        <aside aria-label="Course details" className="lg:sticky lg:top-32">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
            <p className="text-eyebrow text-primary">Free course</p>
            <p className="mt-2 font-serif text-xl font-medium leading-snug">{course.title}</p>
            <ul className="mt-5 space-y-3 text-sm">
              {facts.map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span>{label}</span>
                </li>
              ))}
            </ul>
            {enrollmentAction ? <div className="mt-6 [&_a]:w-full [&_a]:justify-center [&_button]:w-full [&_button]:justify-center">{enrollmentAction}</div> : null}
            <p className="mt-4 text-xs leading-5 text-muted-foreground">Taught by {course.instructorName}. Your progress, notes and quiz scores are saved to your account.</p>
          </div>
        </aside>
        </div>

        {course.firstLessonSlug ? (
          <section className="mt-14 flex flex-col items-start justify-between gap-6 rounded-2xl bg-secondary p-8 sm:flex-row sm:items-center sm:p-10 lg:hidden">
            <div>
              <h2 className="font-serif text-2xl font-medium">{enrolled ? 'Pick up where you left off' : 'Ready when you are'}</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {course.lessonCount} lessons, free. {enrolled ? 'Your progress is saved.' : 'Sign in and start with the first lesson.'}
              </p>
            </div>
            {enrollmentAction}
          </section>
        ) : null}
      </Container>
    </div>
  );
}
