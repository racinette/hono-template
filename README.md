# Hono template

HTTP APIs with Hono, Zod and Kysely over PostgreSQL. The folders are the URLs, an endpoint's schemas say
once what it reads and answers, and every other answer than a 200 is a value it declares.
The rules under `espalier/` generate the `AGENTS.md` guidance and check the tree; that guidance is the specification.

The API answers GETs and nothing else: there is no pattern here for writes, authentication or background jobs, as none is proven yet.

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

It takes the example out, names the project, and takes itself out. What is left passes `npm run verify`,
and serves `/api/status`, which says that the API and its database answer.

## Adding an endpoint

```js
// espalier/src/routes/api/orders/'[order]'/ESPALIER.mjs
export const instanceOf = '[segment]+';
export const description = 'an order by its number';
```

```sh
npx espalier create 'src/routes/api/orders/[order]/'   # schema.ts, queries.ts and route.ts, to fill in
npm run routes && npm run guidance
```

| File         | Holds                                                                                                                                          |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `schema.ts`  | The Zod schemas of its parameters and answers. A value JSON has no form of is a codec, so a route gives the rows as they were read.            |
| `queries.ts` | Its reads of the database, with Kysely's builder. They are its own until a second endpoint needs one, which moves it to `src/shared/queries/`. |
| `route.ts`   | What it is, every status it answers with, and how it is read.                                                                                  |

A table is a file of `migrations/`, after which `npm run db:types` writes its types.

## While the database is away

The API goes on, and answers 500 until the database is back, whether its connections are refused, ended or
silent. `test/db/outage.test.ts` puts the program through each.

## The example

A cinema, under `/api/films`. Each pattern is in it once:

| Pattern                                             | Where                                                                |
| --------------------------------------------------- | -------------------------------------------------------------------- |
| A paged list, by a cursor                           | `src/routes/api/films/`, with `page` and `cursorOf` of `src/http/`   |
| A parameter in the path                             | `src/routes/api/films/[film]/`                                       |
| An endpoint below another                           | `src/routes/api/films/[film]/screenings/`                            |
| A query, a schema and an answer two endpoints share | `filmNamed.ts`, `films.ts` and `noSuchFilm.ts` of `src/shared/`      |
| What Kysely has no word for                         | `src/shared/sql/arrayOf.ts`                                          |
| Values of the database as JSON has them             | `src/shared/schemas/stored.ts`                                       |
| A domain of the database as a type                  | `slug`, in `migrations/0001_films.sql` and `src/database/domains.ts` |

`scripts/init.ts` lists all that is the example's.
