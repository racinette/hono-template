import { sourceOf } from '../../analysis/source.mjs';
import { hasCode } from '../../analysis/tests.mjs';

export const aggregate = true;
export const targets = [
  'src/routes/**/route.ts',
  'src/routes/**/schema.ts',
  'src/shared/schemas/*.ts',
  'src/middlewares/*.ts',
  'test/unit/**/*.test.ts',
];
export const description = 'what must have a unit test has one';
export const guidance = `
Every endpoint has its test, \`test/unit/\` for \`src/\` and \`route.test.ts\` for \`route.ts\`, so has every middleware, and every
schema of an endpoint or of \`src/shared/schemas/\` that has code of its own: a codec, \`.refine()\`,
\`.superRefine()\` or \`.check()\`. \`npx espalier create\` of the test's path makes it to fill in. What a schema
only declares, zod holds, and its endpoint's test reads by it.
`;

const testOf = (source) =>
  `test/unit/${source.slice('src/'.length, -'.ts'.length)}.test.ts`;

export async function lint(ctx) {
  const paths = ctx.matches.map(({ path }) => path);
  for (const source of paths.filter((path) => path.startsWith('src/'))) {
    const test = testOf(source);
    if (paths.includes(test)) continue;
    if (source.endsWith('/route.ts'))
      ctx.emit({
        path: source,
        code: 'untested-endpoint',
        message: `This endpoint has no test: npx espalier create '${test}', and a test for each status it answers.`,
      });
    else if (source.startsWith('src/middlewares/'))
      ctx.emit({
        path: source,
        code: 'untested-middleware',
        message: `This middleware has no test: npx espalier create '${test}', and a test for what it lets on and for each status it answers.`,
      });
    else if (hasCode(await sourceOf(ctx, source)))
      ctx.emit({
        path: source,
        code: 'untested-schema',
        message: `This schema has a codec or a check of its own, and no test: npx espalier create '${test}'.`,
      });
  }
}
