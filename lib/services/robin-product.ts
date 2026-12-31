import { connectDB } from '@/lib/db/connection';
import Product from '@/lib/models/Product';
import { robinProduct } from '@/lib/content-pages';

/** Whether Robin has been published from the dashboard. Until then it is shown as coming soon. */
export async function isRobinOnSale(): Promise<boolean> {
  try {
    await connectDB();
    return Boolean(await Product.exists({ slug: robinProduct.slug, published: true }));
  } catch (error) {
    console.error('Failed to look up the Robin product', error);
    return false;
  }
}
