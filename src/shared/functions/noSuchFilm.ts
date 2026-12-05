import { reply } from '#src/lib/http/reply.ts';

/** The answer where no film has the name a path gives. */
export const noSuchFilm = reply(404, {
  error: 'noSuchFilm',
  message: 'No film has this name.',
});
