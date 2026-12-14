# Hono template

HTTP APIs with Hono, Zod and Kysely over PostgreSQL. The folders are the URLs and the methods, and an
endpoint declares once what it takes and every status it answers with, each with its schema.
The rules under `espalier/` generate the `AGENTS.md` guidance and check the tree; that guidance is the specification.

**The example's endpoints count who asks and know who writes, and a project made of the template has neither:**
there anyone who reaches the API may ask and write, until an endpoint is put behind a middleware that checks
who may. Pages of any origin may ask the API (`http.origins` of the configuration is `"*"`), which is right only
while no cookie identifies anybody. Nor is there a pattern here for background jobs, and two things are left out on purpose: a body of
`multipart/form-data`, as a form of a page sends it, where a body is JSON or one file as it comes; and
WebSockets, where what is sent to a page as it happens is server-sent events.

## Setup

It needs the Node `.nvmrc` says, and Docker for the database and, for the example, Redis.

```sh
npm ci --ignore-scripts
npm run hooks          # once in a clone: git runs npm run check before each commit
npm run verify         # every check and test; it starts the database

cp envs/serve.env.example envs/serve.env
npm run db:reset       # the database of this machine has the schema, and no row
npm run serve          # http://127.0.0.1:8797/api/docs

cp envs/key.env.example envs/key.env
npm run key -- --caller ann   # says a key, once: the example's writes need Authorization: Bearer <key>
npm run key -- --revoke ann   # takes back every key of ann
```

`npm run check` is all of `verify` that needs no database: the unit tests are in it, on a PostgreSQL in their own
process. `npm run untested` lists the files of `src/` that have no unit test. `npm run db:down` stops the database.

The database listens on port 5462, the example's Redis on 6392 and the API on 8797. Where another project on the machine
has them, the environment moves each service of `compose.yaml` by `[NAME]_PORT`, for the `[NAME]_URL` of `envs/`, and the
tests find it there: `DATABASE_PORT=5472 CACHE_PORT=6402 npm run verify`. `envs/serve.env` then has those ports in its
URLs, and the API's is `http.port` of `configs/local.json`.

## The library and the project

`src/lib/` is the template's: what serves endpoints, connects to the database, makes a client's methods, reads
the settings and runs a program. A project uses it as it is, as one uses a framework, and it is frozen once the
project is started. It knows nothing of the project, and is given what is the project's own: its tables, its
context, the schema of its settings.

Everything else in `src/` is the project's, to change: `routes/`, `clients/`, `database/`, `envs/`, `config.ts`,
`methods.ts`, `app.ts` and the programs in `bin/`. `src/shared/` is the project's too: what two or more of
its endpoints need.

## Tests

A unit test is of one file of `src/`, at that file's path under `test/unit/`, and needs no service: an endpoint's
calls its handler with a database in the test's own process and clients of the test's own. Every endpoint has
one, which asserts each status it declares. `test/integration/` has what needs the services of `compose.yaml`:
what is asked over HTTP, what happens at once, and what becomes of the API while a service is away.

## Deploying

Development and the tests run the TypeScript of `src/` itself, by `tsx`; what is deployed is built,
`npm run build`, which writes its JavaScript to `dist/`. `npm run image` builds the image of the API, of
`docker/Dockerfile`. A deployment sets `ENVIRONMENT=production`, which is `configs/production.json`, and
`DATABASE_URL`:

```sh
docker run --env ENVIRONMENT=production --env DATABASE_URL=... --publish 8797:8797 hono-template
```

The database it is given has its schema already. **Nothing here runs a migration on a database that is
kept**: that is a migration tool's, run where the project deploys. The files of `migrations/` are in the form
[goose](https://github.com/pressly/goose) reads, which is no dependency of this project:

```sh
goose -dir migrations postgres "$DATABASE_URL" up
```

This project has
the migrations as files, reads them for its tests and its types, `database.config.ts`, and for the database
of a developer's machine, `npm run db:reset`, which makes it afresh and runs them from the first.

Which users the database has is the deployment's to say: the API needs one that reads and writes rows.
`/api/alive` says that the program answers and `/api/status` that its database does.

What it says of itself is of three kinds, none of which names who reads it:

- **The log** is JSON lines on stdout: one for each request once it is answered, with its route, its status and how
  long it took, and each line with the id of its request, which the answer has in `X-Request-Id`.
- **The metrics** are served in the format Prometheus reads, at `/metrics` on the port `metrics.port` of the
  configuration, which is another than the API's: how long requests take, by route and status, the connections
  to the database, and the process.
- **The traces** are sent where `OTEL_EXPORTER_OTLP_ENDPOINT` names an OpenTelemetry collector, over HTTP: a span
  for each request, each query and each request of another service. Without it nothing is traced, and nothing of
  it is loaded. Each line of the log then has the id of its trace too.

What only asks whether the API is there, `/api/alive` and `/api/status`, is measured, and neither logged nor
traced while it is answered well, unless whoever asks sends a trace of their own.

Any collector that takes OpenTelemetry over HTTP reads the traces. For VictoriaTraces the variable is its
address and `/insert/opentelemetry`, as `test/integration/victoria-traces.test.ts` holds against one that
runs for the test; a project that sends elsewhere takes that file out.

## Settings

They are of two kinds, read apart, each by a schema as a program starts:

- **The environment** is what the machine sets, and no repository holds: where each service is, and with which
  password. `src/envs/` says the variables of each program, and `envs/` has an example of each as a developer's machine has them.
- **The configuration** is everything else, none of it secret: ports, timeouts, the sizes of the pools.
  `src/config.ts` says the settings, and `configs/` has a file of them for each environment, `local.json` and
  `test.json`. `ENVIRONMENT` names the one a program runs by, and is `local` where it is not set. The rules read
  every file of `configs/` by the schema, so one that lacks a setting, or misspells one, is found before it runs.

## Starting a project

Once, in a repository of its own with the template committed:

```sh
npm ci --ignore-scripts
npm run init -- --name my-project
```

It takes the example out, names the project, locks its rules, and takes itself out. What is left passes `npm run verify`,
and serves `/api/alive`, which says that the program answers, and `/api/status`, which says that its database does too.

A locked rule does not change without a person's word. Everything in `espalier/` is locked but the declarations
of endpoints, so adding one needs nobody. Frozen with the rules are `src/lib/`, the commit hook, the workflow, the lint and
the settings of ESLint and TypeScript. `npm run architecture:unlock` lets the next commit change any of it, and is over
with that commit. In a pull request the job `locks` shows such a change by failing.

## Adding an endpoint

```js
// espalier/src/routes/api/orders/'[order]'/PATCH/ESPALIER.mjs
export const instanceOf = '[segment]+';
export const description = 'changes an order';
```

```sh
npx espalier create 'src/routes/api/orders/[order]/PATCH/' --with queries.ts   # with schema.ts and route.ts, to fill in
npm run routes && npm run openapi && npm run guidance
```

| File         | Holds                                                                                                                                                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `schema.ts`  | `paramsSchema`, `querySchema`, `bodySchema`, `answerSchema`, and its own errors, with Zod. Each schema and each field of one has a description. A value JSON has no form of is a codec, so a route gives the rows as they were read. |
| `queries.ts` | What it asks of the database, where it does, with Kysely's builder. It is its own until a second endpoint needs it, which moves it to `src/shared/queries/`.                                                                         |
| `route.ts`   | What it is, every status it answers with, and how it is handled: `GET({ ... })`, `POST`, `PUT`, `PATCH` or `DELETE`, as its folder is named.                                                                                         |
| `types.ts`   | The types of its schemas that another file uses, where one does.                                                                                                                                                                     |

A table is a file of `migrations/`, after which `npm run db:types` writes its types.

## What a handler has

```ts
handle: async ({ db, log, reviews }, { params, body }) => { ... }
```

The first is its context: the database, the log, and a client of each other service the API asks. The program
makes them once, in `src/bin/shared/dependencies.ts`, and closes them when it stops; a test gives others. The
second is what was read of the request. A parameter that is left out has the default of its schema. A body
is JSON of `http.mostBodyBytes` at most, of the configuration; one that is no JSON, a file, is declared
`body: streamed({ types: ['image/png'], mostBytes: 5_000_000 })`, and the handler has its bytes as they come,
`body.stream`, which nothing has read or kept: past `mostBytes` the stream fails, and the request is answered
with a 413. An answer that is no JSON is declared `200: streaming(['image/png'])`, and given as
`reply(200, { type, stream })`; it has no ETag but the one its handler gives it. One that goes on is server-sent events,
`200: events(priceSchema)`: the handler gives an `async function*` that yields `{ data }`, each written by the
schema and sent as it is yielded, and `signal` of the request says when nobody listens any more. A parameter or a field the schemas do not know is refused with a 400.

The `db` of a handler reads and writes rows, whatever its method, and cannot change the schema, by its type. The API connects as the
one user its `DATABASE_URL` names; what a user may is the deployment's to say. A handler is in no transaction unless a middleware it is behind holds one for the request, `middlewares/inTransaction.ts`, and it then has `tx` and no `db`. Another opens one around the statements that belong
together, `db.transaction().execute((tx) => ...)`, which is undone where the callback throws, and uses nothing
but `tx` in it. One that may be refused after it has
written throws an error of its own, which the handler catches around the transaction and answers.

While the database is away, whether its connections are refused, ended or silent, the API goes on and answers
500, and as before once it is back. `test/integration/outage.test.ts` puts it through each. A transaction that fails so
leaves nothing half done. **Nothing is tried again:** where the database is lost as a write commits, the caller
gets a 500 and the write may or may not have happened.

## What a request goes through first

A middleware is what is the same for many endpoints: who may ask, how often, what is held while a request is
answered. `npx espalier create src/middlewares/signedIn.ts` makes one:

```ts
export const signedIn = middleware({
  answers: { 401: unauthorizedSchema },
  run: async (
    { db }: Pick<Context, 'db'>,
    { headers },
    next: Next<{ user: User }>,
  ) => {
    const user = await userOf(db, headers);
    return user
      ? next({ user })
      : reply(401, { error: 'unauthorized', message: 'Sign in.' });
  },
});
```

- **It answers by itself, or lets the request on.** What it answers is a status it declares, which every
  endpoint behind it then has in the API's description. Nothing of the request is read by a schema before it lets the request on: neither a parameter nor the body.
- **What it gives `next` is added to the context**, so a handler behind it has `user`, by its type, and one
  that is not behind it does not compile where it reads it. Under a name the context has already, it is there
  instead.
- **What it names in `removes` is taken out of the context**, `removes: { db: true }`, so nothing after it
  has it, by its type and in fact.
- **How a caller says who they are it declares**, `security: { key: { type: 'http', scheme: 'bearer' } }`, for
  the API's description alone: `/api/docs` then takes the key, and sends it to each endpoint behind it.
- **Another header it reads it declares too**, `headers: { 'Idempotency-Key': '...' }`: the description has it
  of each endpoint behind it, and a page of another origin may send it.
- **It has the body as it arrived**, `await request.body()`, byte for byte and before any schema reads it, to
  hash or to check a signature of: `middlewares/keyed.ts`.
- **It has the answer once `next` gives it**, to give back as it is or with other headers.
- **What a handler is to do after it**, it gives the handler a place for: `inTransaction` adds `afterCommit`,
  which the handler fills and the middleware goes through once the transaction is kept.
- **What it holds around `next`**, a lock or a transaction, it holds for all of the request, and lets go in a
  `finally`, whatever the handler does: `middlewares/alone.ts`.
- **Who asks is `address`**: where the request came from, or behind proxies what the nearest says in
  `X-Forwarded-For`, as many back as `http.proxies` of the configuration says there are.

`src/methods.ts` says which endpoints are behind which, in what order, as sets of methods: `open` is behind
none, and `open.through(limited).through(signedIn)` gives the methods of endpoints that are counted first and
then known. One may be gone through twice: the example's writes are counted by where they come from before
the caller is known, and by who the caller is after. A route is declared with the method of its folder, of the set it belongs to: `GET({ ... })`, or
`open.GET({ ... })`. An endpoint's test calls its handler without them, and says itself what they would add:
`context({ user: ANN })`. A middleware has a test of its own.

## Adding a service

`npx espalier create src/clients/price-list/` makes `client.ts`, the client's methods, each of which ends in a given
time; `schema.ts`, what they give; and `types.ts`. A method is `method({ output, run })`: `run` asks the service
however it must, and a handler has `{ output }`, as the schema reads it, or `{ error }`. A connection to a cache or to a
store of files is one too. `src/clients/AGENTS.md` says where its settings go. Every client has a
`close`, which the program calls as it stops. The API starts without the service, and an endpoint that asks it declares what it answers while the service is away or wrong.

## A schema that is another project's

The API asks PostgreSQL by Kysely, and that is all it assumes of the database: who writes the migrations, and
what runs them, may be another project of the same repository, with a tool of its own. `database.config.ts`
says where the schema comes from:

```ts
export default {
  // The files, in the order of their names, without those of the way down.
  migrations: ['../../packages/db/migrations/*.sql', '!**/*.down.sql'],
  // What of a file is run, where it has the way down too.
  up: ways.dbmate,
  // What PostgreSQL in the process of a unit test cannot run, and nothing depends on.
  statement: ({ ast }, engine) =>
    engine === 'pglite' && 'GrantStmt' in ast ? [] : undefined,
  // What the API has types for, and so may name in a query.
  tables: ['public.films', 'billing.*'],
} satisfies Source;
```

The tests give an empty database all of it, every table, constraint and trigger, whatever `tables` names:
the unit tests in their own process, and the integration tests on the server of `compose.yaml`. `tables`
says only what `npm run db:types` writes types for, so a table the API does not name there does not compile
in a query. `ways`, of `scripts/schema.ts`, has the way up as dbmate, goose and node-pg-migrate mark it; another
tool's is a function of the project's own, `(text, file) => ...`. `statement` is given each statement as PostgreSQL's own parser reads it, and the engine it is to
run on; one it leaves alone is run as it is written. It is for a grant to a role that is not there, or an
extension nothing uses, and never for a table: a schema with less is another database than the one deployed.

A schema that PostgreSQL in the tests' own process cannot run, whatever is left out, has the unit tests on the
server of `compose.yaml` instead: `engine: 'postgres'`. Each test then has a copy of a database the schema was
run on once, with no row, and nothing else changes for a test. `npm run check`, and so a commit, then needs the
database started, `npm run db:up`, which without it only `npm run verify` does.

The files of `migrations/` here are goose's: numbered as `goose fix` numbers them, the way up under
`-- +goose Up` and what undoes it under `-- +goose Down`. A project of another tool has `migrations/` in that
tool's form, with `database.config.ts` and the rule of the folder, `espalier/migrations/`, changed to it.

## The example

A cinema, under `/api/films`. Each pattern is in it once:

| Pattern                                                                         | Where, in `src/`                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A paged list, by a cursor                                                       | `routes/api/films/GET/`, its `queries.ts`, and `cursorOf` of `shared/schemas/cursor.ts`                                                                                                                                                                                                                                                                                                                                                                     |
| A row added in two tables in a transaction, and the 409 the insert itself tells | `routes/api/films/POST/`                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| A parameter in the path                                                         | `routes/api/films/[film]/GET/`                                                                                                                                                                                                                                                                                                                                                                                                                              |
| A change of what the body names alone                                           | `routes/api/films/[film]/PATCH/`                                                                                                                                                                                                                                                                                                                                                                                                                            |
| A row taken out, or a 404                                                       | `routes/api/films/[film]/DELETE/`                                                                                                                                                                                                                                                                                                                                                                                                                           |
| A path below another                                                            | `routes/api/films/[film]/screenings/GET/`                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Another service asked, and a 502 while it is away or wrong                      | `clients/reviews/` and `routes/api/films/[film]/rating/GET/`                                                                                                                                                                                                                                                                                                                                                                                                |
| A connection kept open, to a cache the endpoint answers without                 | `clients/cache/`, in Redis, and the same endpoint                                                                                                                                                                                                                                                                                                                                                                                                           |
| A query, schemas and an answer several endpoints share                          | `filmNamed.ts`, `films.ts` and `noSuchFilm.ts` of `shared/`                                                                                                                                                                                                                                                                                                                                                                                                 |
| What Kysely has no word for                                                     | `shared/sql/arrayOf.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Values of the database as JSON has them                                         | `shared/schemas/stored.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| A middleware that refuses, and one whose handlers have what it adds             | `middlewares/limited.ts`, which counts in the cache, and `middlewares/signedIn.ts`, by the keys of the table `api_keys`, which the cache keeps a minute, and `npm run key -- --caller ann` makes; `methods.ts` puts every endpoint behind the first and those that write behind both                                                                                                                                                                        |
| A middleware that takes something out of the context, and gives another instead | `middlewares/inTransaction.ts`, which holds a transaction for the request, kept or undone by the status of the answer: the handler of `routes/api/films/POST/` has `tx`, and no `db`                                                                                                                                                                                                                                                                        |
| A middleware that holds something while the request is answered                 | `middlewares/alone.ts`, which holds a lock of the URL in the cache, so that a film is changed by one request at a time, whichever process each reaches                                                                                                                                                                                                                                                                                                      |
| A request that is done once, however often it is sent                           | `middlewares/keyed.ts`, which has the request name itself, `Idempotency-Key`, and says what it is, by a hash of its body; `routes/api/films/[film]/screenings/[screening]/bookings/POST/` keeps both with the booking, and answers with that again                                                                                                                                                                                                          |
| A body that is no JSON, taken and given as it comes                             | `routes/api/films/[film]/poster/PUT/`, whose body is `streamed({ types, mostBytes })` of `lib/http/`: its handler has the bytes as a stream, and sends them on to `clients/posters/`, which writes them to a directory of the machine. `routes/api/films/[film]/poster/GET/` answers with them as they are read, `streaming([...])`. That store is the example’s: a project keeps its files where every machine that runs it reaches                        |
| An answer that goes on, and what is done only once a transaction is kept        | `routes/api/films/[film]/screenings/[screening]/seats/GET/` sends how many seats are booked as server-sent events, `events(...)` of `lib/http/`, again after each booking. A booking is told of by Redis, `tell` and `told` of `clients/cache/`, once its transaction is kept: `middlewares/inTransaction.ts` gives the handler `afterCommit`, a list of what to do then. That is a showcase, as a program that stops between the two has kept and not told |
| A domain of the database as a type                                              | `slug`, of `migrations/00001_films.sql`, `database/types.ts` and `database/domains.ts`                                                                                                                                                                                                                                                                                                                                                                      |

`scripts/init.ts` lists all that is the example's.
