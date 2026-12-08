/**
 * Writes dist/wire/, what a client imports of the API: the schemas of the endpoints, with each `.wire.ts` in
 * the place of the file it stands for, so that they read the JSON as a client has it. A project exports it by
 * `exports` of package.json.
 */
import path from 'node:path';
import { wire } from './wire.js';

const written = wire(path.resolve(import.meta.dirname, '..'));
console.log(`dist/wire/: ${String(written.length)} files.`);
