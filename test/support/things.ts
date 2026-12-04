/**
 * Endpoints of the tests' own, one of each method, over a table of theirs: what every endpoint has is tested
 * by them, whatever the project's are.
 */
import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import { z } from 'zod';
import type { Database, Reader } from '../../src/database/connect.ts';
import { reply } from '../../src/http/endpoint.ts';
import { get } from '../../src/shared/methods/get.ts';
import { patch } from '../../src/shared/methods/patch.ts';
import { post } from '../../src/shared/methods/post.ts';
import { put } from '../../src/shared/methods/put.ts';
import { remove } from '../../src/shared/methods/remove.ts';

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

const params = z.object({ name: z.string().toLowerCase() });
const sized = z.object({ name: z.string(), size: z.number() });

/** The endpoints. `meanwhile` is done between two reads of a GET, and after each row a POST adds. */
export const thingRoutes = (
  meanwhile: () => Promise<unknown> = () => Promise.resolve(),
) => ({
  '/api/things': {
    POST: post({
      summary: 'Adds things',
      description: 'A name at a time.',
      body: z.strictObject({ names: z.array(z.string()) }),
      // Of more than three, the answer is not its schema's.
      answers: { 201: z.number().max(3), 409: z.string() },
      write: async ({ db, body: { names } }) => {
        for (const name of names) {
          const added = await things(db)
            .insertInto('things')
            .values({ name, size: undefined })
            .onConflict((on) => on.doNothing())
            .returning('name')
            .executeTakeFirst();
          if (added === undefined) return reply(409, name);
          await meanwhile();
        }
        return reply(201, names.length, { 'Cache-Control': 'public' });
      },
    }),
  },
  '/api/things/{name}': {
    GET: get({
      summary: 'Things',
      description: 'How many there are, twice.',
      params,
      query: z.object({ kind: z.string().toLowerCase().optional() }),
      answers: { 200: z.array(z.number()).readonly(), 404: null },
      read: async ({ db, params: { name } }) => {
        if (name === 'none') return reply(404, null);
        if (name === 'kept')
          return reply(200, [], { 'Cache-Control': 'max-age=60' });
        const count = async () =>
          (await things(db).selectFrom('things').select('name').execute())
            .length;
        const first = await count();
        await meanwhile();
        if (name === 'written') await things(db).deleteFrom('things').execute();
        return reply(200, [first, await count()]);
      },
    }),
    PUT: put({
      summary: 'Puts a thing',
      description: 'Added, or changed where it is there.',
      params,
      body: z.strictObject({ size: z.number().int() }),
      answers: { 200: sized },
      write: async ({ db, params: { name }, body: { size } }) =>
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
    PATCH: patch({
      summary: 'Changes a thing',
      description: 'Its size.',
      params,
      body: z.strictObject({ size: z.number().int().optional() }),
      answers: { 200: sized, 404: null },
      write: async ({ db, params: { name }, body: { size } }) => {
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
    DELETE: remove({
      summary: 'Takes a thing out',
      description: 'By its name.',
      params,
      answers: { 204: null, 404: null },
      write: async ({ db, params: { name } }) => {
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
    POST: post({
      summary: 'Grows a thing',
      description: 'By one, and without a body.',
      params,
      answers: { 204: null },
      write: async ({ db, params: { name } }) => {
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
