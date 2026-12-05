import { createTemplate } from 'espalier';
import { requireImports } from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';
import { nameOf } from './client.ts.mjs';

export const description = 'the client as a handler has it, and what it gives';

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    { values: [], types: ['./schema.js', 'src/lib/clients/types.ts'] },
    'A client is of its service alone.',
  );
}

export const template = createTemplate(({ captures }) => {
  const name = nameOf(captures);
  return `import type { z } from 'zod';
import type { ClientMethod } from '#src/lib/clients/types.js';
import type { answerSchema } from './schema.js';

/** TODO: what it knows or does. */
export type ${name.charAt(0).toUpperCase()}${name.slice(1)} = {
  /** TODO: what it is asked, and what it gives. */
  readonly ask: ClientMethod<[], z.infer<typeof answerSchema>>;
  /** Ends what it keeps open, as the program stops. */
  readonly close: () => Promise<void>;
};
`;
});
