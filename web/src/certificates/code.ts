// Leaves out I, L, O and U, which are easy to misread.
export const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** Accepts a code as people type it. Returns null if it can't be one. */
export function parseCode(input: string) {
  const code = input.toUpperCase().replace(/[\s-]/g, "").replaceAll("O", "0").replace(/[IL]/g, "1");
  return new RegExp(`^[${alphabet}]{16}$`).test(code) ? code : null;
}

export const formatCode = (code: string) => code.match(/.{4}/g)!.join("-");

export const formatDate = (date: Date) => new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(date);
