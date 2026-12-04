import { createTemplate } from 'espalier';

export const description =
  "what makes a value of each of the database's domains";
export const guidance = `
A value is made one of a domain by the domain's function, \`orderNumber\` of \`order_number\`, which refuses what the
column would. It is there once there is a domain.
`;
export const optional = true;

export const template = createTemplate(
  () => `import type { TODO } from './types.ts';

// TODO: a function for each domain.
export const TODO = (text: string): TODO => {
  if (text === '') throw new RangeError(\`\${text} is outside the TODO domain.\`);
  return text as TODO;
};
`,
);
