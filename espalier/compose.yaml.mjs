export const description = 'the database for development and tests';
export const guidance = `
The image of \`db\` says its PostgreSQL to the minor version, \`postgres:18.7-alpine\`, and it is the one the unit
tests run on, in their own process: that of the \`@electric-sql/pglite\` of \`package.json\`. So the two change
together, a newer image with the PGlite that has its PostgreSQL. The rule knows which has which for the versions
it lists; one it does not know is added to the list, with what \`SELECT version()\` says on it. Where
\`database.config.ts\` has the unit tests on the server, \`engine: 'postgres'\`, they run on the image itself,
and PGlite is not asked.

\`pgsql-parser\`, which reads the statements of the migrations for \`database.config.ts\`, is PostgreSQL's own
parser, and of the same version as the image: its first number is the image's.

The image may be another than \`postgres\`, one with an extension, as \`timescale/timescaledb:2.21.2-pg18\`, where
the rule knows how its tag says the PostgreSQL in it, \`IMAGES\`: one it does not know is added there, as it
checks nothing of an image it cannot read.
`;

/** The PostgreSQL each version of @electric-sql/pglite has, as `SELECT version()` said on it. */
export const POSTGRES_OF = {
  '0.3.16': '17.5',
  '0.4.6': '17.5',
  '0.5.0': '18.3',
  '0.5.4': '18.3',
  '0.5.5': '18.3',
  '0.5.8': '18.3',
  '0.5.9': '18.6',
  '0.5.12': '18.6',
  '0.5.14': '18.6',
  '0.5.15': '18.6',
  '0.5.16': '18.6',
  '0.5.17': '18.7',
  '0.6.1': '19.0',
};

/**
 * The images of PostgreSQL the rule knows, each by its name and how its tag says the PostgreSQL in it: the
 * major version, and the minor where the tag says it.
 */
export const IMAGES = {
  // postgres:18.7-alpine
  postgres: /^(?<major>\d+)(?:\.(?<minor>\d+))?(?=-|$)/,
  // timescale/timescaledb:2.21.2-pg18, the extension's version and then PostgreSQL's
  'timescale/timescaledb': /-pg(?<major>\d+)(?:\.(?<minor>\d+))?(?=-|$)/,
};

/** The image of the service `db`, as its lines say it: undefined where there is none. */
const imageOfDb = (text) => {
  const lines = text.split('\n');
  const at = lines.findIndex((line) => /^\s+db:\s*$/.test(line));
  if (at === -1) return undefined;
  const depth = lines[at].search(/\S/);
  for (const line of lines.slice(at + 1)) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    if (line.search(/\S/) <= depth) return undefined;
    const [, image] = /^\s+image:\s*['"]?([^'"\s]+)/.exec(line) ?? [];
    if (image !== undefined) return image;
  }
  return undefined;
};

export async function lint({ read, emit }) {
  const image = imageOfDb(await read());
  if (image === undefined) {
    emit({
      code: 'database-image',
      message:
        'compose.yaml has no service db with an image: it is the database of the integration tests, and its PostgreSQL is checked against what reads the migrations.',
    });
    return;
  }
  const at = image.lastIndexOf(':');
  const [name, tag] =
    at > image.lastIndexOf('/')
      ? [image.slice(0, at), image.slice(at + 1)]
      : [image, ''];
  const form = Object.hasOwn(IMAGES, name) ? IMAGES[name] : undefined;
  if (form === undefined) {
    emit({
      code: 'database-image',
      message: `Which PostgreSQL ${image} is is not known here: add ${name} to IMAGES in espalier/compose.yaml.mjs, with how its tag says it, so that what is checked of it is checked.`,
    });
    return;
  }
  const { major, minor } = form.exec(tag)?.groups ?? {};
  if (major === undefined) {
    emit({
      code: 'postgres-version',
      message: `${image} does not say which PostgreSQL it is: name it by a tag that does, as postgres:18.7-alpine.`,
    });
    return;
  }
  const { devDependencies = {}, dependencies = {} } = JSON.parse(
    await read('package.json'),
  );
  const packages = { ...dependencies, ...devDependencies };
  // What reads the migrations' statements is PostgreSQL's own parser, of one version of it.
  const parser = packages['pgsql-parser'];
  const [parsed] = /^\d+/.exec(parser ?? '') ?? [];
  if (parsed !== undefined && parsed !== major)
    emit({
      code: 'parser-version',
      message: `This is PostgreSQL ${major}, and pgsql-parser ${parser} reads SQL as PostgreSQL ${parsed} does: the two are of one version, so that a statement the database takes is one the parser reads.`,
    });
  // Where the unit tests are on the server, they run on this image, and PGlite is not asked.
  const config = await read('database.config.ts').catch(() => '');
  if (/^\s*engine:\s*['"]postgres['"]/m.test(config)) return;
  const pglite = packages['@electric-sql/pglite'];
  if (minor === undefined) {
    emit({
      code: 'postgres-version',
      message: `${image} says PostgreSQL ${major}, and not which of it: the unit tests run on @electric-sql/pglite ${pglite}, of one minor version, so name the image by a tag that says it, or have them on the server, engine: 'postgres' in database.config.ts.`,
    });
    return;
  }
  const composed = `${major}.${minor}`;
  const tested = Object.hasOwn(POSTGRES_OF, pglite)
    ? POSTGRES_OF[pglite]
    : undefined;
  const matching = Object.keys(POSTGRES_OF).filter(
    (version) => POSTGRES_OF[version] === composed,
  );
  if (tested === undefined)
    emit({
      code: 'postgres-version',
      message: `Which PostgreSQL @electric-sql/pglite ${pglite} has is not known here: add it to POSTGRES_OF in espalier/compose.yaml.mjs, with what SELECT version() says on it.`,
    });
  else if (tested !== composed)
    emit({
      code: 'postgres-version',
      message: `This is PostgreSQL ${composed}, and the unit tests run on ${tested}, of @electric-sql/pglite ${pglite}: ${matching.length > 0 ? `PGlite ${matching.at(-1)} has ${composed}` : `no PGlite listed has ${composed}`}, and postgres:${tested} is what this PGlite has.`,
    });
}
