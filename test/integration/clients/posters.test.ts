/** The client of the posters, on a directory of its own: what it keeps of bytes that end well, and of others nothing. */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { posters } from '../../../src/clients/posters/client.js';

describe('the posters', () => {
  let root: string;
  let directory: string;
  before(async () => {
    root = await mkdtemp(join(tmpdir(), 'posters-'));
    // One that is not there yet, which the client makes.
    directory = join(root, 'kept');
  });
  after(() => rm(root, { recursive: true }));
  const bytesOf = (text: string) =>
    new Response(text).body ?? new ReadableStream<Uint8Array>();
  const keep = (film: string, type: 'image/jpeg' | 'image/png', text: string) =>
    posters({ directory }).keep(film, type, bytesOf(text));

  test('keep the bytes as a file of the film’s name and the type’s ending, in place of the one it had', async () => {
    assert.deepEqual(await keep('metropolis', 'image/jpeg', 'first'), {
      output: { bytes: 5 },
    });
    assert.deepEqual(await keep('metropolis', 'image/png', 'the second'), {
      output: { bytes: 10 },
    });
    assert.deepEqual(await readdir(directory), ['metropolis.png']);
    const held = await readFile(join(directory, 'metropolis.png'), 'utf8');
    assert.equal(held, 'the second');
  });

  test('give a poster as it is kept, its bytes as they are read, and null where a film has none', async () => {
    const found = await posters({ directory }).of('metropolis');
    assert.ok('output' in found && found.output !== null);
    const { stream, keptAtMs, ...said } = found.output;
    assert.deepEqual(said, { type: 'image/png', bytes: 10 });
    assert.ok(Math.abs(keptAtMs - Date.now()) < 60_000);
    assert.equal(await new Response(stream).text(), 'the second');
    for (const none of ['solaris', '../metropolis'])
      assert.deepEqual(await posters({ directory }).of(none), {
        output: null,
      });
  });

  test('keep nothing of bytes that end badly, and the one it had stays', async () => {
    const broken = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(Buffer.from('half'));
        controller.error(new Error('It broke.'));
      },
    });
    const kept = await posters({ directory }).keep(
      'metropolis',
      'image/png',
      broken,
    );
    assert.ok('error' in kept);
    assert.equal((kept.error as Error).message, 'It broke.');
    assert.deepEqual(await readdir(directory), ['metropolis.png']);
  });

  test('are an error for a name that is none of a file', async () => {
    const kept = await keep('../metropolis', 'image/png', 'out');
    assert.ok('error' in kept);
    assert.deepEqual(await readdir(root), ['kept']);
  });
});
