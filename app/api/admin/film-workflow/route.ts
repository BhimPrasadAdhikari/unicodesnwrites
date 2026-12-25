import { NextRequest, NextResponse } from 'next/server';

import { AdminAccessError, requireAdminSession } from '@/lib/auth/admin';
import dbConnect from '@/lib/db/connection';
import { recordAdminAction } from '@/lib/services/admin-audit';
import { filmFileSchema, saveFilmFile } from '@/lib/services/film-workflow';

// PUT /api/admin/film-workflow — point the /tuesday download at a file already uploaded to private storage
export async function PUT(req: NextRequest) {
  try {
    const session = await requireAdminSession();
    const parsed = filmFileSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid file' }, { status: 400 });
    }
    await dbConnect();
    await saveFilmFile(parsed.data);
    await recordAdminAction(session, {
      action: 'update',
      targetType: 'film-workflow',
      summary: `${parsed.data.kind}: ${parsed.data.fileName}`,
    });
    return NextResponse.json({ message: 'Saved' });
  } catch (error) {
    if (error instanceof AdminAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Film workflow file save error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
