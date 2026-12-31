import type { Metadata } from 'next';
import {connectDB} from '@/lib/db/connection';
import Product from '@/lib/models/Product';
import { comingSoonProducts } from '@/lib/content-pages';
import type { ProductListItem } from '@/components/public/ProductsFilterGrid';
import { PageLead } from '@/components/public/PageLead';
import { Section, Container } from '@/components/ui/Section';
import ProductsFilterGrid from '@/components/public/ProductsFilterGrid';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Shop',
  description: 'Shop ready-to-use AI guides, e-books, audiobooks, starter kits and apps. Download right after you pay and use them at your own pace.',
  alternates: { canonical: '/products' },
};

async function getProducts(): Promise<ProductListItem[]> {
  try {
    await connectDB();
    // Only what the cards show: full descriptions would ship to the browser for nothing.
    const products = await Product.find({ published: true })
      .sort({ featured: -1, createdAt: -1 })
      .select('title slug shortDescription price currency category tags thumbnailImage productType licenseType featured')
      .lean();
    return JSON.parse(JSON.stringify(products));
  } catch (error) {
    console.error('Failed to load public products', error);
    return [];
  }
}

export default async function ProductsPage() {
  const published = await getProducts();
  const products = [
    ...published,
    ...comingSoonProducts.filter((item) => !published.some((product) => product.slug === item.slug)),
  ];

  return (
    <div className="min-h-screen">
      <Section className="pb-24 pt-0 md:pt-0">
        <Container>
          <PageLead
            eyebrow="Shop"
            title="Guides, books and kits, ready to use."
            description="E-books, starter kits and AI apps I've made. Buy once and download straight away."
          />

          {products.length > 0 ? (
            <ProductsFilterGrid products={products} />
          ) : (
            <div className="py-16 text-center">
              <h3 className="text-xl font-medium text-foreground">New items coming soon</h3>
              <p className="mt-2 text-muted-foreground">
                I am getting the first guides ready. Please check back soon.
              </p>
            </div>
          )}
        </Container>
      </Section>
    </div>
  );
}
