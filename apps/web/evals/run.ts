export {}

const args = process.argv.slice(2)
const mastery =
  args.includes('--dry-run') ||
  args.includes('--help') ||
  args.some((arg) =>
    ['--mode', '--base-url', '--concurrency', '--category', '--id', '--limit', '--judge-model'].includes(arg),
  )

if (mastery) await import('./mastery')
else await import('./conversation')
