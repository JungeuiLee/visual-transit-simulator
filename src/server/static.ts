import path from "node:path";

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

/**
 * Maps a URL path under `prefix` to a file inside `root`.
 * Returns null when the path is outside the prefix or escapes the root.
 */
export function resolveStaticPath(root: string, prefix: string, urlPath: string): string | null {
  if (!urlPath.startsWith(prefix)) {
    return null;
  }
  let relative: string;
  try {
    relative = decodeURIComponent(urlPath.slice(prefix.length));
  } catch {
    return null;
  }
  const resolvedRoot = path.resolve(root);
  const file = path.resolve(resolvedRoot, "." + path.posix.sep + relative);
  if (file !== resolvedRoot && !file.startsWith(resolvedRoot + path.sep)) {
    return null;
  }
  return file;
}

/**
 * The path of a request target (query string removed), or null when it is not a valid URL
 * path (e.g. "//"), so a bad request gets a 404 instead of an uncaught exception.
 */
export function requestPathname(target: string | undefined): string | null {
  try {
    return new URL(target ?? "/", "http://localhost").pathname;
  } catch {
    return null;
  }
}

export function contentTypeFor(file: string): string {
  return CONTENT_TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream";
}
