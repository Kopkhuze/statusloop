import { existsSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = new URL("../", import.meta.url);
const extensions = [".ts", ".tsx", "/index.ts"];

function candidates(url) {
  const path = fileURLToPath(url);
  if (existsSync(path) && statSync(path).isFile()) {
    return [url];
  }
  return extensions
    .map((extension) => pathToFileURL(path + extension).href)
    .filter((href) => existsSync(fileURLToPath(href)));
}

export async function resolve(specifier, context, nextResolve) {
  const local =
    specifier.startsWith("@/") ||
    ((specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL?.startsWith(root.href) &&
      !context.parentURL.includes("/node_modules/"));
  if (local) {
    const url = specifier.startsWith("@/")
      ? new URL(specifier.slice(2), root).href
      : new URL(specifier, context.parentURL).href;
    const [found] = candidates(url);
    if (found) {
      return nextResolve(found, context);
    }
  }
  return nextResolve(specifier, context);
}
