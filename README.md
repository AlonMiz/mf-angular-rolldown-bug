# @module-federation/vite: Angular shared deps crash with rolldown (Vite 7)

Minimal reproduction for a bug in `@module-federation/vite@1.14.5` where Angular
applications break when built with **rolldown-vite** (the rolldown-based Vite fork
used by Angular CLI / `@angular/build`).

## Bug Summary

When `@module-federation/vite` detects rolldown, it generates **async
`await loadShare()`** wrappers for shared dependencies instead of synchronous
re-exports. This breaks Angular because:

1. **Duplicate Angular instances** — The async loading creates a separate
   `@angular/core` instance, causing `NG0908: The provided configuration is
used to create multiple platform instances`.
2. **Blank page** — The app fails to bootstrap entirely.
3. **In complex apps**: `TypeError: Cannot read properties of null (reading '15')`
   in `ɵɵprojection` — because component DEFINITION arrays are populated by one
   Angular instance but read by another.

### Vite 8 will not fix this — `getIsRolldown()` confirms it

The plugin's detector lives at
[`@module-federation/vite/lib/index.mjs`](node_modules/@module-federation/vite/lib/index.mjs):

```js
function getIsRolldown(ctx) {
	const viteVersion = ctx?.meta?.viteVersion;
	const viteMajor = Number(String(viteVersion ?? '').split('.')[0]);
	return (Number.isFinite(viteMajor) && viteMajor >= 8) || !!ctx?.meta?.rolldownVersion;
}
```

`viteMajor >= 8` triggers the rolldown code path **regardless of whether the
underlying bundler is rolldown**. Since Vite 8 will use rolldown by default,
**every Angular app on `@module-federation/vite` will hit this bug** once Vite 8
ships. The patch in this monorepo is required for both rolldown-vite today and
Vite 8 tomorrow.

## Crash signatures observed

The same async-wrapper bug surfaces with different visible errors depending on
which shared package the wrapper trips over first. All are caused by the same
top-level `await loadShare(...)` indirection:

| Shared deps                                                             | App shape                                  | Crash signature                                                              |
| ----------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------- |
| `@angular/core` only                                                    | Standalone bootstrap + router + lazy route | `NG0908` — multiple platform instances                                       |
| `@angular/core`, `@angular/router`, `@angular/common`, platform-browser | Same as above                              | `TypeError: Class constructor t cannot be invoked without 'new'` (router DI) |
| Same as XSIAM (large app, many remotes consuming shared core)           | Real federated host + remotes              | `TypeError: Cannot read properties of null (reading '15')` in `ɵɵprojection` |

The minimal repro can produce **NG0908** and the **router constructor** error
deterministically (see commit history). The `null[15]` projection crash requires
a real second Angular instance loaded through a remote that re-enters the
shared `@angular/core` after bootstrap — too much surface area for a true
minimal repro, but the same `getIsRolldown()` → async-wrapper code path is the
upstream cause.

## Steps to Reproduce

```bash
# 1. Install dependencies
npm install

# 2. Build the app
npx vite build

# 3. Verify async loadShare wrappers exist in the output
grep -l "await.*loadShare" dist/browser/assets/*__loadShare__*

# 4. Serve the production build
npx vite preview --port 4200

# 5. Open http://localhost:4200 in a browser
# → Blank page, console shows NG0908 error
```

## Expected Behavior

The app renders with content projection working:

```
MF Angular Rolldown Repro
┌─────────────────────────────────────────┐
│ Wrapper Component (uses ng-content)     │
│ This content is projected via ng-content│
│ If you see this, content projection ... │
└─────────────────────────────────────────┘
```

## Actual Behavior

- **Blank page** — `<app-root>` remains empty
- **Console error**: `NG0908` (duplicate platform instances)
- In larger apps with routing: `TypeError: Cannot read properties of null (reading '15')` in `ɵɵprojection`

## Root Cause

The `@module-federation/vite` plugin's `writeLoadShareModule()` function generates
different code depending on whether rolldown is detected:

### Rollup (works) — synchronous re-exports:

```js
export * from '@angular/core';
```

### Rolldown (broken) — async loadShare wrappers:

```js
var n = await initPromise
  .then(runtime => runtime.loadShare("@angular/core", { ... }))
  .then(factory => typeof factory === "function" ? factory() : factory);

// All Angular exports destructured from the async result
var { ɵɵprojection, ɵɵprojectionDef, Component, ... } = n;
export { ... };
```

The top-level `await` in the `__loadShare__` modules causes:

1. A **separate copy** of `@angular/core` to be loaded via the MF runtime
2. Angular's internal state (component definitions, DI tree) to be split across
   two instances
3. `ɵɵprojection()` to read `null` from definition arrays populated by the wrong instance

## Key Files

| File                           | Purpose                                                                                |
| ------------------------------ | -------------------------------------------------------------------------------------- |
| `vite.config.ts`               | Federation plugin config — only `@angular/core` is shared (minimal trigger)            |
| `src/app/app.config.ts`        | `provideRouter` + lazy routes (forces post-bootstrap chunk loading through federation) |
| `src/app/app.component.ts`     | Router shell with `<router-outlet />`                                                  |
| `src/app/home.component.ts`    | Default lazy route                                                                     |
| `src/app/lazy.component.ts`    | Lazy route that uses `WrapperComponent` (content projection)                           |
| `src/app/wrapper.component.ts` | Component with `<ng-content>` (triggers `ɵɵprojection`)                                |

## Environment

| Package                         | Version       |
| ------------------------------- | ------------- |
| `vite` (rolldown-vite)          | 7.3.1         |
| `rolldown`                      | 1.0.0-beta.53 |
| `@module-federation/vite`       | 1.14.5        |
| `@angular/core`                 | ^20.0.0       |
| `@analogjs/vite-plugin-angular` | ^2.3.0        |

## Workaround

Patch `@module-federation/vite` to generate synchronous re-exports for rolldown
builds instead of async `loadShare()` wrappers. The patch modifies two areas:

1. **`writeLoadShareModule()`** — When `isRolldown && command === "build"`,
   generate `export * from "<prebuild-source>"` instead of the async wrapper.

2. **`resolveId` hook** — When `isRolldown && command === "build"`, skip the
   `loadShare` redirect and resolve packages normally.

See [`module-federation-vite-rolldown-fix.patch`](module-federation-vite-rolldown-fix.patch)
in the root of this repo for the exact diff that fixes the bug. It is a
[`patch-package`](https://www.npmjs.com/package/patch-package)–compatible patch
against `@module-federation/vite@1.14.5`.
