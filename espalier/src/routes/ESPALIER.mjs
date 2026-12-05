export const description = 'the endpoints: the folders are the URLs';
export const guidance = `
\`routes/api/orders/[order]/items/GET/\` is \`GET /api/orders/{order}/items\`: the last folder is the method, GET,
POST, PUT, PATCH or DELETE, and a folder in brackets is a parameter. A path's folder holds methods and further
paths, and no file. No path is written down anywhere. The first folder under \`api/\` is the endpoint's group in
the API's description.

What is read decides what is an endpoint. A fixed list of values that changes what is read is an endpoint
each: \`orders/open/GET/\` and \`orders/sent/GET/\`, never \`orders/[state]/GET/\` with a switch inside. A
parameter that narrows or pages the same read stays a parameter.

To add one:

1. Declare it in \`espalier/src/routes/<its folders>/ESPALIER.mjs\`, a folder in brackets in quotes
   (\`'[order]'\`):

   \`\`\`js
   export const instanceOf = '[segment]+';
   export const description = 'what it is for, in a line';
   \`\`\`

2. \`npx espalier create src/routes/<its folders>/ --with queries.ts\`, with the folders' own names, makes its
   files for you to fill in; one that asks no database is made without \`--with\`.
3. \`npx espalier create test/unit/routes/<its folders>/route.test.ts\` makes its test, with a test to write for
   each status it answers.
4. \`npm run routes && npm run openapi && npm run guidance\`.
`;
