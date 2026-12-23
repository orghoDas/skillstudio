export type ActionState = { ok?: string; error?: string; /** The input the error is about. */ field?: string; codes?: string[] };

/** A form value that is safe to show back to the person who sent it. */
export class FieldError extends Error {
  constructor(message: string, readonly field?: string) { super(message); }
}

export function text(form: FormData, name: string, label: string, max: number, required = true) {
  const raw = form.get(name);
  const value = typeof raw === "string" ? raw.replaceAll("\0", "").replaceAll("\r\n", "\n").trim() : "";
  if (required && !value) throw new FieldError(`${label} is required.`, name);
  if (value.length > max) throw new FieldError(`${label} must be ${max.toLocaleString("en-US")} characters or fewer.`, name);
  return value;
}

/** Text whose first line matters, such as Markdown with line numbers in its messages. Only the end is trimmed. */
export function longText(form: FormData, name: string, label: string, max: number) {
  const raw = form.get(name);
  const value = typeof raw === "string" ? raw.replaceAll("\0", "").replaceAll("\r\n", "\n").trimEnd() : "";
  if (value.length > max) throw new FieldError(`${label} must be ${max.toLocaleString("en-US")} characters or fewer.`, name);
  return value;
}

export function choice<T extends string>(form: FormData, name: string, label: string, options: readonly T[]) {
  const value = options.find((option) => option === form.get(name));
  if (!value) throw new FieldError(`Choose a ${label.toLowerCase()}.`, name);
  return value;
}

export function wholeNumber(form: FormData, name: string, label: string, min: number, max: number) {
  const raw = form.get(name);
  const value = typeof raw === "string" && /^\d{1,6}$/.test(raw) ? Number(raw) : NaN;
  if (!(value >= min && value <= max)) throw new FieldError(`${label} must be a whole number from ${min} to ${max}.`, name);
  return value;
}

export const optionalNumber = (form: FormData, name: string, label: string, min: number, max: number) =>
  form.get(name) ? wholeNumber(form, name, label, min, max) : null;

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isId = (value: unknown): value is string => typeof value === "string" && uuid.test(value);

export function id(form: FormData, name: string) {
  const value = form.get(name);
  if (!isId(value)) throw new FieldError("That item no longer exists. Reload the page.");
  return value;
}
