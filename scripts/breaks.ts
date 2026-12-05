/**
 * What a change of the API's description breaks for whoever calls it: what was there and is not any more, what
 * an answer no longer promises, and what a request must now have. What is only added breaks nothing, and is
 * not listed.
 */

type Part = Readonly<Record<string, unknown>>;

/** What is read of a description, which is JSON: an object as one, and anything else as one with nothing. */
const partOf = (json: unknown): Part =>
  typeof json === 'object' && json !== null && !Array.isArray(json)
    ? (json as Part)
    : {};
const listOf = (json: unknown): readonly unknown[] =>
  Array.isArray(json) ? (json as readonly unknown[]) : [];
const same = (one: unknown, other: unknown): boolean =>
  JSON.stringify(one) === JSON.stringify(other);

/** What of a schema is another than it was, in a way that breaks: `asked` for what a caller sends, or else what it is sent. */
function schemaBreaks(
  where: string,
  before: Part,
  after: Part,
  asked: boolean,
): readonly string[] {
  if (!same(before.type, after.type))
    return [
      `${where}: was ${JSON.stringify(before.type)}, and is ${JSON.stringify(after.type)}`,
    ];
  for (const several of ['anyOf', 'oneOf', 'allOf'])
    if (!same(before[several], after[several]))
      return [`${where}: is one of other schemas than it was`];
  const required = (schema: Part) => listOf(schema.required);
  const [had, has] = [partOf(before.properties), partOf(after.properties)];
  const gone = listOf(before.enum).filter(
    (value) => !listOf(after.enum).some((each) => same(each, value)),
  );
  return [
    ...(asked && before.enum !== undefined
      ? gone.map(
          (value) => `${where}: ${JSON.stringify(value)} is not taken any more`,
        )
      : []),
    ...Object.keys(had).flatMap((name) => {
      const at = `${where}.${name}`;
      if (!(name in has)) return [`${at}: is not there any more`];
      if (
        !asked &&
        required(before).includes(name) &&
        !required(after).includes(name)
      )
        return [`${at}: may now be left out of the answer`];
      return schemaBreaks(at, partOf(had[name]), partOf(has[name]), asked);
    }),
    ...(asked
      ? required(after)
          .filter((name) => !required(before).includes(name))
          .map((name) => `${where}.${String(name)}: must now be given`)
      : []),
    ...(before.items === undefined
      ? []
      : schemaBreaks(
          `${where}[]`,
          partOf(before.items),
          partOf(after.items),
          asked,
        )),
  ];
}

const bodyOf = (holder: unknown): Part | undefined => {
  const media = partOf(partOf(partOf(holder).content)['application/json']);
  return media.schema === undefined ? undefined : partOf(media.schema);
};

function endpointBreaks(
  where: string,
  before: Part,
  after: Part,
): readonly string[] {
  const named = (endpoint: Part) =>
    new Map(
      listOf(endpoint.parameters).map((each) => {
        const { in: place, name } = partOf(each);
        return [`${String(place)} ${String(name)}`, partOf(each)];
      }),
    );
  const [had, has] = [named(before), named(after)];
  const [took, takes] = [bodyOf(before.requestBody), bodyOf(after.requestBody)];
  const [gave, gives] = [partOf(before.responses), partOf(after.responses)];
  return [
    ...[...had].flatMap(([name, parameter]) => {
      const now = has.get(name);
      return now === undefined
        ? [`${where}, ${name}: is not taken any more`]
        : schemaBreaks(
            `${where}, ${name}`,
            partOf(parameter.schema),
            partOf(now.schema),
            true,
          );
    }),
    ...[...has]
      .filter(
        ([name, { required }]) =>
          required === true && had.get(name)?.required !== true,
      )
      .map(([name]) => `${where}, ${name}: must now be given`),
    ...(takes === undefined
      ? took === undefined
        ? []
        : [`${where}, body: is not taken any more`]
      : took === undefined
        ? partOf(after.requestBody).required === true
          ? [`${where}, body: must now be given`]
          : []
        : schemaBreaks(`${where}, body`, took, takes, true)),
    ...Object.keys(gave).flatMap((status) => {
      if (!(status in gives))
        return [`${where}, ${status}: is not answered any more`];
      const [was, is] = [bodyOf(gave[status]), bodyOf(gives[status])];
      if (was === undefined) return [];
      return is === undefined
        ? [`${where}, ${status}: has no body any more`]
        : schemaBreaks(`${where}, ${status}`, was, is, false);
    }),
  ];
}

/** Each thing the description `after` breaks of what `before` says, as a line; none where it only adds. */
export function breaksOf(before: unknown, after: unknown): readonly string[] {
  const [had, has] = [
    partOf(partOf(before).paths),
    partOf(partOf(after).paths),
  ];
  return Object.keys(had).flatMap((path) =>
    Object.keys(partOf(had[path])).flatMap((method) => {
      const where = `${method.toUpperCase()} ${path}`;
      const now = partOf(has[path])[method];
      return now === undefined
        ? [`${where}: is not there any more`]
        : endpointBreaks(where, partOf(partOf(had[path])[method]), partOf(now));
    }),
  );
}
