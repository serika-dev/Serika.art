// Runs once when the Next.js server starts.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  // libvips defaults to one thread per core and caches recent operations. The
  // site, imports and workers all share this process, so keep both small
  // (memory grew to ~9.5 GB during big imports without this).
  const sharp = (await import('sharp')).default;
  sharp.concurrency(2);
  sharp.cache(false);
  const { startHealthMonitor } = await import('./lib/healthMonitor');
  startHealthMonitor();
  {
    const { startSampleWorker } = await import('./lib/sampleWorker');
    startSampleWorker();
  }
  if (process.env.AUTOTAG_BACKFILL === 'true') {
    const { startAutotagWorker } = await import('./lib/autotagWorker');
    startAutotagWorker();
  }
  if (process.env.RATING_CHECK === 'true') {
    const { startRatingCheckWorker } = await import('./lib/ratingCheckWorker');
    startRatingCheckWorker();
  }
  if (process.env.TAG_UNDERSCORE_MIGRATION === 'true') {
    const { startTagUnderscoreMigration } = await import('./lib/tagUnderscoreMigration');
    startTagUnderscoreMigration();
  }
}
