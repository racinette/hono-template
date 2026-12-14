/**
 * What the API stands on, as the program makes it of the addresses in envs/serve.env.example, `addresses.ts`,
 * and the settings of configs/test.json, but for those a test has its own of.
 */
import type { Logger } from 'pino';
import { dependenciesOf } from '../../src/bin/shared/dependencies.js';
import { configSchema } from '../../src/config.js';
import { configOf } from '../../src/lib/settings/config.js';
import { envOf } from '../../src/lib/settings/env.js';
import { serveEnvSchema } from '../../src/envs/serve.js';
import type { Config } from '../../src/types.js';
import { example } from './addresses.js';

export { example };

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
