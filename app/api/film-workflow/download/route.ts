import { NextRequest, NextResponse } from 'next/server';

import dbConnect from '@/lib/db/connection';
import { FILM_FILE_KINDS, getFilmFiles, isValidFilmLink, type FilmFileKind } from '@/lib/services/film-workflow';
import { privateFileFetchUrl } from '@/lib/storage/files';

export const dynamic = 'force-dynamic';

const NO_STORE = 'private, no-store';

// GET /api/film-workflow/download?r=…&t=…&file=guide|code
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const back = (status: string) => {
    // Relative, because behind the load balancer req.url carries the container's own host.
    return new NextResponse(null, { status: 303, headers: { Location: `/tuesday/download?status=${status}`, 'Cache-Control': NO_STORE } });
  };

  if (!isValidFilmLink(searchParams.get('r'), searchParams.get('t'))) return back('invalid');
  const kind = searchParams.get('file') as FilmFileKind;
  if (!FILM_FILE_KINDS.includes(kind)) return back('invalid');

  try {
    await dbConnect();
    const file = (await getFilmFiles())[kind];
    const url = file ? await privateFileFetchUrl(file.url) : null;
    if (!file || !url) return back('error');

    const response = await fetch(url, { redirect: 'error' });
    if (!response.ok || !response.body) {
      console.error(`Film workflow file could not be fetched: ${response.status}`);
      return back('error');
    }
    const plainName = file.fileName.replace(/[^a-zA-Z0-9._-]/g, '_') || 'download';
    const length = response.headers.get('Content-Length');
    return new NextResponse(response.body, {
      headers: {
        'Content-Type': kind === 'guide' ? 'application/pdf' : 'application/zip',
        'Content-Disposition': `attachment; filename="${plainName}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
        'Cache-Control': NO_STORE,
        ...(length ? { 'Content-Length': length } : {}),
      },
    });
  } catch (error) {
    console.error('Film workflow download error:', error);
    return back('error');
  }
}
