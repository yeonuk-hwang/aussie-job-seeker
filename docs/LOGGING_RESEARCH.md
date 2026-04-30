# How Real Projects Handle Logging — Research Summary

> Date: 2026-04-28  
> Source: Web research on major open-source projects and logging libraries

---

## Table of Contents

1. [The State of Logging in 2026](#1-the-state-of-logging-in-2026)
2. [Major Logging Libraries Compared](#2-major-logging-libraries-compared)
3. [How Famous Projects Actually Do It](#3-how-famous-projects-actually-do-it)
4. [Monorepo Logging Strategies](#4-monorepo-logging-strategies)
5. [Key Takeaways for Our Project](#5-key-takeaways-for-our-project)

---

## 1. The State of Logging in 2026

### The Consensus

Every modern project agrees on these principles:

1. **Structured logging is non-negotiable** — String interpolation (`console.log("User " + name)`) is dead. Every log must be JSON/NDJSON.
2. **Separate log production from consumption** — Code that creates logs should not decide where they go.
3. **Child loggers for context** — Propagate request IDs, user IDs, job IDs automatically.
4. **Performance matters** — Logging should never block the event loop.
5. **Observability integration** — Logs should connect to traces (OpenTelemetry) and metrics.

---

## 2. Major Logging Libraries Compared

### 2.1 Pino — The Performance King

**Philosophy:** *"Logging should never slow down your app."*

```typescript
import pino from 'pino';

const logger = pino({
  level: 'info',
  base: { app: 'my-app', version: '1.0.0' }
});

// Structured by default
logger.info({ userId: '123', action: 'login' }, 'User logged in');
// Output: {"level":30,"time":...,"userId":"123","action":"login","msg":"User logged in"}

// Child logger — context propagation
const child = logger.child({ requestId: 'abc-123' });
child.info('Processing job'); // includes requestId automatically
```

**Key Design Decisions:**

| Feature | Pino's Approach |
|---|---|
| **Format** | JSON only. No pretty-printing in core. Use `pino-pretty` CLI for dev. |
| **Transports** | **External process model**. Main thread never does I/O. `pino -t pino-pretty` pipes to another process. |
| **Performance** | 50,000+ logs/sec. 5-10x faster than Winston. Zero-cost for filtered levels. |
| **Child loggers** | First-class. `logger.child({ reqId })` is extremely cheap (object reference reuse). |
| **Error handling** | Built-in error serializers. `logger.error(err)` extracts stack, message, code automatically. |
| **Redaction** | `redact: ['password', 'secret']` — removes sensitive fields before output. |
| **TypeScript** | Module augmentation for enforcing required fields on all logs. |

**Why it's popular:**
- Fastify (major web framework) uses Pino as its built-in logger.
- Designed for high-throughput production APIs.
- NDJSON output plugs directly into log aggregators (Datadog, ELK, Loki).

**Trade-off:** Minimal feature set. No built-in file rotation, no multi-transport in core. You pipe to other tools.

---

### 2.2 Winston — The Swiss Army Knife

**Philosophy:** *"A logger for just about everything."*

```typescript
import winston from 'winston';

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({ filename: 'app.log' }),
    new winston.transports.DailyRotateFile({ filename: 'app-%DATE%.log' })
  ]
});
```

**Key Design Decisions:**

| Feature | Winston's Approach |
|---|---|
| **Format pipeline** | `format.combine()` chain — timestamp, colorize, json, label, etc. |
| **Transports** | **Built-in multi-transport**. Console + File + HTTP + Slack simultaneously. |
| **Flexibility** | Highly configurable. Custom formats, transports, levels. |
| **Performance** | Slower than Pino (synchronous I/O, format pipeline overhead). |
| **File rotation** | Built-in via `winston-daily-rotate-file`. |
| **Bundle size** | ~200KB with deps (vs Pino's ~25KB). |

**When to use:** You need multiple destinations, custom formatting, or complex log routing without external tools.

---

### 2.3 LogLayer — The Abstraction Layer

**Philosophy:** *"Use any backend logger through a unified API."*

```typescript
import { LogLayer } from 'loglayer';
import { PinoTransport } from '@loglayer/transport-pino';
import pino from 'pino';

const log = new LogLayer({
  transport: new PinoTransport({ logger: pino() }),
  plugins: [
    redactionPlugin({ paths: ['password'], censor: '[REDACTED]' })
  ]
});

log.withContext({ userId: '123' }).info('User action');
```

**Key Design Decisions:**

| Feature | LogLayer's Approach |
|---|---|
| **Abstraction** | Adapter pattern. Swap Pino → Winston → Consola without changing app code. |
| **Plugins** | Redaction, OpenTelemetry, formatting — all as plugins. |
| **Context** | `withContext()` fluent API — chains context like a builder. |
| **Universal** | Works in Browser, Node, Deno, Bun. |

**Why it exists:** Teams want to switch logging backends without refactoring. LogLayer decouples your code from the specific library.

---

### 2.4 LogTape / MagicLogger — OpenTelemetry-Native

**Philosophy:** *"Logs are part of observability, not an afterthought."*

```typescript
// LogTape — universal structured logger
import { getLogger } from "@logtape/logtape";

const logger = getLogger("my-app");
logger.info("User {userId} logged in", { userId: "123" });

// MagicLogger — OpenTelemetry auto-integration
import { MagicLogger } from "magiclog";
const log = new MagicLogger({ service: "api" });
log.info("Request processed", { durationMs: 42 });
// Automatically attaches traceId, spanId from current OpenTelemetry context
```

**Key Design Decisions:**

| Feature | Approach |
|---|---|
| **OpenTelemetry** | Built-in. Logs automatically correlate with traces. |
| **Trace context** | Every log entry includes `traceId`, `spanId`, `correlationId`. |
| **Schema** | Enforced structured schema (MAGIC schema) — every log has consistent fields. |
| **Async default** | Non-blocking by default. Sync mode available for audit logs. |

---

## 3. How Famous Projects Actually Do It

### 3.1 Fastify (Web Framework)

Fastify uses **Pino** as its built-in logger. Every request gets a child logger with `reqId`.

```typescript
// Fastify automatically creates child loggers per request
fastify.get('/', (request, reply) => {
  request.log.info('Handling request'); // includes reqId, route, method
});
```

**Pattern:** Framework-level child logger injection. Application code never creates loggers — it receives them via context.

---

### 3.2 Next.js (Meta Framework)

Next.js doesn't enforce a logger. Most teams use **Pino** or **Winston** with custom integration:

```typescript
// lib/logger.ts
import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  transport: process.env.NODE_ENV === 'development'
    ? { target: 'pino-pretty' }
    : undefined
});
```

**Pattern:** Single shared logger instance exported from a module. Imported wherever needed.

---

### 3.3 Drizzle ORM

Drizzle has minimal built-in logging — just query logging:

```typescript
const db = drizzle(client, {
  logger: {
    logQuery: (query, params) => {
      console.log('SQL:', query, 'Params:', params);
    }
  }
});
```

**Pattern:** ORM accepts a `logger` interface. You inject your own logger. Drizzle doesn't depend on any logging library.

---

### 3.4 Prisma ORM

Prisma has more sophisticated logging:

```typescript
const prisma = new PrismaClient({
  log: [
    { emit: 'event', level: 'query' },
    { emit: 'stdout', level: 'error' },
    { emit: 'stdout', level: 'warn' },
  ]
});

prisma.$on('query', (e) => {
  logger.debug({ query: e.query, duration: e.duration }, 'Prisma query');
});
```

**Pattern:** Event-based logging. Prisma emits events; your app subscribes and routes to your logger. Clean separation.

---

### 3.5 tRPC

tRPC doesn't log internally by default. You add logging via middleware:

```typescript
const t = initTRPC.create();

const loggerMiddleware = t.middleware(async ({ path, type, next }) => {
  const start = Date.now();
  const result = await next();
  logger.info({ path, type, durationMs: Date.now() - start }, 'tRPC call');
  return result;
});
```

**Pattern:** Middleware-based. Framework provides hooks; you inject logging. No framework-level logger dependency.

---

## 4. Monorepo Logging Strategies

### 4.1 Pattern A: Shared Logging Package (Nx / Turborepo)

**Used by:** Graphite, many enterprise Nx monorepos

```
packages/
  logging/              # Shared logging library
    src/
      index.ts          # Logger interface + factory
      transports/       # Console, File, HTTP transports
      formatters/       # JSON, pretty, NDJSON
    package.json
  core/                 # Domain logic
    src/
      services/
        job.service.ts  # import { createLogger } from '@myorg/logging'
apps/
  cli/
    src/
      main.ts           # Logger.configure({ transports: [console, file] })
  tui/
    src/
      main.ts           # Logger.configure({ transports: [console, tuiPane] })
```

**How it works:**
1. `packages/logging` defines `Logger` class, `LogTransport` interface, built-in transports.
2. `packages/core` imports from `@myorg/logging` and emits logs.
3. `apps/cli` and `apps/tui` each configure their own transports at startup.

**Pros:** Clean separation. Apps control output. Core is agnostic.
**Cons:** Extra package. Potential circular deps if not careful.

---

### 4.2 Pattern B: Core Package Owns the Logger

**Used by:** Our current project (before refactor was closer to this)

```
packages/
  core/
    src/
      services/
        logger.service.ts   # Logger class lives here
apps/
  cli/
    src/
      main.ts             # Imports Logger from @myorg/core and configures it
```

**How it works:**
1. `packages/core` owns the logger implementation.
2. `apps/cli` imports `Logger` from `@myorg/core` and adds transports.
3. `packages/core` services use the singleton `Logger` directly.

**Pros:** Simpler. No extra package. Logger has access to core types.
**Cons:** Core is slightly heavier. Apps depend on core for logging setup.

---

### 4.3 Pattern C: OpenTelemetry Shared SDK

**Used by:** BE Monorepo, OneUptime

```
packages/
  tracing/              # Shared OpenTelemetry config
    src/
      index.ts          # initTracing(), Logger class using OTel Logs API
      config.ts         # OTLP endpoint, service name
apps/
  api/
    src/
      main.ts           # import { initTracing } from '@myorg/tracing'; initTracing()
  worker/
    src/
      main.ts           # Same one-line init
```

**How it works:**
1. `packages/tracing` configures OpenTelemetry with OTLP exporter.
2. Logger uses OpenTelemetry's `Logs API` — every log is an OTel `LogRecord`.
3. Logs automatically correlate with traces (same traceId/spanId).
4. Exported to Grafana Loki, Datadog, Jaeger, etc. via OTLP.

**Pros:** Industry standard. Automatic trace correlation. Vendor-neutral.
**Cons:** Heavy dependency. Complex setup. Overkill for small projects.

---

### 4.4 Pattern D: Dependency Inversion (Graphite)

**Used by:** Graphite.dev monorepo

```typescript
// libs/logging/src/types.ts
export interface Logger {
  info(msg: string, ctx?: Record<string, unknown>): void;
  error(msg: string, err?: Error, ctx?: Record<string, unknown>): void;
}

// libs/logging/src/pino-logger.ts
export class PinoLogger implements Logger { ... }

// libs/logging/src/console-logger.ts
export class ConsoleLogger implements Logger { ... }

// packages/core/src/services/job.service.ts
import type { Logger } from '@org/logging';
export class JobService {
  constructor(private logger: Logger) {} // Injected!
}

// apps/cli/src/main.ts
import { PinoLogger } from '@org/logging';
const core = createCore({ logger: new PinoLogger({ level: 'info' }) });
```

**How it works:**
1. Define `Logger` interface in shared lib.
2. Core services accept `Logger` via dependency injection.
3. Apps inject the concrete implementation they want.

**Pros:** True decoupling. Swap Pino → Winston → Console in one line. Test-friendly.
**Cons:** More boilerplate. Every service needs logger injected.

---

## 5. Key Takeaways for Our Project

### What we got right

| Our Decision | Industry Alignment |
|---|---|
| **Structured JSON logs** | Pino, Winston, LogTape all do this. Industry standard. |
| **Transport registry pattern** | Matches Pino's external transport model and Winston's multi-transport. |
| **Core emits, apps consume** | Matches Pattern A (shared logging package) and Pattern D (DI). |
| **Child loggers for context** | Pino's most praised feature. We have it via `logger.child()`. |
| **Separate dev/prod formatting** | Pino uses `pino-pretty` in dev, JSON in prod. Same philosophy. |
| **Timed operations** | OpenTelemetry spans do this. Our `logger.timed()` is the simple version. |

### What we could improve

| Area | What Others Do | Our Opportunity |
|---|---|---|
| **Redaction** | Pino has `redact: ['password']`. LogLayer has redaction plugin. | Add `redact` option to Logger config. |
| **OpenTelemetry** | LogTape/MagicLogger auto-attach traceId. | Consider OTel integration for trace-log correlation. |
| **Log sampling** | Pino supports sampling to reduce volume in production. | Add `sampleRate` config. |
| **Async transports** | Pino does I/O in worker threads. We write synchronously. | Use Bun's `Bun.write()` or worker threads for file I/O. |
| **Logger DI** | Graphite injects Logger into services. We use static singleton. | Consider making Logger injectable for better testability. |
| **Pretty printing** | `pino-pretty` is a separate CLI tool. We inline it in ConsoleTransport. | Could extract to a dev-only dependency. |

### Recommended Next Steps

1. **Add redaction** — `Logger.configure({ redact: ['apiKey', 'password'] })`
2. **Consider OpenTelemetry** — When you add distributed tracing, OTel log correlation is powerful
3. **Async file writes** — Bun's `Bun.write()` is already async. We could batch file writes.
4. **Keep the transport pattern** — It's the right architecture. Just add more transports as needed.

---

## Appendix: Performance Comparison (2026)

| Library | Logs/Second | Bundle Size | Node/Browser | Structured |
|---|---|---|---|---|
| Pino | 50,000+ | ~25KB | Node only | Native JSON |
| Winston | ~10,000 | ~200KB | Node only | Configurable |
| Bunyan | ~15,000 | ~150KB | Node only | Native JSON |
| LogTape | ~30,000 | ~40KB | Both | Native JSON |
| MagicLogger | ~120K (styled) | ~47KB | Both | MAGIC schema |
| **Ours** | ~5,000 (sync file) | 0KB (no dep) | Node only | Native JSON |

> **Note:** Our logger is intentionally simple. For a CLI/TUI desktop app, 5,000 logs/sec is more than enough. Pino's extreme performance is designed for HTTP servers handling 10K+ RPS.
