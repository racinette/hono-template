import { createTemplate } from 'espalier';
import {
  requireImports,
  requireOneExport,
} from '../../../../analysis/checks.mjs';
import { nodesIn, report, sourceOf, ts } from '../../../../analysis/source.mjs';

export const description = 'the calls, made of its configuration';
export const guidance = `
One function, named as the folder is, which makes the client of its settings and connects to nothing yet.

Each call ends in a given time: one of \`fetch\` has a \`signal\`, \`AbortSignal.timeout(...)\`, which is of the
whole answer, and one of a package that package's own limit. Nothing is asked again. What comes back is read
through \`schema.ts\`, so what does not fit is an error and no data. A call gives its error back as a value, so
a handler cannot forget it: \`Promise<{ readonly rating: Rating | null } | { readonly error: unknown }>\`.

Every client has a \`close\`, which ends what it keeps open and is called once, as the program stops. One that
keeps nothing open has an empty one: \`() => Promise.resolve()\`.

It imports its own files and packages, and nothing else of \`src/\`.
`;

export const nameOf = ({ service }) =>
  service.replace(/-(\w)/g, (_, letter) => letter.toUpperCase());

const isFetch = (node) =>
  ts.isCallExpression(node) &&
  /^(globalThis\.)?fetch$/.test(node.expression.getText());
const hasSignal = ({ arguments: [, options] }) =>
  options !== undefined &&
  ts.isObjectLiteralExpression(options) &&
  options.properties.some(({ name }) => name?.getText() === 'signal');

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  requireOneExport(ctx, file, nameOf(ctx.captures));
  requireImports(
    ctx,
    file,
    { values: ['./schema.ts'], types: ['./types.ts'] },
    'A client is of its service alone.',
  );
  for (const node of nodesIn(file))
    if (isFetch(node) && !hasSignal(node))
      report(
        ctx,
        node,
        'timeout',
        'Give it a signal, AbortSignal.timeout(...): a service that does not answer holds whoever asks.',
      );
}

export const template = createTemplate(({ captures }) => {
  const name = nameOf(captures);
  const type = `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
  return `import { answerSchema } from './schema.ts';
import type { ${type} } from './types.ts';

/** TODO: what it is, and how long an answer is waited for. */
export const ${name} = ({
  url,
  timeoutMs = 2000,
}: {
  readonly url: string;
  readonly timeoutMs?: number;
}): ${type} => ({
  ask: async () => {
    try {
      const signal = AbortSignal.timeout(timeoutMs);
      const response = await fetch(new URL('/TODO', url), { signal });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(\`The answer is a \${String(response.status)}.\`);
      }
      return { answer: answerSchema.parse(await response.json()) };
    } catch (error) {
      return { error };
    }
  },
  close: () => Promise.resolve(),
});
`;
});
