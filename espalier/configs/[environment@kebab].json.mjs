import { tsImport } from 'tsx/esm/api';

// The schema is TypeScript, which tsx reads here as it does everywhere else that runs `src/` itself.
const { configSchema } = await tsImport('../../src/config.ts', import.meta.url);

export const abstract = true;
export const description = 'the settings of an environment';

export async function lint({ read, emit }) {
  let settings;
  try {
    settings = JSON.parse(await read());
  } catch {
    return emit({ code: 'config', message: 'It is not JSON.' });
  }
  const { error } = configSchema.safeParse(settings);
  for (const { path, message } of error?.issues ?? [])
    emit({
      code: 'config',
      message: `${path.join('.') || 'The file'}: ${message} src/config.ts says what a setting is.`,
    });
}
