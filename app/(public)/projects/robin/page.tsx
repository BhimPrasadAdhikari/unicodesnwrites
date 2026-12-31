import type { Metadata } from 'next';
import ProjectDetail from '@/components/public/ProjectDetail';
import RobinArticle from '@/components/public/robin/RobinArticle';
import { robinIntro, robinProject } from '@/lib/content-pages';

export const metadata: Metadata = {
  title: 'Robin',
  description: robinProject.shortDescription,
  // The article is the same text, so search engines are pointed there.
  alternates: { canonical: '/blog/introducing-robin' },
  openGraph: { title: 'Robin', description: robinProject.shortDescription, images: [robinProject.thumbnailImage] },
};

export default function RobinProjectPage() {
  return (
    <ProjectDetail project={{ ...robinProject, shortDescription: robinIntro }}>
      <RobinArticle />
    </ProjectDetail>
  );
}
