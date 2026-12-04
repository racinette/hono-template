import { createTemplate } from 'espalier';
import {
  declarationOf,
  requireImports,
  requireOneExport,
} from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';
import { nameOf } from './schema.ts.mjs';

export const description = 'what it is, and how it is answered';
export const guidance = `
\`export const route = endpoint({ ... })\`: the summary and the description, the schemas of its parameters,
every status it answers with, and \`read\`, which reads with \`queries.ts\` and gives back
\`reply(status, body, headers)\`. What is left to it is reshaping what was read, a few lines where they are
used. An answer several endpoints give, such as no order of a number, is one value of
\`shared/functions/\`.

It imports its own two files, \`http/\`, \`shared/\` and the domains, and never Kysely: its reads are in
\`queries.ts\`.

Its folders are named as a URL is written, in lower case with dashes, and a parameter as a variable is:
\`[order]\`.
`;

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  const route = requireOneExport(ctx, file, 'route');
  if (route && declarationOf(route)?.by !== 'endpoint')
    ctx.emit({
      code: 'endpoint',
      message:
        'A route is declared as endpoint({ ... }), of src/shared/functions/endpoint.ts.',
    });
  requireImports(
    ctx,
    file,
    {
      values: [
        './schema.ts',
        './queries.ts',
        'src/http/*',
        'src/shared/functions/*',
        'src/shared/queries/*',
        'src/shared/schemas/*',
        'src/database/domains.ts',
      ],
      without: ['kysely'],
    },
    'A route is of its own files, the library and what is shared. Its reads are in its queries.ts.',
  );
  for (const step of ctx.captures.segment)
    if (!/^([a-z][a-z0-9]*(-[a-z0-9]+)*|\[[a-z][A-Za-z0-9]*\])$/.test(step))
      ctx.emit({
        code: 'url-name',
        message: `${step} is a part of the URL: write it as to-send, or as a parameter, [order].`,
      });
}

export const template = createTemplate(({ captures }) => {
  const name = nameOf(captures);
  return `import { reply } from '#src/http/endpoint.ts';
import { endpoint } from '#src/shared/functions/endpoint.ts';
import { TODO } from './queries.ts';
import { ${name}Schema } from './schema.ts';

export const route = endpoint({
  summary: 'TODO: what it gives, in a line',
  description: 'TODO: what it holds, what is left out, and how long it lives.',
  answers: { 200: ${name}Schema },
  read: async ({ db }) => reply(200, { TODO: await TODO(db) }),
});
`;
});
