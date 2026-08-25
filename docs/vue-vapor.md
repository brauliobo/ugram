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
VDOM interop boundary for existing production callers. Apart from the one
named direct-factory debt below, do not import Vue app factories; never import
`vaporInteropPlugin` elsewhere. A region owns one empty host; Solid and Vue
must never render into the same element.

## Compiler policy

Global Vapor forcing applies only to SFC shapes supported by the RC compiler.
The architecture test audits every first-party production `.vue` file and
requires `<script setup>` unless the file is an explicit VDOM exception.

`MessageSummaryButton.vue` is the one current exception because its legacy
owner still mounts it with a direct VDOM app factory. Vite routes that exact
file through the shared SFC compiler with Vapor disabled; this prevents a
silent Vapor-in-VDOM runtime failure without introducing a second Vue plugin
cache. Its owner is named temporary migration debt in the architecture test.
No additional exception or app factory is allowed.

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
3. Remove a VDOM exception only after its owner no longer calls `createApp`.
4. Before expanding the architecture, run the Vapor architecture test,
   representative browser E2E, production build, and bundle integrity check.
