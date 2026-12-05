import { sourceOf } from '../../../analysis/source.mjs';
import { requireTests } from '../../../analysis/tests.mjs';

export const targets = ['**/*.test.ts'];
export const description = 'a test file runs tests that assert';
export const guidance = `
It has a test, and each of its tests asserts, by \`assert\` of \`node:assert/strict\` or by a function of the
file that does; what a test says does not compile, the compiler asserts, at its \`@ts-expect-error\`. Nothing is left out of a run: no \`.only\`, \`.skip\` or \`.todo\`, and none as an option.
`;

export async function lint(ctx) {
  requireTests(ctx, await sourceOf(ctx));
}
