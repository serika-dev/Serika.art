'use client';

import Link from 'next/link';
import { ArrowRight, Upload, UserRound } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';

const ACCOUNTS_URL = process.env.NEXT_PUBLIC_ACCOUNTS_URL || 'https://accounts.serika.dev';

/**
 * The footer's call to action: join and upload for visitors, upload and your
 * profile once signed in. Renders the visitor version until auth is known.
 */
export default function FooterJoin() {
  const { user } = useAuth();

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-base font-semibold text-white sm:text-lg">
          {user ? 'Made something new?' : 'Got art to share?'}
        </p>
        <p className="mt-1 text-sm text-zinc-400">
          {user
            ? 'Upload it and tag it so people can find it.'
            : 'Join free and post your work next to 4M+ artworks.'}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {user ? (
          <>
            <Link
              href="/upload"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-4 text-sm font-medium text-white transition-colors hover:bg-violet-500"
            >
              <Upload className="h-4 w-4" aria-hidden />
              Upload
            </Link>
            <Link
              href={`/user/${encodeURIComponent(user.username)}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-700 px-4 text-sm font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:text-white"
            >
              <UserRound className="h-4 w-4" aria-hidden />
              Your profile
            </Link>
          </>
        ) : (
          <>
            <a
              href={`${ACCOUNTS_URL}/register`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-4 text-sm font-medium text-white transition-colors hover:bg-violet-500"
            >
              Create account
              <ArrowRight className="h-4 w-4" aria-hidden />
            </a>
            <Link
              href="/upload"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-700 px-4 text-sm font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:text-white"
            >
              <Upload className="h-4 w-4" aria-hidden />
              Upload
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
