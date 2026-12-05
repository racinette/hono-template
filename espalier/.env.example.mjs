import { parseEnv } from 'node:util';
import * as migrate from '../src/envs/migrate.ts';
import * as serve from '../src/envs/serve.ts';

export const description =
  'where the services are on a developer’s machine, and who the programs are to them';
export const guidance = `
Every variable a program reads of its environment, as the services of \`compose.yaml\` have it, so that a copy
of it, \`.env\`, runs each program. It is read by the schema of each program, of \`src/envs/\`: a variable is added to both,
and one that no schema knows is refused here. It has no real secret, as git has it.
`;

/** The schema of each program, by its file. One more program is one more line here. */
const SCHEMAS = {
  'src/envs/migrate.ts': migrate.migrateEnvSchema,
  'src/envs/serve.ts': serve.serveEnvSchema,
};

export async function lint({ read, emit, files }) {
  const set = parseEnv(await read());
  for (const file of await files('src/envs/*.ts'))
    if (!Object.hasOwn(SCHEMAS, file))
      emit({
        code: 'env',
        message: `${file} is not read here: add its schema to SCHEMAS of espalier/.env.example.mjs.`,
      });
  for (const [file, schema] of Object.entries(SCHEMAS))
    for (const { path, message } of schema.safeParse(set).error?.issues ?? [])
      emit({
        code: 'env',
        message: `${path.join('.')}: ${message} The schema of ${file} reads it.`,
      });
  const known = Object.values(SCHEMAS).flatMap(({ shape }) =>
    Object.keys(shape),
  );
  for (const name of Object.keys(set))
    if (!known.includes(name))
      emit({
        code: 'env',
        message: `${name} is read by no schema of src/envs/: take it out, or say there what it is.`,
      });
}
