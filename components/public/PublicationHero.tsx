import Image from 'next/image';
import Link from 'next/link';

import { PenMark } from '@/components/motion/PenMark';
import { Button, buttonVariants } from '@/components/ui/Button';
import { Container } from '@/components/ui/Section';
import { robinPost, robinProduct } from '@/lib/content-pages';
import { isRobinOnSale } from '@/lib/services/robin-product';

/** The home page's opening: the promise on the left, the featured product beside it. */
export async function PublicationHero() {
  const onSale = await isRobinOnSale();

  return (
    <section className="border-b border-border">
      <Container className="grid items-center gap-7 py-7 sm:gap-10 sm:py-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(380px,0.9fr)] lg:gap-14 lg:py-14">
        <div className="flex flex-col gap-4 sm:gap-6">
          <h1 className="font-serif text-[clamp(2.125rem,5.2vw,4.25rem)] font-medium leading-[1] tracking-[-0.025em] text-foreground">
            Learn how AI really works, <PenMark delay={0.6}>explained simply</PenMark>.
          </h1>
          <p className="max-w-[540px] text-[17px] leading-[1.55] text-muted-foreground sm:text-[19px]">
            Understand AI from the inside first, then build it yourself, one small step at a time.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="lg" asChild>
              <Link href="/blog">Start reading</Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/courses">See the courses</Link>
            </Button>
            <Link href="/start" className="inline-flex min-h-11 items-center text-[15px] font-medium text-muted-foreground underline decoration-primary decoration-2 underline-offset-4 hover:text-foreground">
              New here? Start here →
            </Link>
          </div>
        </div>

        <div className="flex flex-col gap-6">
          <Link
            href={`/products/${robinProduct.slug}`}
            className="group block overflow-hidden rounded-3xl border border-border bg-card shadow-[0_30px_60px_-40px_rgba(17,18,20,0.35)] transition-colors hover:border-foreground/40"
          >
            <div className="flex justify-between gap-3 px-5 py-4 font-mono text-[12px] tracking-[0.06em] text-muted-foreground sm:px-7">
              <span>FEATURED</span>
              <span className="truncate">{onSale ? 'IN THE SHOP' : 'COMING SOON'}</span>
            </div>
            <div className="relative aspect-[16/10] border-y border-border">
              {/* Animated, so the image optimizer must leave it alone. */}
              <Image src={robinProduct.thumbnailImage} alt="" fill priority unoptimized sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover" />
            </div>
            <div className="p-5 sm:p-7">
              <span className="block font-serif text-[22px] font-medium leading-[1.15] tracking-[-0.01em] group-hover:text-primary sm:text-[30px] sm:leading-[1.12]">
                {robinPost.title}
              </span>
              <p className="mt-3 line-clamp-3 font-serif text-[17px] leading-[1.6] text-muted-foreground sm:text-lg">{robinProduct.shortDescription}</p>
              <div className="mt-5 flex items-end justify-end">
                {/* Looks like a button; the whole card is the one link. */}
                <span className={buttonVariants({ variant: 'primary' })}>See what Robin does</span>
              </div>
            </div>
          </Link>
        </div>
      </Container>
    </section>
  );
}
