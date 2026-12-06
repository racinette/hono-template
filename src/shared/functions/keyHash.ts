import { createHash } from 'node:crypto';

/** What is kept of a key, in the database and in the cache: its SHA-256, in hexadecimal. */
export const keyHash = (key: string): string =>
  createHash('sha256').update(key).digest('hex');
