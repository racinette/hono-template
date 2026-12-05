import { createTemplate } from 'espalier';
import { requireImports, requireOneExport } from '../../../analysis/checks.mjs';
import { sourceOf } from '../../../analysis/source.mjs';

export const description = 'the environment variables of one program';
export const guidance = `
Named as the program of \`src/bin/\` that reads it, \`envs/serve.ts\` for \`bin/serve.ts\`, with one export, its
schema: \`serveEnvSchema\`. It is a \`z.object\`, as a machine sets a great deal more, and has \`ENVIRONMENT\`.
\`envs/serve.env.example\` has every variable of it, which the rules compare, and a test reads by the schema.
`;

export const nameOf = ({ program }) =>
  `${program.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())}EnvSchema`;

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  requireOneExport(ctx, file, nameOf(ctx.captures));
  requireImports(
    ctx,
    file,
    { values: ['src/lib/settings/env.ts'], packages: ['zod'] },
    'What the environment sets is said by zod alone.',
  );
  const example = `envs/${ctx.captures.program}.env.example`;
  if (!(await ctx.files('envs/*')).includes(example))
    ctx.emit({
      code: 'env',
      message: `There is no ${example}: it has each variable of this, as a developer's machine has it.`,
    });
  const program = `src/bin/${ctx.captures.program}.ts`;
  if (!(await ctx.files('src/bin/*.ts')).includes(program))
    ctx.emit({
      code: 'env-program',
      message: `There is no ${program}: an environment is that of a program, and named as it.`,
    });
}

export const template = createTemplate(
  ({ captures }) => `import { z } from 'zod';
import { environmentSchema } from '#src/lib/settings/env.ts';

/** TODO: which program's, and how it is run. */
export const ${nameOf(captures)} = z.object({
  ENVIRONMENT: environmentSchema,
  // TODO: each address and secret it needs, with what it is.
});
`,
);
