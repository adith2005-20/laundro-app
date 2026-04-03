# Repository Guidelines

## Project Structure & Module Organization
This repository is a `pnpm` monorepo managed with Turborepo. App entry points live in `apps/`: `apps/native` contains the Expo React Native client, and `apps/server` contains the Hono + tRPC backend. Shared code lives in `packages/`: `api` for routers/context, `auth` for Better Auth integration, `db` for Drizzle schema and database tooling, `env` for runtime config, and `config` for shared TypeScript settings. Static mobile assets are under `apps/native/assets`.

## Build, Test, and Development Commands
Use `pnpm install` to sync dependencies. Common commands:

- `pnpm dev`: run all workspace dev tasks through Turbo.
- `pnpm dev:native`: start Expo with a cleared cache.
- `pnpm dev:server`: run the Node server with file watching on port `3000`.
- `pnpm build`: build all packages and apps.
- `pnpm check-types`: run TypeScript project checks across the monorepo.
- `pnpm db:push`, `pnpm db:generate`, `pnpm db:migrate`, `pnpm db:studio`: manage Drizzle schema changes in `packages/db`.

## Coding Style & Naming Conventions
Write TypeScript with strict typing in mind; the shared base config enables `strict`, `noUnusedLocals`, `noUnusedParameters`, and `noUncheckedIndexedAccess`. Follow the existing style: 2-space indentation, semicolons, double quotes, and ESM imports. Use `PascalCase` for React components, `camelCase` for functions and variables, and colocate route files under Expo Router folders such as `app/(drawer)/(tabs)`.

## Testing Guidelines
There is no dedicated unit test runner configured yet. Treat `pnpm check-types` as the required verification step before opening a PR. When adding tests, place them beside the code they cover with names like `*.test.ts` or `*.test.tsx`, and prefer lightweight coverage around API routers, auth flows, and database schema behavior.

## Commit & Pull Request Guidelines
Match the existing commit history with short Conventional Commit subjects such as `fix: downgraded pkgs to work with expo go on ios`. Keep commits focused and imperative. PRs should include a concise summary, any environment or schema changes, linked issues, and screenshots or screen recordings for `apps/native` UI changes.

## Configuration Notes
Keep secrets in local `.env` files, especially for `apps/server`. Before running database commands, verify your PostgreSQL/Neon connection details and `CORS_ORIGIN` values are set correctly.
