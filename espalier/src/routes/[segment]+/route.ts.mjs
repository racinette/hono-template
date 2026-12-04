import { createTemplate } from 'espalier';
import {
  declarationOf,
  requireImports,
  requireOneExport,
} from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';
import { methodOf, nameOf } from './schema.ts.mjs';

export const description = 'what it is, and how it is answered';
export const guidance = `
\`export const route = get({ ... })\`, with the function of its method: \`get\`, \`post\`, \`put\`, \`patch\` or, of a
DELETE, \`remove\`. It has the summary and the description, the schemas of its parameters and its body, every
status it answers with, and \`read\`, or \`write\` of a method that writes, which asks the database with
\`queries.ts\` and gives back \`reply(status, body, headers)\`. What is left to it is reshaping what was read, a few
lines where they are used. An answer several endpoints give, such as no order of a number, is one value of
\`shared/functions/\`.

An answer of 400 or above undoes what its \`write\` has written, and so does a throw. Nothing is tried again:
where the database is lost as a write commits, the caller gets a 500 and the write may have happened or not. So
what a caller asks again after a 500 may already be there, which a POST says with an answer it declares, a 409.

It imports its own two files, \`http/\`, \`shared/\` and the domains, and never Kysely: what it asks is in
\`queries.ts\`.

Its path's folders are named as a URL is written, in lower case with dashes, and a parameter as a variable is:
\`[order]\`.
`;

/** The function each method is declared with, by the folder's name. */
const DECLARED_WITH = {
  GET: 'get',
  POST: 'post',
  PUT: 'put',
  PATCH: 'patch',
  DELETE: 'remove',
};
const functions = Object.values(DECLARED_WITH);

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  const route = requireOneExport(ctx, file, 'route');
  if (route && !functions.includes(declarationOf(route)?.by))
    ctx.emit({
      code: 'endpoint',
      message:
        "A route is declared as get({ ... }), or with another method's function of src/shared/methods/.",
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
        ...functions.map((name) => `src/shared/methods/${name}.ts`),
        'src/shared/queries/*',
        'src/shared/schemas/*',
        'src/database/domains.ts',
      ],
      without: ['kysely'],
    },
    'A route is of its own files, the library and what is shared. What it asks is in its queries.ts.',
  );
  const path = ctx.captures.segment.slice(0, -1);
  if (!(methodOf(ctx.captures) in DECLARED_WITH))
    ctx.emit({
      code: 'method',
      message: `An endpoint is in the folder of its method, GET, POST, PUT, PATCH or DELETE, and ${methodOf(ctx.captures)} is none: put it in one below.`,
    });
  for (const step of path)
    if (!/^([a-z][a-z0-9]*(-[a-z0-9]+)*|\[[a-z][A-Za-z0-9]*\])$/.test(step))
      ctx.emit({
        code: 'url-name',
        message: `${step} is a part of the URL: write it as to-send, or as a parameter, [order].`,
      });
}

export const template = createTemplate(({ captures }) => {
  const name = nameOf(captures);
  const method = methodOf(captures);
  const declaredWith = DECLARED_WITH[method];
  const body = ['POST', 'PUT', 'PATCH'].includes(method);
  const [schemas, declared, reading, answer] =
    method === 'DELETE'
      ? [
          `${name}ParamsSchema`,
          `params: ${name}ParamsSchema,
  answers: { 204: null }`,
          'write',
          `{
    await TODO(db);
    return reply(204, null);
  }`,
        ]
      : [
          `${body ? `${name}BodySchema, ` : ''}${name}Schema`,
          `${body ? `body: ${name}BodySchema,\n  ` : ''}answers: { 200: ${name}Schema }`,
          method === 'GET' ? 'read' : 'write',
          'reply(200, { TODO: await TODO(db) })',
        ];
  return `import { reply } from '#src/http/endpoint.ts';
import { ${declaredWith} } from '#src/shared/methods/${declaredWith}.ts';
import { TODO } from './queries.ts';
import { ${schemas} } from './schema.ts';

export const route = ${declaredWith}({
  summary: 'TODO: what it is for, in a line',
  description: 'TODO: what it holds or does, and what is left out.',
  ${declared},
  ${reading}: async ({ db }) => ${answer},
});
`;
});
