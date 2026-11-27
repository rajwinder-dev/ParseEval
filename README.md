# my-nx-repo

Nx monorepo with:

- `apps/api` – Fastify + TypeScript API
- `apps/runner` – TypeScript task runner (drop files into `apps/runner/src/tasks/`)
- `packages/types` – shared TS types (`@my-nx-repo/types`)
- `packages/config` – env config loader (`@my-nx-repo/config`, see `.env.example`)

## Setup

```bash
pnpm install
```

`pnpm install` also builds `types` and `config` (postinstall). If you change them and run an app outside Nx, rerun `pnpm build:libs`.

## Usage

```bash
pnpm nx serve api                      # dev server with watch  -> http://localhost:3000/health
pnpm nx start api                      # build + run compiled output
pnpm nx run runner:run --task=hello    # run a runner task (omit --task to list tasks)
pnpm nx run-many -t build              # build everything
pnpm nx run-many -t typecheck
pnpm nx graph                          # visualize projects
```

## Adding a runner task

Create `apps/runner/src/tasks/<name>.ts`:

```ts
import type { Task } from '@my-nx-repo/types';
export default { description: 'My task', run: (args) => console.log(args) } satisfies Task;
j```
