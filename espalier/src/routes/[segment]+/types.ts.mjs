import { createTemplate } from 'espalier';
import { requireImports } from '../../../../analysis/checks.mjs';
import { exportsOf, report, sourceOf } from '../../../../analysis/source.mjs';

export const description = 'the types of its schemas, where something uses one';
export const guidance = `
\`Params\`, \`Query\`, \`Body\` and \`Answer\`, each \`z.infer<typeof ...>\` of the schema of its name. It has those that
are imported somewhere, as a query imports the \`Body\` it writes, and is there only where one is.
`;
export const optional = true;

const NAMES = ['Params', 'Query', 'Body', 'Answer'];

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  requireImports(
    ctx,
    file,
    { values: [], types: ['./schema.js'], packages: ['zod'] },
    'The types of an endpoint are those of its schemas.',
  );
  for (const { name, node } of exportsOf(file))
    if (!NAMES.includes(name))
      report(
        ctx,
        node,
        'endpoint-type',
        `An endpoint's types are ${NAMES.join(', ')}: ${name} is none.`,
      );
}

export const template = createTemplate(
  () => `import type { z } from 'zod';
import type { bodySchema } from './schema.js';

export type Body = z.infer<typeof bodySchema>;
`,
);
