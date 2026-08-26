# API registry workflow

`api-registry.mjs` inventories the current MTProto schema and production
manager calls without a Vite build. It tags each schema method as `used`,
`unused`, or `excluded`; `indirect` and `dynamic` identify object-form and
finite-branch calls. Optional reference input adds `tdesktop` and
`telegramswift` source tags and layer metadata.

Run the normal report:

```bash
pnpm api-registry --json > api-registry.json
pnpm api-registry --markdown > api-registry.md
```

Use the frozen parity evidence or a freshly generated client extract as the
reference input. The file may be either `api-coverage.json` (`clients`) or
`client-extracts.json` (top-level client objects):

```bash
pnpm api-registry --references /path/to/api-coverage.json --markdown > api-registry.md
```

`pnpm api-registry:check` validates that every statically resolved production
method exists in the schema, every exclusion exists in the schema, and no UI
file calls `invokeApi*` directly. It exits non-zero on a violation. Unresolved
calls in the known manager forwarding files are retained as indirect plumbing;
other dynamic sites remain visible in JSON for follow-up.

Intentional exclusions can be added to `scripts/api-registry-exclusions.json`
as strings or `{ "method": "...", "reason": "..." }` objects. The schema
layer and source hashes are included in the registry so a schema refresh or
source edit is visible in review.

The default cache is `node_modules/.cache/ugram-api-registry.json`. It hashes
the schema, production source files, references, exclusions, and extractor
version; unchanged inputs load without reparsing source. Use `--no-cache` to
force a refresh, or `--cache PATH` for CI. When API changes land, refresh the
generated schema normally, rerun the report with the same reference input,
review newly `unused`/`unknown`/`dynamic` rows, then run the check before
committing.
