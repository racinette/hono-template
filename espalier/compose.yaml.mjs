export const description = 'the database for development and tests';
export const guidance = `
The image of \`db\` says its PostgreSQL to the minor version, \`postgres:18.7-alpine\`, and it is the one the unit
tests run on, in their own process: that of the \`@electric-sql/pglite\` of \`package.json\`. So the two change
together, a newer image with the PGlite that has its PostgreSQL. The rule knows which has which for the versions
it lists; one it does not know is added to the list, with what \`SELECT version()\` says on it.

\`pgsql-parser\`, which reads the statements of the migrations for \`database.config.ts\`, is PostgreSQL's own
parser, and of the same version as the image: its first number is the image's.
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

export async function lint({ read, emit }) {
  const [, image] = /^\s*image: postgres:(\S+)/m.exec(await read()) ?? [];
  if (image === undefined) return;
  const [composed] = /^\d+\.\d+(?=-|$)/.exec(image) ?? [];
  if (composed === undefined) {
    emit({
      code: 'postgres-version',
      message: `postgres:${image} does not say which PostgreSQL it is: write the minor version too, as postgres:18.7-alpine.`,
    });
    return;
  }
  const { devDependencies = {}, dependencies = {} } = JSON.parse(
    await read('package.json'),
  );
  const pglite = { ...dependencies, ...devDependencies }[
    '@electric-sql/pglite'
  ];
  // What reads the migrations' statements is PostgreSQL's own parser, of one version of it.
  const parser = { ...dependencies, ...devDependencies }['pgsql-parser'];
  const [parsed] = /^\d+/.exec(parser ?? '') ?? [];
  const [major] = composed.split('.');
  if (parsed !== undefined && parsed !== major)
    emit({
      code: 'parser-version',
      message: `This is PostgreSQL ${major}, and pgsql-parser ${parser} reads SQL as PostgreSQL ${parsed} does: the two are of one version, so that a statement the database takes is one the parser reads.`,
    });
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
