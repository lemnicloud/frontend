export function serviceOperationLink(host: string, path?: string) {
  if (!host || !path || !path.startsWith("/") || path.length > 2048)
    return undefined;
  try {
    const decoded = decodeURIComponent(path);
    if (decoded.startsWith("//") || /[\\\s\x00-\x1f\x7f]/.test(decoded))
      return undefined;
    const origin = new URL(`https://${host}`);
    if (
      origin.host !== host ||
      origin.pathname !== "/" ||
      origin.search ||
      origin.hash ||
      origin.username ||
      origin.password
    )
      return undefined;
    const url = new URL(path, origin);
    return url.origin === origin.origin ? url.href : undefined;
  } catch {
    return undefined;
  }
}
