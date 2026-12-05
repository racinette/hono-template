import { readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

/** The settings of an environment, of its file in `configs/`, as the project's schema reads them. */
export function configOf<Config extends z.ZodType>(
  schema: Config,
  environment: string,
): z.output<Config> {
  const file = `configs/${environment}.json`;
  const root = path.resolve(import.meta.dirname, '../../..');
  let text;
  try {
    text = readFileSync(path.join(root, file), 'utf8');
  } catch (error) {
    throw new Error(`There is no ${file}.`, { cause: error });
  }
  const { data, error } = schema.safeParse(JSON.parse(text));
  if (error !== undefined)
    throw new Error(`${file} is invalid:\n${z.prettifyError(error)}`);
  return data;
}
