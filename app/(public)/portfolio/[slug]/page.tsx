import AnalyticsTracker from '@/components/analytics/AnalyticsTracker';
import { notFound } from 'next/navigation';
import { connectDB } from '@/lib/db/connection';
import { Project, IProject } from '@/lib/models/Project';
import ProjectDetail from '@/components/public/ProjectDetail';

interface ProjectDetailPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: ProjectDetailPageProps) {
  await connectDB();
  const { slug } = await params;
  const project = await Project.findOne({ slug, published: true });
  
  if (!project) return { title: 'Project not found' };

  return {
    title: project.title,
    description: project.shortDescription,
    openGraph: { title: project.title, description: project.shortDescription, images: project.images?.[0] ? [project.images[0]] : undefined },
    alternates: { canonical: `/projects/${project.slug}` },
  };
}

export default async function ProjectDetailPage({ params }: ProjectDetailPageProps) {
  await connectDB();
  const { slug } = await params;
  
  const project = await Project.findOne({ slug, published: true }).lean();

  if (!project) notFound();

  // Type assertion for simplicity with lean()
  const p = project as unknown as IProject;

  return (
    <>
      <AnalyticsTracker
        event="project_view"
        metadata={{
          projectId: p._id.toString(),
          title: p.title,
        }}
      />
      <ProjectDetail project={{ ...p, views: p.views || 0 }} />
    </>
  );
}
