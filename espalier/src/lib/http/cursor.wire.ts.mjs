import {
  requireCounterpart,
  requireImports,
} from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export const description = 'a cursor as a client has it: the text alone';
export const guidance = `
What \`npm run build:wire\` builds in the place of \`cursor.ts\`: \`cursorOf\` there is the text of the cursor, which a
client gives back as it was, and reads nothing of. \`cursor.ts\` makes its codec of it.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    { values: [], types: ['src/lib/http/types.ts'], packages: ['zod'] },
    'What a client is given of a cursor is text, of zod alone.',
  );
  await requireCounterpart(ctx);
}
