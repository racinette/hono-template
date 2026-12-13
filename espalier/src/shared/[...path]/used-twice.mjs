import { dirname } from 'node:path/posix';
import { usersOf } from '../../../../analysis/checks.mjs';

export const aggregate = true;
export const targets = ['{functions,queries,schemas}/*.ts'];
export const description = 'what is shared has two users';
export const guidance = `
Every file of \`functions/\`, \`queries/\` and \`schemas/\` has two users or more outside \`shared/\`, which import
it or a shared file that does. An endpoint is one user, whichever of its files imports. With one user it
belongs to that user, in the endpoint's own \`queries.ts\`, \`schema.ts\` or \`route.ts\`. With none it goes.

\`errors.ts\` and \`stored.ts\` are there for every endpoint there will be, and \`cursor.ts\` for every list
that is paged, and are not counted, nor is a \`.wire.ts\`, which is its file as a client has it.
`;

/** There for every endpoint: each has a module of its own, which requires it. */
const FOR_ALL = [
  'src/shared/schemas/errors.ts',
  'src/shared/schemas/stored.ts',
  'src/shared/schemas/cursor.ts',
];

/** An endpoint is one user, whichever of its files imports. */
const userOf = (path) =>
  path.startsWith('src/routes/') ? dirname(path) : path;

export async function lint(ctx) {
  const users = await usersOf(ctx, 'src/shared/', userOf);
  for (const { path } of ctx.matches) {
    if (FOR_ALL.includes(path) || path.endsWith('.wire.ts')) continue;
    const [only, ...others] = users(path);
    if (others.length > 0) continue;
    ctx.emit({
      path,
      code: 'shared-use',
      message: only
        ? `Only ${only} uses it: it belongs there until something else does.`
        : 'Nothing uses it: take it out.',
    });
  }
}
