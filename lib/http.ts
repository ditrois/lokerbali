import { appUrl, DomainError } from "./security";
export async function readLimitedBody(request: Request, maximum = 64 * 1024) {
  const reader = request.body?.getReader();
  if (!reader) return "";
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maximum) {
        await reader.cancel();
        throw new DomainError("Permintaan terlalu besar.", "TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks).toString("utf8");
}
export function sameOrigin(request: Request) {
  try {
    return request.headers.get("origin") === new URL(appUrl()).origin;
  } catch {
    return false;
  }
}
export function requestIdentity(request: Request) {
  return (
    request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "local"
  );
}
export function optedIn(request: Request) {
  return (
    request.headers
      .get("cookie")
      ?.split(";")
      .some((v) => v.trim() === "lb_analytics=yes") ?? false
  );
}
