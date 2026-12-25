import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

import AnalyticsTracker from '@/components/analytics/AnalyticsTracker';
import NewsletterSignupForm from '@/components/public/NewsletterSignupForm';
import { Container, Section } from '@/components/ui/Section';
import dbConnect from '@/lib/db/connection';
import { FILM_WORKFLOW_SOURCE, filmFilesReady, getFilmFiles } from '@/lib/services/film-workflow';

// Whether sign-ups are open depends on the uploaded files, so read them on every request.
export const dynamic = 'force-dynamic';

const title = 'Tuesday: the full workflow behind the film';
const description = 'How a 30-second 3D film was made with Claude, Blender and free computers. The prompts, the decisions and the mistakes that aren’t in the code. Free.';

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/tuesday' },
  openGraph: { title, description, url: '/tuesday', images: [{ url: '/film/tuesday-poster.jpg', width: 1280, height: 720 }] },
  twitter: { card: 'summary_large_image', title, description, images: ['/film/tuesday-poster.jpg'] },
};

const inside = [
  { title: 'The guide', body: 'Every step from first idea to final render: what I asked for, what came back, why it was wrong, and what I said next.' },
  { title: '12 prompts to copy', body: 'For the story, the stills, the “looks like a cartoon” moment, camera, physics, sound and the final render.' },
  { title: 'The free render setup', body: 'How to get five free machines working at once, how to split a film between them, and seconds per frame for every scene.' },
  { title: 'The mistakes, with their cost', body: 'Seven of them, with what each one took from me. One ate most of a day.' },
  { title: 'All the code', body: 'The whole film, the sounds, and one command that runs it on your own free Kaggle account.' },
];

const previews = [
  { src: '/film/guide-paw.jpg', alt: 'A page of the guide: the paw that took six rounds, with pictures from three versions' },
  { src: '/film/guide-lawn.jpg', alt: 'A page of the guide: finding out why the lawn flickered, with measurements' },
  { src: '/film/guide-notes.jpg', alt: 'A page of the guide: giving notes like a director, with the first and final version of the same shot' },
];

const questions = [
  { q: 'Do I need a powerful computer?', a: 'No. My laptop has 7.7 GB of RAM and no real graphics card. Blender runs on Kaggle’s free machines, and anything that has started keeps rendering with your laptop shut.' },
  { q: 'Is it really free to make a film like this?', a: 'Rendering is. The 3D scans, sounds and voice are free too. The code was written by talking to Claude in Claude Code, and that needs a Claude plan.' },
  { q: 'Do I need to know Blender or Python?', a: 'No, but you need patience and an opinion. The guide shows how to say what’s wrong with a picture in plain words, which is most of the work.' },
  { q: 'What happens to my email?', a: 'You get one message to confirm the address, then the files. You also join the free newsletter, which goes out when there’s something new. Unsubscribe in one click and keep the files.' },
];

function SignupPanel({ open }: { open: boolean }) {
  if (!open) {
    return (
      <div>
        <p className="font-serif text-2xl font-medium">The workflow opens here soon.</p>
        <p className="mt-2 text-[15px] leading-[1.6] text-muted-foreground">The files are being uploaded. Come back in a little while.</p>
      </div>
    );
  }
  return (
    <NewsletterSignupForm
      source={FILM_WORKFLOW_SOURCE}
      variant="compact"
      submitLabel="Send it to me"
      loadingLabel="Sending..."
      note="Free. Confirm your address and the download opens. You also join the newsletter; leave any time and keep the files."
    />
  );
}

export default async function TuesdayPage() {
  let open = false;
  try {
    await dbConnect();
    open = filmFilesReady(await getFilmFiles());
  } catch (error) {
    console.error('Failed to load film workflow files', error);
  }

  return (
    <div className="flex flex-col">
      <AnalyticsTracker event="newsletter_page_view" />

      <Section className="border-b border-border pb-10 pt-6 md:pb-14 md:pt-10">
        <Container>
          <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-12">
            <div>
              <video
                className="aspect-video w-full rounded-2xl bg-black"
                controls
                playsInline
                preload="metadata"
                poster="/film/tuesday-poster.jpg"
                aria-label="Tuesday, a 30-second film seen through the eyes of a dog waiting at home"
              >
                <source src="/film/tuesday.mp4" type="video/mp4" />
              </video>
              <p className="mt-3 text-sm text-muted-foreground">Tuesday. 30 seconds, best with sound.</p>
            </div>
            <div>
              <p className="text-eyebrow text-primary">Free guide, prompts and code</p>
              <h1 className="mt-3 text-title text-foreground">How this film was made, including what the code can’t show you.</h1>
              <p className="mb-6 mt-4 text-[17px] leading-[1.6] text-muted-foreground">
                Made with Claude and Blender on free computers, from a laptop that can’t open Blender. Get every prompt, decision, dead end and number.
              </p>
              <SignupPanel open={open} />
            </div>
          </div>
        </Container>
      </Section>

      <Section className="py-12 md:py-16">
        <Container>
          <h2 className="font-serif text-[clamp(1.75rem,3.5vw,2.5rem)] font-medium tracking-[-0.02em]">What you get</h2>
          <dl className="mt-6 border-t border-border">
            {inside.map((item) => (
              <div key={item.title} className="grid gap-1 border-b border-border py-5 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-8">
                <dt className="font-serif text-[22px] font-medium leading-[1.2]">{item.title}</dt>
                <dd className="text-[16px] leading-[1.6] text-muted-foreground">{item.body}</dd>
              </div>
            ))}
          </dl>
        </Container>
      </Section>

      <Section className="border-y border-border bg-card py-12 md:py-16">
        <Container>
          <h2 className="font-serif text-[clamp(1.75rem,3.5vw,2.5rem)] font-medium tracking-[-0.02em]">Read three pages now</h2>
          <p className="mt-3 max-w-2xl text-[16px] leading-[1.6] text-muted-foreground">Tap a page to open it full size.</p>
          <div className="mt-8 grid gap-6 sm:grid-cols-3">
            {previews.map((page) => (
              <a key={page.src} href={page.src} target="_blank" rel="noopener" className="block rounded-xl border border-border transition-colors hover:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Image src={page.src} alt={page.alt} width={874} height={1240} sizes="(min-width: 640px) 33vw, 100vw" className="h-auto w-full rounded-xl" />
              </a>
            ))}
          </div>
        </Container>
      </Section>

      <Section className="py-12 md:py-16">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-14">
            <div>
              <h2 className="font-serif text-[clamp(1.75rem,3.5vw,2.5rem)] font-medium tracking-[-0.02em]">Before you ask</h2>
              <dl className="mt-6 space-y-6">
                {questions.map((item) => (
                  <div key={item.q}>
                    <dt className="text-[17px] font-semibold">{item.q}</dt>
                    <dd className="mt-1 text-[16px] leading-[1.6] text-muted-foreground">{item.a}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="self-start rounded-3xl border border-border bg-card p-5 sm:p-7">
              <h2 className="mb-4 font-serif text-2xl font-medium">Get the workflow</h2>
              <SignupPanel open={open} />
            </div>
          </div>
          <p className="mt-12 border-t border-border pt-6 text-[13px] leading-[1.6] text-muted-foreground">
            3D models, adapted, under{' '}
            <a href="https://creativecommons.org/licenses/by/4.0/" className="underline underline-offset-4">CC BY 4.0</a>: boot scan by Google Research, “Dog Paw” by Brigyon (Tom Johnson), “Dog rigged” by Nyilonelycompany. The voice is AI-generated. See also the <Link href="/privacy" className="underline underline-offset-4">privacy policy</Link>.
          </p>
        </Container>
      </Section>
    </div>
  );
}
