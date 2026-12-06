/**
 * Where the database’s schema comes from, and what of it the API has types for. The tests give an empty
 * PostgreSQL the whole of it, and `npm run db:types` reads the tables named here of that.
 *
 * The migrations may be another project’s, written and run by its own tool: `migrations` then names them where
 * they are, `up` cuts the way down off a file that has both, `up: ways.dbmate` of `scripts/schema.ts`, and `statement` leaves out what the PostgreSQL of
 * the unit tests cannot run. `scripts/schema.ts` says what each is given.
 */
import { ways } from './scripts/schema.js';
import type { Source } from './scripts/schema.js';

export default {
  migrations: ['migrations/*.sql'],
  // The files are goose's, with the way down in each.
  up: ways.goose,
  tables: ['public.*'],
} satisfies Source;
