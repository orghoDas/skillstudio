/** Neon's links include channel_binding, which the database driver would send on as an unknown setting. */
export function databaseUrl(value: string) {
  return value.replace(/([?&])channel_binding=[^&]*&?/, "$1").replace(/[?&]$/, "");
}
