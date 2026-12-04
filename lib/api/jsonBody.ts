/**
 * A POST body read as a JSON object, or `{}` when it is anything else.
 *
 * `request.json().catch(() => ({}))` covers a body that does not parse, but not one that
 * parses to `null`, a number or an array: `null.email` then throws inside the route's own
 * try block and the caller gets a 500 for what is a bad request. Routes that read named
 * fields off the body take it from here, so a missing field and a malformed body land on the
 * same 400.
 */
const isJsonObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const readJsonObject = async (request: Request): Promise<Record<string, unknown>> => {
  const parsed: unknown = await request.json().catch(() => null);
  return isJsonObject(parsed) ? parsed : {};
};
