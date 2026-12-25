'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { Alert } from '@/components/ui/Alert';
import type { FilmFileKind, FilmFiles } from '@/lib/services/film-workflow';

const rows: Array<{ kind: FilmFileKind; label: string; accept: string; extension: string }> = [
  { kind: 'guide', label: 'The guide (PDF)', accept: '.pdf,application/pdf', extension: '.pdf' },
  { kind: 'code', label: 'The code pack (ZIP)', accept: '.zip,application/zip,application/x-zip-compressed', extension: '.zip' },
];

const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export default function FilmWorkflowFiles({ files }: { files: FilmFiles }) {
  const router = useRouter();
  const [busy, setBusy] = useState<FilmFileKind | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const upload = async (kind: FilmFileKind, extension: string, file: File) => {
    if (!file.name.toLowerCase().endsWith(extension)) {
      setResult({ ok: false, text: `Choose a ${extension} file here.` });
      return;
    }
    setBusy(kind);
    setResult(null);
    try {
      const body = new FormData();
      body.append('file', file);
      const stored = await fetch('/api/upload/product-file', { method: 'POST', body });
      const storedJson = await stored.json();
      if (!stored.ok) throw new Error(storedJson.error || 'Upload failed');

      const saved = await fetch('/api/admin/film-workflow', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, url: storedJson.url, fileName: storedJson.fileName, fileSize: storedJson.fileSize }),
      });
      const savedJson = await saved.json();
      if (!saved.ok) throw new Error(savedJson.error || 'The file uploaded but could not be saved');
      setResult({ ok: true, text: `${file.name} is live. Readers get it from now on.` });
      router.refresh();
    } catch (error) {
      setResult({ ok: false, text: error instanceof Error ? error.message : 'Upload failed' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      {rows.map(({ kind, label, accept, extension }) => {
        const current = files[kind];
        return (
          <div key={kind} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="font-semibold">{label}</p>
              <p className="mt-1 truncate text-sm text-muted-foreground">
                {current ? `${current.fileName} · ${megabytes(current.fileSize)}` : 'Not uploaded yet'}
              </p>
            </div>
            <label className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-foreground px-5 text-[15px] font-medium transition-colors focus-within:ring-2 focus-within:ring-ring hover:bg-secondary has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
              {busy === kind ? 'Uploading…' : current ? 'Replace' : 'Upload'}
              <input
                type="file"
                accept={accept}
                disabled={busy !== null}
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void upload(kind, extension, file);
                }}
              />
            </label>
          </div>
        );
      })}
      {result ? <Alert variant={result.ok ? 'success' : 'destructive'}>{result.text}</Alert> : null}
    </div>
  );
}
