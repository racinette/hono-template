import { createTemplate } from 'espalier';

export const description =
  "a type for each of the database's domains, and what makes one";
export const guidance = `
A domain is a type of its own, so one cannot be written where another belongs. It is exported under the
domain's name in Pascal case, \`OrderNumber\` of \`order_number\`, which is how the generated tables name it. A
value is made one by its function, which refuses what the column would.

It is there once there is a domain.
`;
export const optional = true;

export const template = createTemplate(
  () => `declare const brand: unique symbol;
type Brand<T, Name extends string> = T & { readonly [brand]: Name };

// TODO: a type for each domain, such as Brand<string, 'order_number'>, and the function that makes one.
export type TODO = Brand<string, 'TODO'>;
export const TODO = (text: string): TODO => {
  if (text === '') throw new RangeError(\`\${text} is outside the TODO domain.\`);
  return text as TODO;
};
`,
);
