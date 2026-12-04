/**
 * Endpoints of the tests' own, one of each method, over a table of theirs: what every endpoint has is tested
 * by them, whatever the project's are.
 */
import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import { z } from 'zod';
import type { Database, Reader } from '../../src/database/types.ts';
import { reply } from '../../src/http/reply.ts';
import { DELETE } from '../../src/shared/methods/DELETE.ts';
import { GET } from '../../src/shared/methods/GET.ts';
import { PATCH } from '../../src/shared/methods/PATCH.ts';
import { POST } from '../../src/shared/methods/POST.ts';
import { PUT } from '../../src/shared/methods/PUT.ts';

/** Makes the table, as the role that owns the database. */
export const makeThings = (db: Database) =>
  sql`CREATE TABLE things (name text PRIMARY KEY CHECK (name <> 'bad'), size integer NOT NULL DEFAULT 0)`.execute(
    db,
  );

type Things = Kysely<{
  things: { name: string; size: number | undefined };
}>;
/** A connection as it knows the table, which the generated types do not. */
const things = (db: Reader) => db as unknown as Things;

const add = (db: Reader, name: string) =>
  things(db)
    .insertInto('things')
    .values({ name, size: undefined })
    .onConflict((on) => on.doNothing())
    .returning('name')
    .executeTakeFirst();
const count = async (db: Reader): Promise<number> =>
  (await things(db).selectFrom('things').select('name').execute()).length;

const name = z.string().toLowerCase().describe('Its name.');
const size = z.number().int().describe('How large it is, in no unit.');
const params = z.object({ name }).describe('Which thing it is.');
const sized = z.object({ name, size }).describe('The thing.');

const together = z
  .strictObject({
    how: z.enum(['together', 'apart']).describe('In a snapshot, or not.'),
  })
  .describe('How they are counted.');
const kinds = z
  .strictObject({
    kind: z.string().toLowerCase().default('any').describe('Of which kind.'),
  })
  .describe('What is asked for.');
const named = z
  .strictObject({
    names: z.array(z.string()).min(1).describe('The names of all of them.'),
  })
  .describe('What to add.');

/** A thing is there already, which undoes what adds it. */
class There extends Error {
  readonly thing: string;

  constructor(thing: string) {
    super(`${thing} is there.`);
    this.thing = thing;
  }
}

/** The endpoints. `meanwhile` is done between two reads of a GET, and after each row a POST adds. */
export const thingRoutes = (
  meanwhile: () => Promise<unknown> = () => Promise.resolve(),
) => ({
  '/api/things': {
    GET: GET({
      summary: 'How many there are, twice',
      description: 'In a snapshot, or each by itself.',
      query: together,
      answers: { 200: z.array(z.number()).readonly().describe('Both counts.') },
      handle: async ({ db }, { query: { how } }) => {
        const twice = async (reader: Reader) => {
          const first = await count(reader);
          await meanwhile();
          return [first, await count(reader)];
        };
        if (how === 'apart') return reply(200, await twice(db));
        const snapshot = db
          .transaction()
          .setIsolationLevel('repeatable read')
          .setAccessMode('read only');
        return reply(200, await snapshot.execute(twice));
      },
    }),
    POST: POST({
      summary: 'Adds things',
      description: 'All of them, or none where one is there.',
      body: named,
      answers: {
        201: z.number().describe('How many were added.'),
        409: z.string().describe('The name that is there.'),
      },
      handle: async ({ db }, { body: { names } }) => {
        try {
          await db.transaction().execute(async (tx) => {
            for (const name of names) {
              if ((await add(tx, name)) === undefined) throw new There(name);
              await meanwhile();
            }
          });
        } catch (error) {
          if (error instanceof There) return reply(409, error.thing);
          throw error;
        }
        return reply(201, names.length, { 'Cache-Control': 'public' });
      },
    }),
  },
  '/api/things/{name}': {
    GET: GET({
      summary: 'A thing',
      description: 'By its name.',
      params,
      query: kinds,
      answers: { 200: sized, 404: null },
      handle: async ({ db }, { params: { name } }) => {
        if (name === 'written') await things(db).deleteFrom('things').execute();
        const found = await things(db)
          .selectFrom('things')
          .select(['name', 'size'])
          .where('name', '=', name)
          .$narrowType<{ size: number }>()
          .executeTakeFirst();
        return found === undefined
          ? reply(404, null)
          : reply(200, found, { 'Cache-Control': 'max-age=60' });
      },
    }),
    PUT: PUT({
      summary: 'Puts a thing',
      description: 'Added, or changed where it is there.',
      params,
      body: z.strictObject({ size }).describe('What it is.'),
      answers: { 200: sized },
      handle: async ({ db }, { params: { name }, body: { size } }) =>
        reply(
          200,
          await things(db)
            .insertInto('things')
            .values({ name, size })
            .onConflict((on) => on.column('name').doUpdateSet({ size }))
            .returning(['name', 'size'])
            .$narrowType<{ size: number }>()
            .executeTakeFirstOrThrow(),
        ),
    }),
    PATCH: PATCH({
      summary: 'Changes a thing',
      description: 'Its size.',
      params,
      body: z.strictObject({ size: size.optional() }).describe('What changes.'),
      answers: { 200: sized, 404: null },
      handle: async ({ db }, { params: { name }, body: { size } }) => {
        const changed = await things(db)
          .updateTable('things')
          .set({ name, size })
          .where('name', '=', name)
          .returning(['name', 'size'])
          .$narrowType<{ size: number }>()
          .executeTakeFirst();
        return changed === undefined ? reply(404, null) : reply(200, changed);
      },
    }),
    DELETE: DELETE({
      summary: 'Takes a thing out',
      description: 'By its name.',
      params,
      answers: { 204: null, 404: null },
      handle: async ({ db }, { params: { name } }) => {
        const removed = await things(db)
          .deleteFrom('things')
          .where('name', '=', name)
          .returning('name')
          .executeTakeFirst();
        return reply(removed === undefined ? 404 : 204, null);
      },
    }),
  },
  '/api/things/{name}/grow': {
    POST: POST({
      summary: 'Grows a thing',
      description: 'By one, and without a body.',
      params,
      answers: { 204: null },
      handle: async ({ db }, { params: { name } }) => {
        await things(db)
          .updateTable('things')
          .set((eb) => ({ size: eb('size', '+', 1) }))
          .where('name', '=', name)
          .execute();
        return reply(204, null);
      },
    }),
  },
});

/** The names of the things there are, as the database has them. */
export async function thingsIn(db: Database): Promise<readonly string[]> {
  const found = await things(db)
    .selectFrom('things')
    .select('name')
    .orderBy('name')
    .execute();
  return found.map(({ name }) => name);
}
