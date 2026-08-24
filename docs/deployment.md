# Deployment

GitHub Pages deployment is handled by `.github/workflows/pages.yml`.

- Trigger: pushes to `master`, plus manual `workflow_dispatch` runs.
- Build: `pnpm install --frozen-lockfile --ignore-scripts`, then `pnpm run build`.
- Smoke check: serves the built `dist/` output with `vite preview` and runs `e2e/appShell.spec.ts`.
- Artifact: uploads `dist/` to GitHub Pages after adding `dist/.nojekyll`.

Repository Pages settings must use GitHub Actions as the source.

The smoke spec intentionally verifies only the unauthenticated app shell title, metadata, manifest wiring, and static chat container. Deeper chat UI requires a real Telegram MTProto session in browser storage; local authenticated previews should use the existing preview-auth flow instead of the public Pages deploy.

Local equivalent:

```bash
pnpm run build
PLAYWRIGHT_BASE_URL=http://127.0.0.1:8099/ PLAYWRIGHT_WEB_SERVER_COMMAND="pnpm exec vite preview --host 127.0.0.1 --port 8099 --strictPort" pnpm exec playwright test e2e/appShell.spec.ts
```
