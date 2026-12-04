/** What the API stands on, as the program makes it of the settings in .env.example, but for those a test has its own of. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';
import type { Logger } from 'pino';
import { configOf, serveConfigSchema } from '../../src/bin/shared/config.ts';
import { dependenciesOf } from '../../src/bin/shared/dependencies.ts';

export const example = parseEnv(
  readFileSync(path.resolve(import.meta.dirname, '../../.env.example'), 'utf8'),
);

/** Nothing connects until it is asked, so without settings of its own it asks nobody. */
export const made = (
  log: Logger,
  settings: Readonly<Record<string, string>> = {},
) =>
  dependenciesOf(configOf(serveConfigSchema, { ...example, ...settings }), log);
