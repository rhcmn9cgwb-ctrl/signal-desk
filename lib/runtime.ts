/** True inside the Cloudflare Workers runtime (the public deployment). */
export function isWorkersRuntime(): boolean {
  return typeof (globalThis as { caches?: { default?: unknown } }).caches?.default !== "undefined";
}
