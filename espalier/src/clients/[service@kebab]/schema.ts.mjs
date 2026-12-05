import { createTemplate } from 'espalier';
import { requireImports } from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export const description = 'what the service answers';
export const guidance = `
The Zod schemas of what is read of its answers, and of no more of them. A service may say more than it did, so
they are of \`z.object\`, which leaves out what it does not know. One of a store is what is kept there.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    { values: [], types: ['src/lib/http/types.ts'], packages: ['zod'] },
    'What a service answers is said by zod alone.',
  );
}

export const template = createTemplate(
  () => `import { z } from 'zod';
import type { JsonSchema } from '#src/lib/http/types.js';

/** TODO: what it answers. */
export const answerSchema = z
  .object({
    // TODO: what is read of it.
  })
  .readonly() satisfies JsonSchema;
`,
);
