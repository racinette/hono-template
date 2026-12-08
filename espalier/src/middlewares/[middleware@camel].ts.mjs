import { createTemplate } from 'espalier';
import {
  declarationOf,
  requireImports,
  requireOneExport,
} from '../../../analysis/checks.mjs';
import { sourceOf } from '../../../analysis/source.mjs';

export const description =
  'a middleware: what a request goes through before its endpoint, and its answer after';
export const guidance = `
One export, named as the file is and declared with \`middleware\` of \`lib/http/\`: the statuses it answers with
by itself, each with its schema, and \`run\`, which is given the context, the request as it arrived and \`next\`.
What it reads of the context and what it adds to it are the types of those parameters:

\`\`\`ts
export const signedIn = middleware({
  answers: { 401: unauthorizedSchema },
  run: async ({ db }: Pick<Context, 'db'>, { headers }, next: Next<{ user: User }>) => {
    const user = await userOf(db, headers);
    return user ? next({ user }) : reply(401, { error: 'unauthorized', message: 'Sign in.' });
  },
});
\`\`\`

It answers by itself, and the request goes no further, or lets it on with \`next\`, whose answer it gives back,
as it is or with other headers: \`{ ...answer, headers: { ...answer.headers, 'X-Left': left } }\`. By default no
body or parameter is read by a schema before \`next\`, and of the path's parameters it has the text the URL
wrote. With \`decoded: true\`, the server reads the path and query parameters by the endpoint's schemas first
(answering 400 when they do not read, and reusing the result for the handler), and \`run\` declares the decoded
\`params\` and \`query\` slice it reads, \`Decoded<Params, Query>\`: every endpoint behind it is then checked by
TypeScript to declare matching schemas. What it does around \`next\`, inside a function that holds something
while it runs, a lock or a transaction, it holds for all of the request.

What nothing after it is to have of the context it names in \`removes\`, and the server takes out: what holds a
transaction for the request says \`removes: { db: true }\` and \`next({ tx })\`, so a handler behind it has \`tx\`
and no \`db\`, by its type and in fact, and cannot ask another connection by mistake.

One that checks who asks says how a caller tells it, \`security: { key: { type: 'http', scheme: 'bearer' } }\`,
which the API's description then has, with each endpoint behind it as one that needs it: so \`/api/docs\` takes
the key once, and sends it. It is the description's alone, and checks nothing.

A handler behind it is tested without it, given what it adds as the test says it. Its own test,
\`test/unit/middlewares/\`, calls \`run\` with a context, \`arrived({ headers })\` (or \`decoded({ params, query })\`
for a \`decoded: true\` middleware) of \`test/support/context.ts\` and a \`next\` of the test's: what it lets on and
with what, and each status it answers.

It imports \`lib/http/\`, \`shared/\`, the domains, and the types of the context, of \`database/\` and of the clients.
`;

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  const { middleware } = ctx.captures;
  const made = requireOneExport(ctx, file, middleware);
  if (made && declarationOf(made)?.by !== 'middleware')
    ctx.emit({
      code: 'middleware',
      message: `It is declared with middleware of lib/http/: export const ${middleware} = middleware({ answers, run }).`,
    });
  requireImports(
    ctx,
    file,
    {
      values: ['src/lib/http/*', 'src/shared/**', 'src/database/domains.ts'],
      types: ['src/database/*', 'src/types.ts', 'src/clients/*/types.ts'],
      packages: [],
    },
    'A middleware is of the library and what is shared: what it asks, it asks by the context.',
  );
}

export const template = createTemplate(
  ({
    captures: { middleware },
  }) => `import { middleware } from '#src/lib/http/middleware.js';
import type { Next } from '#src/lib/http/types.js';
import type { Context } from '#src/types.js';

/** TODO: what it lets on, and what it answers whoever it does not. */
export const ${middleware} = middleware({
  answers: {},
  run: (_: Context, __, next: Next) => next(),
});
`,
);
