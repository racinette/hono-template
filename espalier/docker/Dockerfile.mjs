export const description = 'the image of the API and its migrations';
export const guidance = `
\`npm run image\` builds it: Node of one exact version, the packages the API runs with and no other, and
\`configs/\`, \`migrations/\` and \`src/\` as they are, since Node runs the TypeScript itself. It runs as the user
\`node\`, never as root, and by default it is the API; the migrations are the same image with
\`src/bin/migrate.ts\`, run before it. Each is given its own \`DATABASE_URL\`, so a deployment may run the
migrations as a user that may change the schema and the API as one that may not.

It has no setting and no address: a deployment says \`ENVIRONMENT\`, the file of \`configs/\` it runs by, and
what \`src/envs/\` says of each program. With \`OTEL_EXPORTER_OTLP_ENDPOINT\` it traces what it does, to the
collector that names. The port it exposes is that of \`configs/production.json\`.
\`test/integration/image.test.ts\` builds it and asks what it serves.

Its Node is the one the workflow verifies on, \`node-version\` of \`.github/workflows/verify.yml\`, and one
\`engines\` of \`package.json\` allows: the three change together.
`;

export async function lint({ read, emit }) {
  const lines = (await read()).split('\n');
  const said = (instruction) =>
    lines
      .filter((line) => line.startsWith(`${instruction} `))
      .map((line) => line.slice(instruction.length + 1).trim());
  const [from] = said('FROM');
  if (!/^node:\d+\.\d+\.\d+(-[\w.]+)?$/.test(from ?? ''))
    emit({
      code: 'image-base',
      message: `It is made FROM Node of an exact version, node:24.23.0-alpine, so what is tested is what runs; ${from ?? 'nothing'} is none.`,
    });
  const user = said('USER').at(-1);
  if (user === undefined || /^(root|0)(:|$)/.test(user))
    emit({
      code: 'image-user',
      message: 'It runs as the user node, `USER node`, and never as root.',
    });
  if (!said('RUN').some((run) => /npm ci\b.*--omit=dev\b/.test(run)))
    emit({
      code: 'image-packages',
      message:
        'It has the packages of package-lock.json that the API runs with, and no other: `npm ci --omit=dev --ignore-scripts`.',
    });
  if (
    said('ENTRYPOINT').at(-1) !==
      '["node", "--import", "./src/bin/shared/tracing.ts"]' ||
    said('CMD').at(-1) !== '["src/bin/serve.ts"]'
  )
    emit({
      code: 'image-program',
      message:
        'It runs a program with what traces it, `ENTRYPOINT ["node", "--import", "./src/bin/shared/tracing.ts"]`, and by default the API, `CMD ["src/bin/serve.ts"]`. The migrations are run by naming their program.',
    });
  const [, node, major] = /^node:((\d+)\.\d+\.\d+)/.exec(from ?? '') ?? [];
  if (node !== undefined) {
    const workflow = await read('.github/workflows/verify.yml');
    for (const [, verified] of workflow.matchAll(/node-version: (\S+)/g))
      if (verified !== node)
        emit({
          code: 'image-node',
          message: `It is Node ${node}, and .github/workflows/verify.yml verifies on ${verified}: what is verified is what runs, so both are one version.`,
        });
    const { engines } = JSON.parse(await read('package.json'));
    const [, least] = /^>=(\d+)$/.exec(engines?.node ?? '') ?? [];
    if (least === undefined || Number(major) < Number(least))
      emit({
        code: 'image-node',
        message: `It is Node ${node}, which engines of package.json does not allow: ${engines?.node ?? 'it names none'}.`,
      });
  }
  const { http } = JSON.parse(await read('configs/production.json'));
  if (said('EXPOSE').join() !== String(http.port))
    emit({
      code: 'image-port',
      message: `It exposes the port the API listens on there, http.port of configs/production.json: \`EXPOSE ${http.port}\`.`,
    });
}
