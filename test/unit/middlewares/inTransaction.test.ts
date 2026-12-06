import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { sql } from 'kysely';
import { slug } from '../../../src/database/domains.js';
import type { Db } from '../../../src/database/types.js';
import type { Sent } from '../../../src/lib/http/types.js';
import { inTransaction } from '../../../src/middlewares/inTransaction.js';
import { arrived, context } from '../../support/context.js';
import type { Given } from '../../support/context.js';

describe('what has a request answered in one transaction', () => {
  let given: Given;
  beforeEach(async () => {
    given = await context();
  });
  const film = { film: slug('solaris'), title: 'Solaris', year: 1972 };
  /** Adds a film in the transaction it is given, and answers with the status. */
  const adding =
    (status: number) =>
    async ({ tx }: { readonly tx: Db }): Promise<Sent> => {
      await tx
        .insertInto('films')
        .values({ ...film, minutes: 166 })
        .execute();
      return { status, headers: {}, text: null };
    };
  const films = () => given.db.selectFrom('films').select('film').execute();

  test('keeps what was done where the answer is of a status under 400, and gives it as it is', async () => {
    const answer = await inTransaction.run(
      given.context,
      arrived(),
      adding(201),
    );
    assert.deepEqual(answer, { status: 201, headers: {}, text: null });
    assert.deepEqual(await films(), [{ film: film.film }]);
    assert.deepEqual(given.logged, []);
  });

  test('undoes what was done where the answer is of another status, and says so in the log', async () => {
    const answer = await inTransaction.run(
      given.context,
      arrived(),
      adding(409),
    );
    assert.equal(answer.status, 409);
    assert.deepEqual(await films(), []);
    assert.partialDeepStrictEqual(given.logged, [
      { status: 409, msg: 'A transaction was undone.' },
    ]);
  });

  test('undoes what was done where something is thrown, which it logs and passes on', async () => {
    const thrown = new Error('It broke.');
    await assert.rejects(
      inTransaction.run(given.context, arrived(), async (adds) => {
        await adding(200)(adds);
        throw thrown;
      }),
      thrown,
    );
    assert.deepEqual(await films(), []);
    assert.partialDeepStrictEqual(given.logged, [
      { err: { message: 'It broke.' }, msg: 'A transaction was undone.' },
    ]);
    // And the connection is free again.
    await inTransaction.run(given.context, arrived(), adding(200));
    assert.deepEqual(await films(), [{ film: film.film }]);
  });

  test('says in the log that nothing was kept where the transaction cannot be, and passes that on', async () => {
    await assert.rejects(
      inTransaction.run(given.context, arrived(), async ({ tx }) => {
        // What makes the transaction one that cannot be kept: a statement of it failed.
        await sql`SELECT 1 / 0`.execute(tx as never).catch(() => undefined);
        return { status: 201, headers: {}, text: null };
      }),
    );
    assert.equal(given.logged.at(-1)?.msg, 'A transaction was not kept.');
  });

  test('does what the handler left to do after, in its order, once it is kept, and none of it where it is undone', async () => {
    const done: string[] = [];
    const leaving =
      (status: number) =>
      ({
        tx,
        afterCommit,
      }: {
        readonly tx: Db;
        readonly afterCommit: (() => Promise<unknown>)[];
      }): Promise<Sent> => {
        afterCommit.push(
          async () =>
            done.push(`first, with ${String((await films()).length)}`),
          () => Promise.reject(new Error('It could not.')),
          () => Promise.resolve(done.push('last')),
        );
        return adding(status)({ tx });
      };
    await inTransaction.run(given.context, arrived(), leaving(409));
    assert.deepEqual(done, []);
    await inTransaction.run(given.context, arrived(), leaving(201));
    // What is kept is there for what is done after, and one that fails stops none of the others.
    assert.deepEqual(done, ['first, with 1', 'last']);
    assert.partialDeepStrictEqual(given.logged.slice(-1), [
      {
        err: { message: 'It could not.' },
        msg: 'What was to be done after was not.',
      },
    ]);
  });

  test('has what asks the pool while the transaction is open told so, here, as it would see nothing of it', async () => {
    await assert.rejects(
      inTransaction.run(given.context, arrived(), async () => {
        await films();
        return { status: 204, headers: {}, text: null };
      }),
      /asked by `db` while a transaction is open: ask by the transaction itself, `tx`/,
    );
    // And the transaction is undone, so the next may begin.
    await inTransaction.run(given.context, arrived(), adding(201));
    assert.equal((await films()).length, 1);
  });
});
