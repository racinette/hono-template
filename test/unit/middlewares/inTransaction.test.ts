import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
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
  });

  test('undoes what was done where the answer is of another status', async () => {
    const answer = await inTransaction.run(
      given.context,
      arrived(),
      adding(409),
    );
    assert.equal(answer.status, 409);
    assert.deepEqual(await films(), []);
  });

  test('undoes what was done where something is thrown, which it passes on', async () => {
    const thrown = new Error('It broke.');
    await assert.rejects(
      inTransaction.run(given.context, arrived(), async (adds) => {
        await adding(200)(adds);
        throw thrown;
      }),
      thrown,
    );
    assert.deepEqual(await films(), []);
    // And the connection is free again.
    await inTransaction.run(given.context, arrived(), adding(200));
    assert.deepEqual(await films(), [{ film: film.film }]);
  });
});
