import { randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { method } from '#src/lib/clients/method.js';
import { keptSchema, posterSchema, posterTypeSchema } from './schema.js';
import type { PosterType, Posters } from './types.js';

/** The ending of a file of each type. */
const ENDINGS = { 'image/jpeg': 'jpg', 'image/png': 'png' } as const;

/**
 * The posters as files of a directory of this machine, `metropolis.jpg`, which is made where it is not there.
 * That is an example's store: two machines that run the API have two directories, and a project keeps its
 * files where all of them reach, with a client like this one.
 */
export const posters = ({
  directory,
}: {
  readonly directory: string;
}): Posters => ({
  of: method({
    output: posterSchema.nullable(),
    streams: true,
    run: async (film: string) => {
      if (!/^[a-z0-9-]+$/.test(film)) return null;
      for (const type of posterTypeSchema.options) {
        const path = join(directory, `${film}.${ENDINGS[type]}`);
        const found = await stat(path).catch(() => null);
        if (found === null) continue;
        const stream = Readable.toWeb(createReadStream(path));
        return { type, bytes: found.size, keptAtMs: found.mtimeMs, stream };
      }
      return null;
    },
  }),
  keep: method({
    output: keptSchema,
    run: async (
      film: string,
      type: PosterType,
      bytes: ReadableStream<Uint8Array>,
    ) => {
      if (!/^[a-z0-9-]+$/.test(film))
        throw new RangeError(`${film} is no name of a file.`);
      await mkdir(directory, { recursive: true });
      const path = (ending: string) => join(directory, `${film}.${ending}`);
      // Written beside it and then named, so that a poster is all there or not at all.
      const part = path(`${randomUUID()}.part`);
      try {
        await pipeline(Readable.fromWeb(bytes), createWriteStream(part));
        await rename(part, path(ENDINGS[type]));
      } catch (error) {
        await rm(part, { force: true });
        throw error;
      }
      // The one it had, where that was of another type.
      for (const ending of Object.values(ENDINGS))
        if (ending !== ENDINGS[type]) await rm(path(ending), { force: true });
      return { bytes: (await stat(path(ENDINGS[type]))).size };
    },
  }),
  close: () => Promise.resolve(),
});
