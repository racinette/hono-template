import { bare, calledIn, nodesIn, report, ts } from './source.mjs';

// What the rules of the tests read of a test file, and of what it tests.

const RUN = ['test', 'it'];
const GROUPED = ['describe', 'suite'];

const isText = (node) =>
  node &&
  (ts.isStringLiteralLike(node) || ts.isNoSubstitutionTemplateLiteral(node));

/** A call of one of the names, itself or as `test.only(...)`: the name, what follows the dot, and what is given. */
function runBy(node, names) {
  if (!ts.isCallExpression(node)) return undefined;
  const { expression, arguments: given } = node;
  if (ts.isIdentifier(expression) && names.includes(expression.text))
    return { name: expression.text, given };
  if (
    ts.isPropertyAccessExpression(expression) &&
    ts.isIdentifier(expression.expression) &&
    names.includes(expression.expression.text)
  )
    return {
      name: expression.expression.text,
      how: expression.name.text,
      given,
    };
  return undefined;
}

/** The tests of a file: each call of `test` or `it`, with its title where that is text, and its function. */
export const testsIn = (file) =>
  nodesIn(file).flatMap((node) => {
    const run = runBy(node, RUN);
    if (!run) return [];
    const [first] = run.given;
    return [
      {
        node,
        title: isText(first) ? first.text : undefined,
        // The function it is given, or the name of one.
        body: run.given.find(
          (each, place) =>
            ts.isArrowFunction(each) ||
            ts.isFunctionExpression(each) ||
            (place > 0 && ts.isIdentifier(each)),
        ),
      },
    ];
  });

/** The titles of the groups of a file, as `describe` is given them. */
export const groupsIn = (file) =>
  nodesIn(file).flatMap((node) => {
    const [first] = runBy(node, GROUPED)?.given ?? [];
    return isText(first) ? [{ node, title: first.text }] : [];
  });

/** Every function of a file that has a name, by it: a declaration, or a constant set to one. */
function namedIn(file) {
  const named = new Map();
  for (const node of nodesIn(file)) {
    if (ts.isFunctionDeclaration(node) && node.name)
      named.set(node.name.text, node);
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      ts.isFunctionLike(bare(node.initializer))
    )
      named.set(node.name.text, node.initializer);
  }
  return named;
}

const namesIn = (node) =>
  nodesIn(node)
    .filter(ts.isIdentifier)
    .map(({ text }) => text);

/**
 * Whether a function asserts: by `assert` itself, by a function of the file that does, or by the compiler, of
 * what is marked as not compiling.
 */
export function asserts(body, file) {
  if (body.getText().includes('@ts-expect-error')) return true;
  const named = namedIn(file);
  const seen = new Set();
  const reaches = (node) =>
    namesIn(node).some((name) => {
      if (name === 'assert') return true;
      if (seen.has(name) || !named.has(name)) return false;
      seen.add(name);
      return reaches(named.get(name));
    });
  return reaches(body);
}

/** The numbers a function compares something with, as it asserts: those written in a call of `assert`. */
export const assertedIn = (body) =>
  nodesIn(body)
    .filter((node) => {
      const { on, by } = calledIn(node);
      return by === 'assert' || (on && on.getText() === 'assert');
    })
    .flatMap((call) => nodesIn(call).filter(ts.isNumericLiteral))
    .map(({ text }) => Number(text));

/**
 * A test file runs tests that assert, all of them each time: it imports `node:test` and
 * `node:assert/strict`, has a test, each of which asserts, and leaves none out.
 */
export function requireTests(ctx, file) {
  const tests = testsIn(file);
  if (tests.length === 0)
    ctx.emit({
      code: 'no-test',
      message: 'This file has no test: write one, with test(...).',
    });
  for (const { node, title, body } of tests)
    if (!body || !asserts(body, file))
      report(
        ctx,
        node,
        'asserts-nothing',
        `${title === undefined ? 'This test' : `"${title}"`} asserts nothing: a test compares what it got with what it expects, by assert.`,
      );
  for (const node of nodesIn(file)) {
    const { how } = runBy(node, [...RUN, ...GROUPED, 't']) ?? {};
    if (['only', 'skip', 'todo'].includes(how))
      report(
        ctx,
        node,
        'left-out',
        `.${how}() leaves tests out of a run: every test runs each time.`,
      );
    if (
      ts.isPropertyAssignment(node) &&
      ['only', 'skip', 'todo'].includes(node.name.getText()) &&
      ts.isObjectLiteralExpression(node.parent) &&
      runBy(node.parent.parent, [...RUN, ...GROUPED])
    )
      report(
        ctx,
        node,
        'left-out',
        `${node.name.getText()} leaves tests out of a run: every test runs each time.`,
      );
  }
}

/** Whether a schema's file has code of its own to test: a codec, which reads and writes, or a check. */
export const hasCode = (file) =>
  nodesIn(file).some((node) => {
    const { on, method } = calledIn(node);
    return (
      on !== undefined &&
      ['check', 'codec', 'refine', 'superRefine'].includes(method)
    );
  });

/** The statuses an endpoint declares, as its `answers` writes them; undefined where that is no list of them. */
export function answersOf(declared) {
  const answers = declared?.properties.get('answers');
  const said =
    answers && ts.isPropertyAssignment(answers) && bare(answers.initializer);
  if (!said || !ts.isObjectLiteralExpression(said)) return undefined;
  return said.properties
    .map((each) => each.name)
    .filter((name) => name && ts.isNumericLiteral(name))
    .map((name) => Number(name.text));
}
