/**
 * Generates src/routes.gen.ts, every endpoint by its path, from the folders of src/routes/: an
 * endpoint is a folder holding a route.ts. With `--check` it writes nothing and fails when the
 * committed file differs from what it would write.
 */
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { generated } from './generated.ts';
import { routeTable } from './route-table.ts';

const ROUTES = path.resolve(import.meta.dirname, '../src/routes');

const folders = readdirSync(ROUTES, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name === 'route.ts')
  .map((entry) => path.relative(ROUTES, entry.parentPath));

await generated('src/routes.gen.ts', 'routes', routeTable(folders));
