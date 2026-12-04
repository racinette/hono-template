# Hono template

HTTP APIs with Hono, Zod and Kysely over PostgreSQL. The folders are the URLs and the methods, and an
endpoint declares once what it takes and every status it answers with, each with its schema.
The rules under `espalier/` generate the `AGENTS.md` guidance and check the tree; that guidance is the specification.

**As it stands, anyone who reaches the API may write.** There are no logins and no permissions. Every write
goes through `src/shared/methods/writing.ts`, which is where a project checks who may. Pages of any origin may
ask the API (`origin: '*'` in `src/http/server.ts`), which is right only while no cookie identifies anybody.
Nor is there a pattern here for idempotency keys, file uploads or background jobs.

## Setup

It needs the Node version `package.json` says, and Docker for the database.

```sh
npm ci --ignore-scripts
npm run hooks          # once in a clone: git runs npm run check before each commit
npm run verify         # every check and test; it starts the database

cp .env.example .env
npm run migrate
npm run serve          # http://127.0.0.1:8797/api/docs
```

`npm run check` is all of `verify` that needs no database. `npm run db:down` stops the database.

The database listens on port 5462 and the API on 8797. A second project on one machine needs others: the
database's is in `compose.yaml`, `.env.example` and `test/support/database.ts`, and the API's is `HTTP_PORT`.

## Starting a project

Once, in a repository of its own with the template committed:

```sh
npm ci --ignore-scripts
npm run init -- --name my-project
```

It takes the example out, names the project, locks its rules, and takes itself out. What is left passes `npm run verify`,
and serves `/api/status`, which says that the API and its database answer.

A locked rule does not change without a person's word. Everything in `espalier/` is locked but the declarations
of endpoints, so adding one needs nobody. Frozen with the rules are the commit hook, the workflow, the lint and the
settings of ESLint and TypeScript. `npm run architecture:unlock` lets the next commit change any of it, and is over
with that commit. In a pull request the job `locks` shows such a change by failing.

## Adding an endpoint

```js
// espalier/src/routes/api/orders/'[order]'/PATCH/ESPALIER.mjs
export const instanceOf = '[segment]+';
export const description = 'changes an order';
```

```sh
npx espalier create 'src/routes/api/orders/[order]/PATCH/'   # schema.ts, queries.ts and route.ts, to fill in
npm run routes && npm run guidance
```

| File         | Holds                                                                                                                                             |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schema.ts`  | The Zod schemas of its parameters, its body and its answers. A value JSON has no form of is a codec, so a route gives the rows as they were read. |
| `queries.ts` | What it asks of the database, with Kysely's builder. It is its own until a second endpoint needs it, which moves it to `src/shared/queries/`.     |
| `route.ts`   | What it is, every status it answers with, and how it is read or written: `get({ ... })`, `post`, `put`, `patch`, or `remove` for a DELETE.        |

A table is a file of `migrations/`, after which `npm run db:types` writes its types.

## Reads and writes

A GET is read in one snapshot, as a role of the database that only reads. Its answer has an ETag, and its URL
is the one that writes each parameter as its schema does.

Any other method is written in one transaction, as a role that may write rows and not change the schema. It is
undone whole where something is thrown, and where the answer is 400 or above. A body is JSON of 100,000 bytes
at most, and a field its schema does not know is refused.

While the database is away, whether its connections are refused, ended or silent, the API goes on and answers
500, and as before once it is back. `test/db/outage.test.ts` puts it through each. A write that fails so leaves
nothing half done. **Nothing is tried again:** where the database is lost as a write commits, the caller gets a
500 and the write may or may not have happened.

## The example

A cinema, under `/api/films`. Each pattern is in it once:

| Pattern                                                        | Where, in `src/`                                                 |
| -------------------------------------------------------------- | ---------------------------------------------------------------- |
| A paged list, by a cursor                                      | `routes/api/films/GET/`, with `page` and `cursorOf` of `http/`   |
| A row added in two tables, and the 409 the insert itself tells | `routes/api/films/POST/`                                         |
| A parameter in the path                                        | `routes/api/films/[film]/GET/`                                   |
| A change of what the body names alone                          | `routes/api/films/[film]/PATCH/`                                 |
| A row taken out, or a 404                                      | `routes/api/films/[film]/DELETE/`                                |
| A path below another                                           | `routes/api/films/[film]/screenings/GET/`                        |
| A query, schemas and an answer several endpoints share         | `filmNamed.ts`, `films.ts` and `noSuchFilm.ts` of `shared/`      |
| What Kysely has no word for                                    | `shared/sql/arrayOf.ts`                                          |
| Values of the database as JSON has them                        | `shared/schemas/stored.ts`                                       |
| A domain of the database as a type                             | `slug`, of `migrations/0001_films.sql` and `database/domains.ts` |

`scripts/init.ts` lists all that is the example's.
