import assert from 'node:assert/strict';
import { runAggregate, runGroup, runRule } from 'espalier';

/** What a rule says of a file: its messages. `others` are files beside it that the rule reads. */
export async function saidOf(rule, path, text, { captures, ...others } = {}) {
  const tree = { ...others, [path]: text };
  const issues = await runRule(rule, { path, captures, tree });
  return issues.map(({ message }) => message);
}

/** What a rule of several files says of these: each path it names, and the message. */
export async function saidOfAll(rule, tree, paths = Object.keys(tree)) {
  const matches = paths.map((path) => ({ path, captures: {} }));
  const issues = await runAggregate(rule, { matches, patterns: [], tree });
  return issues.map(({ path, message }) => `${path}: ${message}`);
}

/** What a grouping says of files, given with their captures. */
export async function saidOfGroup(rule, group, matches) {
  const issues = await runGroup(rule, {
    group,
    at: 'migrations/',
    matches,
  });
  return issues.map(({ path, message }) => `${path}: ${message}`);
}

/** The rule says one thing, which reads as given. */
export function says(said, expected) {
  assert.equal(said.length, 1, JSON.stringify(said, null, 2));
  assert.match(said[0], expected);
}
