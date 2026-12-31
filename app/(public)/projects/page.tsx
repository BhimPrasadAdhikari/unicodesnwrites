import type { Metadata } from 'next';

import ProjectGrid from '@/app/(public)/portfolio/ProjectGridClient';
import { ProjectsBox } from '@/components/illustrations/ProjectsBox';
import { PenMark } from '@/components/motion/PenMark';
import { PageLead } from '@/components/public/PageLead';
import { Container } from '@/components/ui/Section';
import { pageProjects } from '@/lib/content-pages';
import { connectDB } from '@/lib/db/connection';
import { IProject, Project } from '@/lib/models/Project';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Projects',
  alternates: { canonical: '/projects' },
  description: 'Real AI and machine learning projects I have built, with simple write-ups of what each one does and how it works.',
};

export default async function ProjectsPage() {
  let projects: IProject[] = [];
  try {
    await connectDB();
    projects = await Project.find({ published: true })
      .sort({ featured: -1, createdAt: -1 })
      .lean() as unknown as IProject[];
  } catch (error) {
    console.error('Failed to load public projects', error);
  }

  const databaseProjects = projects.map((project) => ({
    ...project,
    _id: project._id.toString(),
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
    author: project.author?.toString() || '',
    githubStats: project.githubStats ? {
      ...project.githubStats,
      lastUpdated: project.githubStats.lastUpdated?.toISOString() || null,
      cachedAt: project.githubStats.cachedAt?.toISOString() || null,
    } : null,
  }));
  const serializedProjects = [...databaseProjects, ...pageProjects].sort(
    (a, b) => Number(b.featured) - Number(a.featured) || b.createdAt.localeCompare(a.createdAt),
  );

  const featuredCount = serializedProjects.filter((project) => project.featured).length;
  const categories = Array.from(new Set(serializedProjects.map((project) => project.category))).filter(Boolean);

  return (
    <div className="min-h-screen">
      <Container>
        <PageLead
          eyebrow="Projects"
          title={<>Things I&apos;ve built with AI.</>}
          description="Real apps and tools that use AI. Each one says what it does, how it works and what I learned."
          meta={`${serializedProjects.length} PROJECTS · ${featuredCount} FEATURED · ${categories.length} TOPICS`}
        />
          {serializedProjects.length > 0 ? (
            <ProjectGrid initialProjects={serializedProjects} />
          ) : (
            <div className="rounded-3xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
              <ProjectsBox className="mx-auto mb-6 w-full max-w-[240px]" />
              <h2 className="text-xl font-medium">New projects are on their way</h2>
              <p className="mt-2 text-sm text-muted-foreground">They will show up here <PenMark delay={0.9} duration={0.3}>soon</PenMark>.</p>
            </div>
          )}
        <div className="pb-20" />
      </Container>
    </div>
  );
}
