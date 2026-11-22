---
name: Node UI test imports
description: Runtime import constraints when testing React helpers with the built-in Node test runner.
---

Keep UI helpers tested under Node independent of runtime modules that initialize app-wide Vite environment values. A type-only import from the app data module is safe, but importing shared UI modules that load the data module can fail because Node does not provide `import.meta.env`.

**Why:** Node's built-in test runner executes the TSX modules outside Vite, so app initialization code that expects Vite globals is not available.

**How to apply:** Keep pure components and behavior helpers in modules with type-only model imports; test them directly with `tsx --test` without pulling in the full app shell.
