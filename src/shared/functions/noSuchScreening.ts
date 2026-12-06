import { reply } from '#src/lib/http/reply.js';

/** The answer where the film a path names has no screening of the number it gives. */
export const noSuchScreening = reply(404, {
  error: 'noSuchScreening',
  message: 'The film has no screening of this number.',
});
