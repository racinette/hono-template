/**
 * Makes a key for somebody who may write, and says it, once: `npm run key -- --caller ann`. Only its hash is
 * kept, so a key that is lost is made again. `npm run key -- --revoke ann` takes back every key of one, and
 * says how many: each still lets its caller on for as long as the cache keeps whose it is.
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
if (
  (flag !== '--caller' && flag !== '--revoke') ||
  caller === '' ||
  others.length > 0
) {
  process.stderr.write(
    'Usage: npm run key -- --caller ann, or npm run key -- --revoke ann\n',
  );
  process.exit(1);
}
// Nothing is logged, so what is written is the key alone, or how many were taken back.
const db = connect<DB>(env.DATABASE_URL, { log: logger('silent'), max: 1 });
try {
  if (flag === '--revoke') {
    const revoked = await db
      .updateTable('api_keys')
      .set({ revoked_at: new Date() })
      .where('caller', '=', caller)
      .where('revoked_at', 'is', null)
      .returning('hash')
      .execute();
    process.stdout.write(`${String(revoked.length)}\n`);
  } else {
    const key = randomBytes(32).toString('base64url');
    await db
      .insertInto('api_keys')
      .values({ hash: keyHash(key), caller })
      .execute();
    process.stdout.write(`${key}\n`);
  }
} finally {
  await db.destroy();
}
