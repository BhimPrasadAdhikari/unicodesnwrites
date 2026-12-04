'use client';

import { useMemo, useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';

import { CourseCard } from '@/components/public/CourseCard';

type CatalogCourse = React.ComponentProps<typeof CourseCard>['course'];

export function CourseCatalog({ courses }: { courses: CatalogCourse[] }) {
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState('all');

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return courses.filter((course) => {
      const matchesLevel = level === 'all' || course.level === level;
      const haystack = [course.title, course.summary, course.topic, ...course.tags].join(' ').toLowerCase();
      return matchesLevel && (!normalized || haystack.includes(normalized));
    });
  }, [courses, level, query]);

  // Search and level filter only help once there are enough courses to sift.
  const showFilters = courses.length > 3;

  return (
    <div>
      {showFilters ? (
      <div className="mb-4 grid w-full grid-cols-[minmax(0,1fr)_auto] gap-2 sm:max-w-md">
        <label className="flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-3 focus-within:ring-2 focus-within:ring-ring">
          <Search className="h-4 w-4 text-muted-foreground" />
          <span className="sr-only">Search courses</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search courses…" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
        </label>
        <label className="flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-medium focus-within:ring-2 focus-within:ring-ring">
          <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
          <span className="sr-only">Course level</span>
          <select value={level} onChange={(event) => setLevel(event.target.value)} className="bg-transparent outline-none">
            <option value="all">All levels</option>
            <option value="foundation">Foundation</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>
        </label>
      </div>
      ) : null}

      {filtered.length ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((course) => <CourseCard key={course.slug} course={course} />)}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-border bg-muted/25 px-6 py-20 text-center">
          <h2 className="text-xl font-medium">No courses match yet.</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">Try another word or level. New courses are added from time to time.</p>
        </div>
      )}
    </div>
  );
}

