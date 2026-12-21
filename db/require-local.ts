// The integration checks create temporary visitors and exercise quota limits.
const database = process.env.DATABASE_URL
if (!database || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(database).hostname))
  throw Error('Use local Postgres for verification')
