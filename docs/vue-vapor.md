# Vue Vapor architecture

The application is Vapor-first. `vue` and `@vue/compiler-sfc` are pinned to
the matching `3.6.0-rc.5` release candidate, and Vite enables
`features.vapor` by default for supported Vue SFCs.

## Root ownership

Every mount created through `src/vue/bootstrap.js` starts with
`VaporRootShell.vue`. The shell is an explicit `<script setup vapor>` SFC with
a Pug template; it owns the host, child component, and unmount lifecycle.
Mount handles expose the child component instance so existing imperative
callers retain their public contract.

There are two region modes:

- `pure-vapor` mounts a Vapor-only subtree and does not install interop.
- `vapor-with-vdom` installs `vaporInteropPlugin` on the Vapor root so a
  migrating subtree may contain VDOM components.

`mountVueRegion` defaults to `pure-vapor`. `mountVue` is the single centralized
VDOM interop boundary for existing production callers. Do not import Vue app
factories; never import `vaporInteropPlugin` elsewhere. A region owns one empty
host; Solid and Vue must never render into the same element.

## Compiler policy

Global Vapor forcing applies only to SFC shapes supported by the RC compiler.
The architecture test audits every first-party production `.vue` file and
requires `<script setup>`. Per-component compiler exceptions and direct app
factories are forbidden.

`VaporPugFixture.vue` is compiler-only test coverage. It is not imported by
production code and must not become an application shell.

## RC constraints

Vapor regions do not use VNode/render-function APIs, JSX, runtime template
compilation, custom renderers, SSR, or hydration. Keep incompatible children
behind `mountVue` until their region is migrated and focused tests prove its
events, slots, directives, refs, mount, and unmount behavior.

- Prefer declared props and emits across component boundaries.
- Keep slot creation and consumption in one rendering mode.
- Add focused lifecycle coverage before using a custom directive.
- Treat DOM and component refs as invalid immediately after unmount.
- Do not infer rendering mode from component names or runtime heuristics.

## Migration contract

1. New roots use `mountVueRegion` and remain pure Vapor.
2. Existing mixed roots continue through `mountVue`, the centralized interop
   boundary.
3. Before expanding the architecture, run the Vapor architecture test,
   representative browser E2E, production build, and bundle integrity check.

The production media editor is a reference pure-Vapor region: callers enter
through `src/components/mediaEditor/index.js`, a neutral session owns editing
and export lifecycles, and `src/vue/mediaEditor/MediaEditorRoot.vue` owns the
complete Pug-rendered surface. Media-editor state and services must not acquire
a Solid owner or bypass `mountVueRegion`.
