import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { slug } from '../../../../../../src/database/domains.js';
import { route } from '../../../../../../src/routes/api/films/POST/route.js';
import { asked, context } from '../../../../../support/context.js';
import type { Given } from '../../../../../support/context.js';

const NOSFERATU = {
  film: slug('nosferatu'),
  title: 'Nosferatu',
  year: 1922,
  minutes: 94,
};

describe('POST /api/films', () => {
  let given: Given<{ readonly caller: string }>;
  beforeEach(async () => {
    given = await context({ caller: 'ann' });
  });
  const add = (actors: string[]) =>
    route.handle(
      // What holds the transaction is no part of this: it is the database itself.
      { ...given.context, tx: given.db, afterCommit: [] },
      asked({ body: { ...NOSFERATU, actors } }),
    );
  const actors = () =>
    given.db
      .selectFrom('actors')
      .select(['billing', 'name'])
      .orderBy('billing')
      .execute();

  test('201: adds the film, with its actors as they are billed', async () => {
    const answer = await add(['Max Schreck', 'Greta Schröder']);
    assert.equal(answer.status, 201);
    assert.deepEqual(answer.body, NOSFERATU);
    assert.deepEqual(await actors(), [
      { billing: 1, name: 'Max Schreck' },
      { billing: 2, name: 'Greta Schröder' },
    ]);
  });

  test('409: where a film has the name, and nothing is added', async () => {
    await add(['Max Schreck']);
    const answer = await add(['Klaus Kinski']);
    assert.equal(answer.status, 409);
    assert.equal(answer.body.error, 'filmTaken');
    assert.deepEqual(await actors(), [{ billing: 1, name: 'Max Schreck' }]);
  });
});
