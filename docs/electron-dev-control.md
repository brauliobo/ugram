# Electron development control

`pnpm electron:control` starts an unpackaged development Electron instance
with a loopback-only, bearer-authenticated WebSocket control channel. The
channel is disabled for packaged builds and for `ELECTRON_LOAD_DIST=1`.

The metadata file and random bearer token are written to
`tmp/electron-dev-control.json` with mode `0600`. Send commands with:

```sh
pnpm electron:control:send window.getState
pnpm electron:control:send renderer.evaluate "document.title"
pnpm electron:control:send renderer.input mousePressed '{"x":120,"y":240,"button":"left"}'
pnpm electron:control:send renderer.input mouseReleased '{"x":120,"y":240,"button":"left"}'
pnpm electron:control:send renderer.input char '{"text":"hello"}'
```

`renderer.input` accepts only the documented mouse events (`mouseMoved`,
`mousePressed`, `mouseReleased`, `mouseWheel`) and keyboard events (`char`,
`keyDown`, `keyUp`, `rawKeyDown`). It validates coordinates, deltas, modifiers,
buttons, key fields, and text lengths before issuing the corresponding CDP
`Input.dispatchMouseEvent` or `Input.dispatchKeyEvent` command. It does not
forward arbitrary CDP methods or parameters.

Run `pnpm electron:control:send --help` for the complete command syntax.
