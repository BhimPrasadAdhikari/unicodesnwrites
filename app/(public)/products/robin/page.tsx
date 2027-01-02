import type { Metadata } from 'next';
import Link from 'next/link';
import { Check } from 'lucide-react';
import ProductMedia from '@/components/public/ProductMedia';
import RobinArticle from '@/components/public/robin/RobinArticle';
import robinData from '@/components/public/robin/data.json';
import { Section, Container } from '@/components/ui/Section';
import { robinPost, robinProduct as product } from '@/lib/content-pages';
import { isRobinOnSale } from '@/lib/services/robin-product';
import ProductPage, { generateMetadata as productMetadata } from '../[slug]/page';

export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<{ checkout?: string }> };
const params = Promise.resolve({ slug: product.slug });

// Once Robin is published from the dashboard, its real product page takes over.
export async function generateMetadata(): Promise<Metadata> {
  if (await isRobinOnSale()) return productMetadata({ params });
  return {
    title: product.title,
    description: product.shortDescription,
    alternates: { canonical: `/products/${product.slug}` },
    openGraph: { title: product.title, description: product.shortDescription, images: [robinPost.coverImage] },
  };
}

const videos = robinData.watch.map((video) => ({ type: 'video' as const, url: `/robin/video/${video.k}.mp4`, title: video.title }));

/** The product layout of products/[slug], without a price or checkout. */
export default async function RobinProductPage({ searchParams }: Props) {
  if (await isRobinOnSale()) return <ProductPage params={params} searchParams={searchParams} />;

  return (
    <div className="min-h-screen">
      <Section className="pb-12 pt-10 md:pt-14">
        <Container>
          <nav aria-label="Breadcrumb" className="font-mono text-[12px] tracking-[0.06em] text-muted-foreground">
            <Link href="/products" className="inline-flex min-h-11 items-center hover:text-foreground">SHOP</Link>
            <span aria-hidden="true"> / </span>
            <span>{product.productType.toUpperCase()}</span>
          </nav>

          <div className="mt-6 grid grid-cols-1 items-start gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14">
            <div className="order-2 lg:order-1">
              <ProductMedia title={product.title} productType={product.productType} thumbnailImage={product.thumbnailImage} previewFiles={videos} />
            </div>

            <div className="order-1 lg:order-2">
              <p className="text-eyebrow text-primary">{product.productType} · {product.category}</p>
              <h1 className="mt-3 text-title text-foreground">{product.title}</h1>
              <p className="mt-4 font-serif text-[19px] leading-[1.55] text-muted-foreground sm:text-[21px]">{product.shortDescription}</p>

              <div className="mt-6 rounded-xl border border-border bg-card p-5 sm:mt-8 sm:p-6">
                <p className="font-mono text-[32px] leading-none text-foreground">Coming soon</p>
                <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
                  Robin isn&apos;t on sale yet, and there is no download so far. Everything it can and can&apos;t do is below.
                </p>
              </div>

              <div className="mt-10">
                <h2 className="mb-4 text-eyebrow text-muted-foreground">What you&apos;ll need</h2>
                <ul className="space-y-4">
                  {product.requirements.map((item) => (
                    <li key={item} className="flex items-start gap-3 border-b border-border pb-4 text-[15px] text-foreground">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                      <span className="leading-relaxed">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </Container>
      </Section>

      <Section className="pb-24">
        <Container>
          <div className="mx-auto max-w-[820px]">
            <RobinArticle />
          </div>
        </Container>
      </Section>
    </div>
  );
}
