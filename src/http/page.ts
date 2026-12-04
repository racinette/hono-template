import type { AliasableExpression, Kysely } from 'kysely';

/**
 * A page of a list: so many rows in the order of the columns named, from the first one or `after` a
 * position. `next` is the position the next page is after, null where this is the last. A page is read
 * by where the last one ended and not by how many rows came before it, so a row added or taken out
 * meanwhile neither repeats another nor hides one.
 *
 * The columns tell any two rows apart, none of them is ever null, and each holds no more than its value
 * here does: of a time, `timestamptz(3)`, as a `Date` has milliseconds. An index on them in this order
 * is what makes a page cheap.
 */
export async function page<
  Row extends object,
  Column extends keyof Row & string,
>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Of any tables: the list's rows are what matters.
  db: Pick<Kysely<any>, 'selectFrom'>,
  list: AliasableExpression<Row>,
  {
    order,
    direction = 'asc',
    after,
    limit,
  }: {
    readonly order: readonly [Column, ...Column[]];
    readonly direction?: 'asc' | 'desc';
    readonly after?: Pick<Row, Column> | undefined;
    readonly limit: number;
  },
): Promise<{
  readonly rows: readonly Row[];
  readonly next: Pick<Row, Column> | null;
}> {
  let query = db.selectFrom(list.as('list')).selectAll();
  for (const column of order) query = query.orderBy(column, direction);
  if (after !== undefined) {
    // Kysely types a tuple by its length, which is this list's to say: as if it were two here.
    const columns = order as unknown as readonly [string, string];
    const values = order.map((column) => after[column]) as [unknown, unknown];
    query = query.where((eb) =>
      eb(
        eb.refTuple(...columns),
        direction === 'asc' ? '>' : '<',
        eb.tuple(...values),
      ),
    );
  }
  // One more than the page tells whether there is another.
  const found = (await query.limit(limit + 1).execute()) as Row[];
  const rows = found.slice(0, limit);
  return { rows, next: found.length > limit ? (rows.at(-1) ?? null) : null };
}
