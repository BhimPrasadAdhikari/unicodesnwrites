'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/** Loads and starts the article's moving parts once it is on the page, and stops them when it leaves. */
export default function RobinMotion({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let stop: (() => void) | undefined;
    let left = false;
    Promise.all([import('./motion'), import('./data.json')])
      .then(([motion, data]) => {
        if (!left && ref.current) stop = motion.start(ref.current, data.default);
      })
      .catch((error) => console.error("Robin's figures could not start", error));
    return () => {
      left = true;
      stop?.();
    };
  }, []);

  return <div ref={ref}>{children}</div>;
}
