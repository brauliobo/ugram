# Mock Telegram server and integration tests

The real app (managers, backend, stores, UI) runs against a server that speaks the TL
schema. Only the transport below `ApiManager` is replaced.

| Where | What |
|---|---|
| `server.js` | requests, answers, pushes and test controls |
| `namespaces/` | one file per API namespace: the method handlers |
| `world/` | the account state: users, chats, messages, files, updates |
| `errors.js` | the documented errors each method may answer |
| `../fakes/` | one fake per browser API, shared by all tests |
| `../integration/` | Vitest scenarios (jsdom) |
| `e2e/integration/` | Playwright scenarios (real browser) |

## Run

Agents run named files only, then `pnpm lint`. The coordinator runs `pnpm test` once
at integration for contracts and both scenario suites. Live tests use `pnpm run test:api` separately.

```sh
pnpm run test:files src/tests/integration/openChat.test.js src/tests/backendContract.test.js
pnpm run test:browser e2e/integration/host/workers.spec.js
```

Lint checks test locations, app mocks, source reads, timer waits, repeated boots and
Telegram handlers. Remove old violations with their tests and lower the baseline
using `pnpm run lint:tests --update-baseline`.

## Add a method

An unanswered method fails the test and prints its name and parameters. Add a handler to
`namespaces/<namespace>.js` (register a new file in `namespaces/index.js`):

```js
'messages.example'({peer, limit}, {server, world, me, session, request, error}) {
  const target = world.peerFromInput(me, peer, error);   // checks the access hash
  if(limit < 0) throw error('LIMIT_INVALID');            // must be listed in errors.js
  return {_: 'boolTrue'};
}
```

- Parameters arrive decoded from TL; the answer is encoded against the method's return type.
- Change state through `world`; it publishes updates with their `pts` to the other sessions.
- Answer only what the state says. Before adding an error to `errors.js`, check the
  method's page on core.telegram.org.

## Add a scenario

One `*.test.js` with one `boot` per Vitest scenario, because its page lives as long as the file. A
`*.spec.js` may hold related browser scenarios: each gets its own page.

```js
import {chatWithBob, openChat, send} from './chat';

it('sends a message', async() => {
  const {server, user} = await chatWithBob();   // Alice, logged in, one message from Bob
  await openChat(user, 'Bob');
  await send(user, 'Hi Bob');

  await user.see('.bubble.is-out', 'Hi Bob');                                    // what the user sees
  expect((await server.request('messages.sendMessage')).params.message).toBe('Hi Bob');   // what the server got
});
```

- `chatWithBob((world, alice, bob) => ...)` adds history before the app starts.
- Own setup: build a `TelegramServer`, then `boot({server, accounts: [alice]})`; without
  `accounts` the app starts logged out (`login.test.js`). The login code is `12345`.
- Builders: `world.addUser`, `addContact`, `addGroup`, `addSupergroup`, `addChannel`,
  `send`, `edit`, `delete`, `read`, `saveDraft`, `files.document`, `files.sticker`.
- `user`: `see`, `gone`, `click`, `contextMenu`, `type`, `press`. Waits end on DOM changes or
  server requests; never sleep.

Server controls:

| Call | Effect |
|---|---|
| `server.request(method, predicate?)` | resolves with the first matching request |
| `server.requestsOf(method)` | every request so far |
| `server.hold(method)` | stops answering; `next()`, `request.respond()`, `release()` |
| `server.failNext(method, type)` | the next call gets this documented error |
| `server.disconnect()` / `reconnect()` | the connection drops and returns |
| `server.device(user)` | `send`, `edit`, `delete`, `read` from another device; pushed to the app |

Playwright scenarios take the `telegram` (server) and `boot(accounts)` fixtures from
`e2e/integration/telegram.js`. Use them only for what jsdom cannot show (layout, scrolling,
media). `page.reload()` keeps the storage.

## Run on the old code

A scenario for unchanged behaviour must pass on commit `da7f214d9` too:

```sh
cd "$(scripts/integration-base.sh)"       # that commit plus this checkout's tests, in /tmp
node node_modules/vitest/vitest.mjs run -c vitest.integration.config.mjs src/tests/integration/openChat.test.js
node node_modules/@playwright/test/cli.js test -c playwright.integration.config.mjs e2e/integration/host/workers.spec.js
```

Run the script again after changing tests. It never needs edits to the old code.
