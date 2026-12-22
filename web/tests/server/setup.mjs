import { registerHooks } from "node:module";

// "server-only" stops server code reaching the browser. These tests run on the server, so it has nothing to guard.
registerHooks({
  resolve: (name, context, next) => name === "server-only" ? { url: "node:path", shortCircuit: true, format: "builtin" } : next(name, context),
});
