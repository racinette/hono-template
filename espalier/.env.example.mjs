import { parseEnv } from 'node:util';
import * as env from '../src/env.ts';

export const description =
  'where the services are on a developer’s machine, and who the programs are to them';
export const guidance = `
Every variable a program reads of its environment, as the services of \`compose.yaml\` have it, so that a copy
of it, \`.env\`, runs each program. It is read by the schemas of \`src/env.ts\`: a variable is added to both, and
one that no schema knows is refused here. It has no real secret, as git has it.
`;

export async function lint({ read, emit }) {
  const set = parseEnv(await read());
  const schemas = Object.entries(env).filter(([name]) =>
    name.endsWith('EnvSchema'),
  );
  for (const [name, schema] of schemas)
    for (const { path, message } of schema.safeParse(set).error?.issues ?? [])
      emit({
        code: 'env',
        message: `${path.join('.')}: ${message} ${name} of src/env.ts reads it.`,
      });
  const known = schemas.flatMap(([, schema]) => Object.keys(schema.shape));
  for (const name of Object.keys(set))
    if (!known.includes(name))
      emit({
        code: 'env',
        message: `${name} is read by no schema of src/env.ts: take it out, or say there what it is.`,
      });
}
