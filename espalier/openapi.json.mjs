export const description = 'the API as it describes itself, generated';
export const guidance = `
Written by \`npm run openapi\` from the endpoints, after one is added, moved or taken out, or what it takes
or answers has changed. It is what the API serves at \`/api/openapi.json\`, and it is committed so that a change
to what a caller sees is read in the change that makes it: a field taken out of an answer, or a status no
longer given, breaks whoever relied on it.

\`npm run openapi:breaks -- origin/main\` lists what it breaks of what it was at a commit: what is not there any
more, what an answer no longer promises, and what a request must now have. No check runs it, as every change
would be listed while nobody calls the API; a project with callers runs it where it decides what is merged.
`;
