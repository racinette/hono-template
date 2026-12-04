export const description =
  "the connection's types, and a type for each domain of the database";
export const guidance = `
A query that reads is given a \`Reader\` and one that writes a \`Writer\`, the pool or a transaction alike. A handler
has a \`Pool\` of one, which opens a transaction too.

A domain is a type of its own, so one cannot be written where another belongs: \`Brand\` of the value \`pg\`
returns. It is exported under the domain's name in Pascal case, \`OrderNumber\` of \`order_number\`, which is how the
generated tables name it:

\`\`\`ts
declare const brand: unique symbol;
type Brand<T, Name extends string> = T & { readonly [brand]: Name };

export type OrderNumber = Brand<string, 'order_number'>;
\`\`\`
`;
