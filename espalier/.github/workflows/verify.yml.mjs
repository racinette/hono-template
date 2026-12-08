export const description = '`npm run verify`, on every push and pull request';
export const optional = true;
export const guidance = `
\`npm run lint\` compares the working tree with its last commit, which says nothing of one already made, so
a pull request is compared with its target's by a job of its own, \`locks\`: what is locked or frozen there may
not change. It knows no unlock, so it fails on a change a person allowed, and whoever merges decides.

Each job runs on the Node of \`.nvmrc\`, with the packages of \`package-lock.json\` as they are, \`npm ci\`.
`;

export async function lint({ read, emit }) {
  const text = await read();
  // What follows `jobs:`, a part for each job, which begins with its name.
  const [, under = ''] = text.split(/^jobs:$/m);
  const jobs = under.split(/^ {2}(?=\w+:$)/m).slice(1);
  if (!jobs.some((job) => /^\s+- run: npm run verify$/m.test(job)))
    emit({
      code: 'workflow-verifies',
      message: 'A job runs all of it: `- run: npm run verify`.',
    });
  for (const job of jobs) {
    const [name] = job.split(':');
    if (
      !/^\s+node-version-file: \.nvmrc$/m.test(job) ||
      /node-version:/.test(job)
    )
      emit({
        code: 'workflow-node',
        message: `The job ${name} runs on the Node of .nvmrc, \`node-version-file: .nvmrc\`, and names no version of its own.`,
      });
    if (!/^\s+- run: npm ci( |$)/m.test(job))
      emit({
        code: 'workflow-packages',
        message: `The job ${name} installs the packages as package-lock.json has them: \`- run: npm ci --ignore-scripts\`.`,
      });
  }
}
