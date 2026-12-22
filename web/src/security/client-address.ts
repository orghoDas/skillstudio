import "server-only";

/** Vercel sets its own header, which visitors can't forge. */
export const clientAddressHeader = () => process.env.VERCEL ? "x-vercel-forwarded-for" : "x-forwarded-for";

export const clientAddress = (headers: Headers) => headers.get(clientAddressHeader())?.split(",")[0].trim() || "unknown";
