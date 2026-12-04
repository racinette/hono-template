export const description = 'the library that serves endpoints';
export const guidance = `
An endpoint says what it can answer and how that is read; the library does the rest, and has no opinion:
no status is required, none has a meaning, there is no error shape, and a Cache-Control is a header like
another. It reads a body only where one is declared, as JSON, and refuses to serve a schema of one, or of a
query, that drops what it does not know, and a schema or a field of one without a description. What the server answers by itself the project declares as an endpoint declares its answers.

Nothing of the project is in it, so another API can have it as it is.
`;
