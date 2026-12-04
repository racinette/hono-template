import { sql } from 'kysely';
import type { Expression, RawBuilder } from 'kysely';

/** What a query of one column reads, as an array in the query's order: Postgres's `ARRAY(SELECT ...)`. */
export const arrayOf = <Row extends object>(
  query: Expression<Row>,
): RawBuilder<Row[keyof Row][]> => sql`array${query}`;
