import angular from '@analogjs/vite-plugin-angular';
import { federation } from '@module-federation/vite';
import { defineConfig } from 'vite';

/**
 * Minimal repro: @module-federation/vite + Angular + rolldown (Vite 7)
 *
 * The federation plugin detects rolldown via `ctx.meta.rolldownVersion` and
 * generates async `await loadShare()` wrappers for shared dependencies.
 * This breaks Angular's synchronous rendering pipeline — specifically
 * ɵɵprojection() which expects DEFINITION arrays to be populated
 * synchronously during component initialization.
 */
export default defineConfig({
  root: __dirname,
  build: {
    outDir: 'dist/browser',
    target: ['es2022'],
  },
  plugins: [
    angular({
      tsconfig: './tsconfig.app.json',
      inlineStylesExtension: 'css',
    }),
    federation({
      name: 'host_app',
      remotes: {
        // Dummy remote — we don't need it to actually exist.
        // The bug is in how shared deps are wrapped, not in remote loading.
        remote_app: {
          type: 'module',
          name: 'remote_app',
          entry: 'http://localhost:4201/remoteEntry.js',
        },
      },
      shared: {
        // Only @angular/core is shared. This is the minimal trigger for the
        // ɵɵprojection bug: every import of @angular/core gets wrapped in
        //   const core = await loadShare('@angular/core')
        // which delays the population of Angular's internal DEFINITION arrays
        // (used by ɵɵprojection) past the synchronous point where rendering
        // expects them.
        //
        // We deliberately do NOT share @angular/router or other packages,
        // because wrapping them too prevents the app from bootstrapping at all
        // (it crashes earlier with "Class constructor cannot be invoked
        // without 'new'" inside the router's decorator chain), which masks
        // the rendering-phase crash we're trying to reproduce.
        '@angular/core': { singleton: true },
      },
    }),
  ],
  server: {
    port: 4200,
  },
});
