/**
 * The API as a program of its own, started as `npm run serve` starts it, with what traces it: on the
 * addresses of envs/serve.env.example and the settings of configs/test.json, but for what the test says.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { example } from './dependencies.js';

const root = path.resolve(import.meta.dirname, '../..');

type Line = {
  readonly msg: string;
  readonly port?: number;
  readonly trace?: string;
};

export type Program = {
  /** Where the API listens. */
  readonly origin: string;
  /** Has it end as it is told to, and gives what it logged. */
  readonly stopped: () => Promise<readonly Line[]>;
  /** Ends it at once, however it is: for what tidies up after a test. */
  readonly killed: () => void;
};

/** Starts it, and gives it once it listens. */
export async function program(
  environment: Readonly<Record<string, string>>,
): Promise<Program> {
  const running = spawn(
    process.execPath,
    [
      '--import',
      'tsx',
      '--import',
      './src/bin/shared/tracing.ts',
      'src/bin/serve.ts',
    ],
    {
      cwd: root,
      env: {
        ...example,
        ENVIRONMENT: 'test',
        PATH: process.env.PATH,
        ...environment,
      },
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );
  let output = '';
  running.stdout.on('data', (data: Buffer) => (output += data.toString()));
  const lines = () =>
    output
      .split('\n')
      .filter((line) => line.startsWith('{'))
      .map((line) => JSON.parse(line) as Line);
  const listening = () =>
    lines().find(({ msg }) => msg === 'The API is listening.');
  while (listening() === undefined) {
    if (running.exitCode !== null)
      throw new Error(`The program ended before it listened:\n${output}`);
    await setTimeout(20);
  }
  return {
    origin: `http://127.0.0.1:${String(listening()?.port)}`,
    stopped: async () => {
      const exited = once(running, 'exit');
      running.kill('SIGTERM');
      await exited;
      return lines();
    },
    killed: () => {
      running.kill('SIGKILL');
    },
  };
}
