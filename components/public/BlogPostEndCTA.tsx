'use client';

import { motion } from 'framer-motion';
import { SiteIcon } from '@/components/ui/SiteIcon';
import NewsletterSignupForm from './NewsletterSignupForm';

/**
 * BlogPostEndCTA
 *
 * Compact newsletter card at the end of every article: a short heading, then
 * the email field and Subscribe on one row when there's room (stacked on
 * phones). Uses NewsletterSignupForm for all form logic and the double opt-in.
 */
export default function BlogPostEndCTA() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5 }}
      className="mt-12 rounded-2xl border border-border bg-card p-4 sm:p-5"
      data-testid="article-subscribe"
    >
      <div className="mb-3 flex items-center gap-3">
        <SiteIcon kind="newsletter" size={28} className="shrink-0 text-foreground" />
        <h2 className="font-serif text-[19px] font-medium leading-[1.25] text-foreground sm:text-[21px]">
          Get one helpful email when there&apos;s something new.
        </h2>
      </div>

      <NewsletterSignupForm source="blog-post-end" variant="compact" />
    </motion.div>
  );
}
