/**
 * Makes a key for somebody who may write, and says it, once: `npm run key -- --caller ann`. Only its hash is
 * kept, so a key that is lost is made again. One is taken back by its row's `revoked_at`.
 */
import { randomBytes } from 'node:crypto';
import type { DB } from '#src/database/types.gen.js';
import { keyEnvSchema } from '#src/envs/key.js';
import { connect } from '#src/lib/database/connect.js';
import { logger } from '#src/lib/programs/log.js';
import { envOf } from '#src/lib/settings/env.js';
import { keyHash } from '#src/shared/functions/keyHash.js';

const env = envOf(keyEnvSchema, process.env);
const [flag, caller = '', ...others] = process.argv.slice(2);
if (flag !== '--caller' || caller === '' || others.length > 0) {
  process.stderr.write('Usage: npm run key -- --caller ann\n');
  process.exit(1);
}
const key = randomBytes(32).toString('base64url');
// Nothing is logged, so what is written is the key alone.
const db = connect<DB>(env.DATABASE_URL, { log: logger('silent'), max: 1 });
try {
  await db
    .insertInto('api_keys')
    .values({ hash: keyHash(key), caller })
    .execute();
  process.stdout.write(`${key}\n`);
} finally {
  await db.destroy();
}
