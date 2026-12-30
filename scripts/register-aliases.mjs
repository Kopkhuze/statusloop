// Lets Node run the app's TypeScript modules directly (it strips the types
// itself): resolves the "@/" path alias and extensionless imports.
// Use with: node --import ./scripts/register-aliases.mjs some-script.ts
import { register } from "node:module";

register("./alias-hooks.mjs", import.meta.url);
