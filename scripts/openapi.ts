/**
 * Generates openapi.json, the API as it describes itself at /api/openapi.json, from the endpoints: what a
 * change of one changes for whoever calls the API is then read in the change itself. With `--check` it
 * writes nothing and fails when the committed file differs from what it would write.
 */
import { pino } from 'pino';
import { api } from '../src/app.js';
import type { Dependencies } from '../src/types.js';
import { generated } from './generated.js';

// Nothing is handled, so nothing is asked of what a handler is given.
const described = { log: pino({ level: 'silent' }) } as unknown as Dependencies;
const response = await api(described).request('/api/openapi.json');
if (!response.ok)
  throw new Error(`The API does not describe itself: ${response.status}.`);

await generated('openapi.json', 'openapi', await response.text());
