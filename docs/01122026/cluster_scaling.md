# Backend scaling with Node cluster

Date: 01/12/2026
Status: **planned, not applied.** The code below was tested on a scratch copy of the backend; the repo source is unchanged.

## Goal

Use several CPU cores for the backend with a `node:cluster` primary and N workers inside the one `ibb-backend` container. Release part: `ibb_shop_release/docs/01122026/backend_cluster_scaling.md`.

## Decision

Chosen over Compose replicas: no change to nginx, ports or container names, and no server-side nginx step. Trade-off: one container, so no per-worker health check, and all workers restart together on deploy.

- `WEB_CONCURRENCY` sets the worker count (1–16). Unset or `1` keeps today's single process.
- The primary serves no requests. It runs migrations once, forks workers, replaces crashed ones and forwards `SIGTERM`/`SIGINT`.
- Workers get `DB_MIGRATIONS_RUN=false`, so migrations never run in parallel.
- More than 5 worker crashes within 60 s: the primary exits with code 1 and Docker restarts the container.
- No CPU pinning; the OS scheduler spreads the processes.

## Why the app is ready

- Refresh sessions, rate limits and caches are in Redis.
- No cron jobs or timers found. Stock import numbering uses a Postgres advisory lock.
- `ibb_sms` and `ibb_shop_guest` connect Socket.IO with `transports: ['websocket']`, so no sticky sessions are needed. I found no server broadcasts.
- S3 bucket creation by two workers at once succeeded on the local RustFS, so `s3.service.ts` needs no change.

## Steps (run in `ibb_shop_backend/`)

### 1. Branch

```bash
git switch main && git pull && git switch -c feat/cluster-scaling
mkdir -p src/cluster/__test__
```

### 2. `src/cluster/cluster.config.ts` (new)

```ts
type Env = Record<string, string | undefined>;

export const MAX_WORKERS = 16;

/** Env: WEB_CONCURRENCY = number of worker processes (default 1 = no cluster). */
export function loadWorkerCount(env: Env): number {
  const raw = env.WEB_CONCURRENCY?.trim();
  if (!raw) return 1;
  const count = Number(raw);
  if (!Number.isInteger(count) || count < 1 || count > MAX_WORKERS) {
    throw new Error(
      `WEB_CONCURRENCY must be an integer from 1 to ${MAX_WORKERS}, got "${raw}"`,
    );
  }
  return count;
}
```

### 3. `src/cluster/crash-window.ts` (new)

```ts
/** Counts worker crashes in a sliding window, to stop an endless respawn loop. */
export class CrashWindow {
  private crashes: number[] = [];

  constructor(
    private readonly max = 5,
    private readonly windowMs = 60_000,
  ) {}

  /** Records a crash. False once more than `max` happened within the window. */
  record(now = Date.now()): boolean {
    this.crashes = this.crashes.filter((at) => now - at < this.windowMs);
    this.crashes.push(now);
    return this.crashes.length <= this.max;
  }
}
```

### 4. `src/cluster/primary.ts` (new)

```ts
import 'reflect-metadata';
import cluster, { type Worker } from 'node:cluster';
import { pino } from 'pino';
import { DataSource } from 'typeorm';
import { buildDatabaseOptions } from '../database/database.config.js';
import { CrashWindow } from './crash-window.js';

// Below Docker's default 10 s stop grace period.
const SHUTDOWN_TIMEOUT_MS = 8_000;

/** Runs pending migrations once, before any worker exists. */
async function runMigrationsOnce(): Promise<void> {
  if (process.env.DB_MIGRATIONS_RUN !== 'true') return;
  const dataSource = new DataSource(
    buildDatabaseOptions({ ...process.env, DB_MIGRATIONS_RUN: 'false' }),
  );
  await dataSource.initialize();
  try {
    await dataSource.runMigrations({ transaction: 'all' });
  } finally {
    await dataSource.destroy();
  }
}

/**
 * Cluster primary: serves no requests. It migrates, forks the workers (which
 * share the HTTP port), replaces crashed ones and forwards stop signals.
 */
export async function runPrimary(count: number): Promise<void> {
  const logger = pino({ name: 'cluster' });
  await runMigrationsOnce();

  const alive = new Set<Worker>();
  const crashes = new CrashWindow();
  let stopping = false;

  const spawn = () => {
    alive.add(cluster.fork({ DB_MIGRATIONS_RUN: 'false' }));
  };

  const stop = (exitCode: number, signal: NodeJS.Signals = 'SIGTERM') => {
    if (stopping) return;
    stopping = true;
    process.exitCode = exitCode;
    if (alive.size === 0) process.exit();
    for (const worker of alive) worker.process.kill(signal);
    setTimeout(() => {
      for (const worker of alive) worker.process.kill('SIGKILL');
      process.exit();
    }, SHUTDOWN_TIMEOUT_MS).unref();
  };

  cluster.on('exit', (worker, code, signal) => {
    alive.delete(worker);
    if (stopping) {
      if (alive.size === 0) process.exit();
      return;
    }
    logger.error({ workerPid: worker.process.pid, code, signal }, 'Worker exited');
    if (!crashes.record()) {
      logger.fatal('Workers keep crashing, stopping so the container restarts');
      stop(1);
      return;
    }
    spawn();
  });

  process.on('SIGTERM', () => stop(0, 'SIGTERM'));
  process.on('SIGINT', () => stop(0, 'SIGINT'));

  logger.info({ workers: count }, 'Starting workers');
  for (let i = 0; i < count; i++) spawn();
}
```

### 5. `src/main.ts` (edit)

Add the three imports (`bootstrap()` itself does not change):

```ts
import cluster from 'node:cluster';
import { loadWorkerCount } from './cluster/cluster.config.js';
import { runPrimary } from './cluster/primary.js';
```

Replace the last line, `await bootstrap();`, with:

```ts
// Importing AppModule has already loaded `.env`, so both roles see it.
const workers = loadWorkerCount(process.env);
if (cluster.isPrimary && workers > 1) {
  await runPrimary(workers);
} else {
  await bootstrap();
}
```

### 6. `.env.example` (append)

```bash
# Worker processes (Node cluster). 1 = single process.
WEB_CONCURRENCY=1
```

### 7. `src/cluster/__test__/cluster.config.spec.ts` (new)

```ts
import { loadWorkerCount, MAX_WORKERS } from '../cluster.config.js';

describe('loadWorkerCount', () => {
  it('defaults to 1 when unset or empty', () => {
    expect(loadWorkerCount({})).toBe(1);
    expect(loadWorkerCount({ WEB_CONCURRENCY: ' ' })).toBe(1);
  });

  it('reads a valid count', () => {
    expect(loadWorkerCount({ WEB_CONCURRENCY: '4' })).toBe(4);
  });

  it.each(['0', '-1', '1.5', 'auto', String(MAX_WORKERS + 1)])(
    'rejects "%s"',
    (value) => {
      expect(() => loadWorkerCount({ WEB_CONCURRENCY: value })).toThrow(
        'WEB_CONCURRENCY',
      );
    },
  );
});
```

### 8. `src/cluster/__test__/crash-window.spec.ts` (new)

```ts
import { CrashWindow } from '../crash-window.js';

describe('CrashWindow', () => {
  it('trips on the crash after the limit', () => {
    const window = new CrashWindow(2, 1000);
    expect(window.record(0)).toBe(true);
    expect(window.record(10)).toBe(true);
    expect(window.record(20)).toBe(false);
  });

  it('forgets crashes older than the window', () => {
    const window = new CrashWindow(2, 1000);
    window.record(0);
    window.record(10);
    expect(window.record(2000)).toBe(true);
  });
});
```

## Verify

```bash
pnpm build && pnpm test && pnpm lint

# terminal 1: spare port, 2 workers (.env DB_MIGRATIONS_RUN applies)
PORT=3999 WEB_CONCURRENCY=2 "$(volta which node)" dist/main
```

In terminal 2. Use the real Node binary as above: with the Volta shim, `$!` and the parent PID are not the primary.

```bash
curl -i http://127.0.0.1:3999/api/health
P=$(lsof -nP -tiTCP:3999 -sTCP:LISTEN | head -1)   # primary holds the socket on macOS
pgrep -P $P                                        # expect 2 worker PIDs
kill -9 $(pgrep -P $P | head -1)                   # kill one worker
sleep 3; pgrep -P $P                               # expect 2 again
kill -TERM $P                                      # all three exit
```

If `P` does not point to the primary, find it with `ps -o pid,ppid,command -ax | grep dist/main`.

## Already tested (scratch copy, macOS, Node 24.22.1)

| Check | Result |
|---|---|
| Build and `vitest run` | passed, 45 files / 287 tests |
| 2 workers on an empty throwaway DB | 17 migration rows, 17 distinct; health 200 |
| `kill -9` on one worker | replaced, health 200 |
| `SIGTERM` on the primary | exit 0, no leftover process or listener |
| `WEB_CONCURRENCY` unset | single process, no cluster log |
| `WEB_CONCURRENCY` only in `.env` | 2 workers started |
| Bad `JWT_ACCESS_SECRET` | 6 worker exits, then primary exit 1 |
| `WEB_CONCURRENCY=auto` | startup fails with a clear message |

The test database and bucket were removed afterwards.

**Not tested:** the Docker image, Linux, `pnpm install --prod` (no new dependency; `pino` and `typeorm` are already runtime dependencies), WebSocket connections and load.

## Costs and limits

- **Memory:** each process, the primary included, showed about 200–230 MB RSS idle on macOS. So `WEB_CONCURRENCY=2` is three processes against one today. RSS counts shared pages, so measure with `docker stats` on Linux before raising the count.
- **DB connections:** up to 10 per worker by default.
- **Health check:** each probe reaches one worker.
- **Shutdown:** workers stop at once, without draining requests.
- A slow request (finance export, see `docs/tech-debts/finance_export_blocking.md`) still blocks its own worker.

## Pending / next steps

1. Apply the steps, open a PR and release a backend image.
2. Follow the release doc to enable it on staging, then prod and flora.
3. Optional: load `AppModule` only in workers (dynamic import) to shrink the primary. `.env` must then be loaded explicitly.
4. Optional: `app.enableShutdownHooks()` for graceful shutdown.
5. Before adding realtime broadcasts, add a Socket.IO adapter (`@socket.io/redis-adapter`); otherwise an event only reaches clients on the emitting worker.
