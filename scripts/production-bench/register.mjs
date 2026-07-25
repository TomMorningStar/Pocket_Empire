import { register } from 'node:module';

// Reuses the i18n-check loader: it resolves extensionless relative imports
// (the style the `src` modules are written in) to their `.ts` file so Node's
// built-in type stripping can load them directly, with no build step.
register('../i18n-check/loader.mjs', import.meta.url);
