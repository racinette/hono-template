/**
 * What the API stands on, as the program makes it of the addresses in envs/serve.env.example and the settings of
 * configs/test.json, but for those a test has its own of.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';
import type { Logger } from 'pino';
import { dependenciesOf } from '../../src/bin/shared/dependencies.js';
import { configSchema } from '../../src/config.js';
import { configOf } from '../../src/lib/settings/config.js';
import { envOf } from '../../src/lib/settings/env.js';
import { serveEnvSchema } from '../../src/envs/serve.js';
import type { Config } from '../../src/types.js';

export const example = parseEnv(
  readFileSync(
    path.resolve(import.meta.dirname, '../../envs/serve.env.example'),
    'utf8',
  ),
);

/** Nothing connects until it is asked, so without addresses of its own it asks nobody. */
export const made = (
  log: Logger,
  addresses: Readonly<Record<string, string>> = {},
  change: (config: Config) => Config = (config) => config,
) =>
  dependenciesOf(
    envOf(serveEnvSchema, { ...example, ...addresses }),
    change(configOf(configSchema, 'test')),
    log,
  );
