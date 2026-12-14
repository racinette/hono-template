/**
 * Where the services of compose.yaml are on this machine: the addresses of envs/serve.env.example, but for a
 * port the environment moves, as compose.yaml does, by `[NAME]_PORT` for `[NAME]_URL`. So a machine where
 * another project has the ports runs every test by `DATABASE_PORT=5472 npm run verify`, and no file changes.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';

/** `url`, at the port of the environment's `variable` where it has one. */
export function moved(url: string, variable: string): string {
  const port = process.env[variable];
  if (port === undefined || port === '') return url;
  const there = new URL(url);
  there.port = port;
  return String(there);
}

/** What envs/serve.env.example says, with each `[NAME]_URL` at the port of `[NAME]_PORT`. */
export const example: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(
    parseEnv(
      readFileSync(
        path.resolve(import.meta.dirname, '../../envs/serve.env.example'),
        'utf8',
      ),
    ),
  ).flatMap(([name, value]) =>
    value === undefined
      ? []
      : [
          [
            name,
            name.endsWith('_URL')
              ? moved(value, `${name.slice(0, -'_URL'.length)}_PORT`)
              : value,
          ],
        ],
  ),
);
