export const description = 'the image of the API and its migrations';
export const guidance = `
\`npm run image\` builds it, in two stages: the first builds \`src/\` into \`dist/\`, \`npm run build\`, and the
second is Node of one exact version with the packages the API runs with and no other, \`configs/\`,
\`migrations/\` and \`dist/\`. It runs as the user \`node\`, never as root, and by default it is the API; the
migrations are the same image with \`dist/bin/migrate.js\`, run before it. Each is given its own \`DATABASE_URL\`, so a deployment may run the
migrations as a user that may change the schema and the API as one that may not.

It has no setting and no address: a deployment says \`ENVIRONMENT\`, the file of \`configs/\` it runs by, and
what \`src/envs/\` says of each program. With \`OTEL_EXPORTER_OTLP_ENDPOINT\` it traces what it does, to the
collector that names. The port it exposes is that of \`configs/production.json\`.
\`test/integration/image.test.ts\` builds it and asks what it serves.

Its Node, in both stages, is the one \`.nvmrc\` says, which the workflow verifies on and a developer runs,
and one \`engines\` of \`package.json\` allows: they change together.
`;

export async function lint({ read, emit }) {
  const lines = (await read()).split('\n');
  const said = (instruction) =>
    lines
      .filter((line) => line.startsWith(`${instruction} `))
      .map((line) => line.slice(instruction.length + 1).trim());
  const bases = said('FROM').map((base) => base.replace(/ AS \w+$/, ''));
  const from = bases.at(-1);
  if (bases.some((base) => !/^node:\d+\.\d+\.\d+(-[\w.]+)?$/.test(base)))
    emit({
      code: 'image-base',
      message: `Each stage is made FROM Node of an exact version, node:24.23.0-alpine, so what is tested is what runs; ${bases.join(', ') || 'nothing'} is not.`,
    });
  else if (new Set(bases).size > 1)
    emit({
      code: 'image-base',
      message: `What builds it is what runs it: every stage is FROM the same image, and these are ${bases.join(', ')}.`,
    });
  if (
    !said('RUN').includes('npm run build') ||
    !said('COPY').some((copy) => /^--from=\w+ \S*dist \.\/dist$/.test(copy))
  )
    emit({
      code: 'image-built',
      message:
        'It runs what is built: a first stage has `RUN npm run build`, and the last takes its dist/, `COPY --from=build /api/dist ./dist`.',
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
      '["node", "--enable-source-maps", "--import", "./dist/bin/shared/tracing.js"]' ||
    said('CMD').at(-1) !== '["dist/bin/serve.js"]'
  )
    emit({
      code: 'image-program',
      message:
        'It runs a program with what traces it, `ENTRYPOINT ["node", "--enable-source-maps", "--import", "./dist/bin/shared/tracing.js"]`, and by default the API, `CMD ["dist/bin/serve.js"]`. The migrations are run by naming their program.',
    });
  const [, node] = /^node:(\d+\.\d+\.\d+)/.exec(from ?? '') ?? [];
  if (node !== undefined) {
    const chosen = (await read('.nvmrc')).trim();
    if (chosen !== node)
      emit({
        code: 'image-node',
        message: `It is Node ${node}, and .nvmrc says ${chosen}: what is verified is what runs, so both are one version.`,
      });
    const { engines } = JSON.parse(await read('package.json'));
    const least = /^>=(\d+)\.(\d+)\.(\d+)$/.exec(engines?.node ?? '');
    const order = (version) =>
      version.reduce((sum, part) => sum * 1000 + Number(part), 0);
    if (!least || order(node.split('.')) < order(least.slice(1)))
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
