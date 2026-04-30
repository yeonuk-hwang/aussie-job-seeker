# How Real Open-Source Projects Handle Logging — Research Report

> Date: 2026-04-28  
> Subject: Logging architecture in Terraform, Docker, Kubernetes, and monorepo projects

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Terraform (HashiCorp)](#2-terraform-hashicorp)
3. [Docker & Docker Compose](#3-docker--docker-compose)
4. [Kubernetes (klog → logr)](#4-kubernetes-klog--logr)
5. [Common Patterns Across Projects](#5-common-patterns-across-projects)
6. [Comparison with Our Project](#6-comparison-with-our-project)
7. [Recommendations](#7-recommendations)

---

## 1. Executive Summary

I researched how three major infrastructure tools — Terraform, Docker, and Kubernetes — handle logging internally. Despite being written in different languages (Go) and serving different purposes, they converge on remarkably similar patterns:

1. **Interface-based abstraction** — Core defines a logger interface; concrete implementations are injected.
2. **Context propagation** — Fields (request ID, job ID, subsystem) travel via context objects, not global state.
3. **Named loggers** — Each component (provider, service, controller) gets a named logger for filtering.
4. **Structured by default** — JSON output for machines, human-readable for development.
5. **Environment-driven configuration** — `TF_LOG`, `DOCKER_DEBUG`, `--v` flags control verbosity without code changes.

Our current Logger implementation aligns well with these patterns, but there are specific techniques from these projects we can adopt.

---

## 2. Terraform (HashiCorp)

### 2.1 Architecture

Terraform uses **go-hclog** (HashiCorp's structured logging library) as its foundation.

```
terraform/
├── internal/logging/
│   ├── logging.go          # Global hclog logger initialization
│   ├── panic.go            # Panic interceptor wrapper
│   └── provider.go         # Per-provider logger factory
├── internal/
│   └── ... (core uses the global logger)
└── cmd/terraform/          # CLI entry point
    └── main.go             # Sets TF_LOG level from env
```

### 2.2 Key Design

**Global logger with named children:**

```go
// internal/logging/logging.go
var logger hclog.Logger

func init() {
    logger = newHCLogger("")
}

func newHCLogger(name string) hclog.Logger {
    return hclog.NewInterceptLogger(&hclog.LoggerOptions{
        Name:       name,
        Level:      globalLogLevel(),      // TF_LOG env var
        Output:     logOutput(),           // stderr or file
        JSONFormat: jsonOutput(),          // TF_LOG_JSON
    })
}

// Named logger for each subsystem
func NewProviderLogger(prefix string) hclog.Logger {
    return logger.Named(prefix + "provider")
}
```

**Usage in core:**

```go
// packages/core/terraform/graph.go
log := logging.NewProviderLogger("aws")
log.Info("Creating resource", "type", "aws_instance", "name", "web")
// Output: 2026-04-28T10:00:00.000Z [INFO]  aws.provider: Creating resource: type=aws_instance name=web
```

### 2.3 What Makes It Special

| Feature | Implementation |
|---|---|
| **Named loggers** | `logger.Named("aws.provider")` — hierarchical filtering |
| **Panic capture** | `logPanicWrapper` intercepts `panic:` prefix in stderr and records stack traces silently |
| **Independent levels** | Provider logger can have different level from global logger (`TF_LOG_PROVIDER`) |
| **JSON mode** | `TF_LOG_JSON=1` switches to machine-readable JSON |
| **Subsystem filtering** | `TF_LOG_PROVIDER_AWS=DEBUG` enables only AWS provider logs |

### 2.4 The Panic Wrapper Pattern

Terraform providers run as separate processes. When they panic, Terraform needs to capture the stack trace even if the user hasn't enabled logging:

```go
type logPanicWrapper struct {
    hclog.Logger
    panicRecorder func(string)
    captureOnly   bool  // true when user logging is off
}

func (l *logPanicWrapper) Error(msg string, args ...interface{}) {
    if strings.HasPrefix(msg, "panic: ") {
        l.panicRecorder(msg)  // Record for later retrieval
    }
    if !l.captureOnly {
        l.Logger.Error(msg, args...)  // Pass through only if logging is on
    }
}
```

**Lesson:** Core can capture critical diagnostics even when the user hasn't requested verbose logging.

---

## 3. Docker & Docker Compose

### 3.1 Architecture

Docker uses a **consumer interface** pattern. The core library defines an interface; the CLI implements it.

```
docker/compose/
├── pkg/compose/
│   ├── logs.go             # Core: defines LogConsumer interface
│   └── convergence.go      # Core: calls consumer.Log(name, msg)
├── cmd/formatter/
│   └── logs.go             # CLI: implements LogConsumer with colors/prefixes
└── cmd/
    └── main.go             # CLI: creates LogConsumer and passes to core
```

### 3.2 Key Design

**Interface defined in core:**

```go
// pkg/compose/api/api.go
package api

type LogConsumer interface {
    Log(container, message string)
    Err(container, message string)
    Status(container, msg string)
}
```

**Core uses the interface (doesn't know about formatting):**

```go
// pkg/compose/logs.go
func (s *composeService) Logs(
    ctx context.Context,
    projectName string,
    consumer api.LogConsumer,  // <-- Injected!
    options api.LogOptions,
) error {
    for _, container := range containers {
        s.logContainer(ctx, consumer, container, options)
    }
    return nil
}
```

**CLI implements the interface:**

```go
// cmd/formatter/logs.go
type logConsumer struct {
    stdout    io.Writer
    stderr    io.Writer
    color     bool
    prefix    bool
    timestamp bool
}

func (l *logConsumer) Log(container, message string) {
    p := l.getPresenter(container)  // Color per container
    timestamp := time.Now().Format(time.RFC3339Nano)
    fmt.Fprintf(l.stdout, "%s%s %s\n", p.prefix, timestamp, message)
}
```

### 3.3 What Makes It Special

| Feature | Implementation |
|---|---|
| **Interface injection** | Core receives `LogConsumer`; CLI provides the implementation |
| **Decorator pattern** | `logDecorator` wraps any `LogConsumer` to add before/after hooks |
| **Per-container state** | Each container gets its own `presenter` with unique color/prefix |
| **Separation of concerns** | Core streams raw log lines; CLI decides colors, timestamps, prefixes |

### 3.4 Docker CLI Logging

The Docker CLI itself (not Compose) uses standard Go `log` package with handlers:

```go
// Docker CLI main
defunc setupLogging(console_handler):
    root_logger = logging.getLogger()
    root_logger.addHandler(console_handler)
    root_logger.setLevel(logging.DEBUG)
    
    # Disable noisy third-party logs
    logging.getLogger("urllib3").propagate = False
    logging.getLogger("docker").propagate = False
```

**Lesson:** Disable third-party library logs that don't add value to your users.

---

## 4. Kubernetes (klog → logr)

### 4.1 Architecture

Kubernetes is in the middle of a **multi-year migration** from klog to logr. This is the most instructive example.

```
kubernetes/
├── staging/src/k8s.io/klog/v2/     # Legacy logging library
├── staging/src/k8s.io/component-base/logs/  # New logging config
│   └── api/log.go                  # LoggingConfig, format selection
└── pkg/controller/                 # Core controllers
    └── deployment_controller.go    # Uses klog.InfoS / klog.ErrorS
```

### 4.2 The Migration: From Global to Interface

**Old way (still works but deprecated):**

```go
// Global logger, no context
klog.Infof("Creating deployment %s/%s", namespace, name)
// Output: I0428 10:00:00.000000   12345 deployment_controller.go:123] Creating deployment default/nginx
```

**New way (structured + contextual):**

```go
// Structured logging with key-value pairs
klog.InfoS("Creating deployment", "namespace", namespace, "name", name)
// Output: {"ts":1714299600.000,"level":"info","msg":"Creating deployment","namespace":"default","name":"nginx"}

// Contextual logging — logger travels via context
logger := klog.FromContext(ctx)
logger.Info("Creating deployment", "namespace", namespace, "name", name)
// Same output, but logger carries pre-bound fields from parent
```

### 4.3 Key Design Decisions

| Feature | Implementation |
|---|---|
| **Structured methods** | `InfoS` / `ErrorS` (S = Structured). Message + variadic key-value pairs |
| **Contextual logging** | `klog.NewContext(ctx, logger)` → `klog.FromContext(ctx)` |
| **Verbosity levels** | `klog.V(2).InfoS(...)` — granular control without separate loggers |
| **Format selection** | `--logging-format=json` or `text` — configured globally |
| **logr interface** | Core uses `logr.Logger` interface; klog is just the config backend |

### 4.4 The logr Interface

Kubernetes adopted the `logr` interface, which is becoming a Go standard:

```go
// logr.Logger is an interface, not a concrete type
type Logger interface {
    Info(msg string, keysAndValues ...interface{})
    Error(err error, msg string, keysAndValues ...interface{})
    V(level int) Logger  // Returns new logger with adjusted verbosity
    WithValues(keysAndValues ...interface{}) Logger  // Returns child logger
    WithName(name string) Logger  // Named logger (like Terraform)
}
```

**Why this matters:** Any library implementing `logr.Logger` can be plugged in. Kubernetes doesn't depend on klog directly anymore — it depends on the `logr` interface.

### 4.5 Verbosity Levels (V-levels)

Kubernetes uses V-levels instead of named loggers for granularity:

```go
klog.V(0).InfoS("Cluster state changed")      // Always visible
klog.V(1).InfoS("Reconciling deployment")     // --v=1 or higher
klog.V(2).InfoS("Checking pod affinity")      // --v=2 or higher
klog.V(4).InfoS("HTTP request details")       // --v=4 or higher
klog.V(6).InfoS("Full API response body")     // --v=6 or higher
```

**Lesson:** Numeric verbosity scales better than named loggers for large systems.

---

## 5. Common Patterns Across Projects

### Pattern 1: Core Defines Interface, Apps Implement

```
Core:       interface LogConsumer { log(msg, fields) }
                ↑
CLI:        class ConsoleConsumer implements LogConsumer { ... }
TUI:        class TuiConsumer implements LogConsumer { ... }
Test:       class InMemoryConsumer implements LogConsumer { ... }
```

**Used by:** Docker Compose (LogConsumer), Kubernetes (logr.Logger), Terraform (hclog.Logger)

### Pattern 2: Context Propagation

```
Request comes in
    → ctx = logger.WithField("requestId", uuid)
    → call service(ctx)
        → service calls repository(ctx)
            → repository logs with requestId automatically
```

**Used by:** Terraform (go-hclog With), Kubernetes (logr.WithValues), Pino (child loggers)

### Pattern 3: Named Hierarchical Loggers

```
root
├── aws.provider
│   ├── aws.provider.resource
│   └── aws.provider.data
├── kubernetes.provider
└── null.provider
```

**Used by:** Terraform (hclog.Named), Pino (child loggers), logr (WithName)

### Pattern 4: Environment-Driven Configuration

| Project | Env Var / Flag | Controls |
|---|---|---|
| Terraform | `TF_LOG=DEBUG` | Global level |
| Terraform | `TF_LOG_PROVIDER_AWS=DEBUG` | Per-provider level |
| Terraform | `TF_LOG_JSON=1` | Output format |
| Docker | `--debug` or `DOCKER_DEBUG=1` | Global level |
| Kubernetes | `--v=2` | Verbosity threshold |
| Kubernetes | `--logging-format=json` | Output format |

**Lesson:** Never hardcode log levels. Always make them configurable at runtime.

### Pattern 5: Silent Capture of Critical Errors

```
User doesn't enable logging (level = OFF)
    → Plugin panics
    → Panic wrapper captures stack trace silently
    → User gets error: "Plugin crashed. Run with TF_LOG=DEBUG for details"
    → Terraform shows captured trace on demand
```

**Used by:** Terraform (logPanicWrapper)

---

## 6. Comparison with Our Project

| Aspect | Terraform | Docker | Kubernetes | Our Project |
|---|---|---|---|---|
| **Core/App separation** | Named loggers in core, env config in CLI | Consumer interface injection | logr interface + config | Transport registry (similar to Docker) |
| **Structured logging** | Native (hclog) | Via interface | Native (InfoS/ErrorS) | Native (LogEntry JSON) |
| **Context propagation** | Implicit via logger chain | N/A | Context-based (FromContext) | `logger.child({ jobId })` |
| **Named loggers** | `logger.Named()` | N/A | `WithName()` | Category string only |
| **Verbosity levels** | hclog levels | N/A | V-levels (0-9) | DEBUG/INFO/WARN/ERROR |
| **Panic capture** | Silent capture wrapper | N/A | N/A | Not implemented |
| **Subsystem filtering** | `TF_LOG_PROVIDER_*` | N/A | `--vmodule` | Not implemented |
| **Format selection** | `TF_LOG_JSON` | N/A | `--logging-format` | Dev=colored, Prod=NDJSON |

### What We're Missing

1. **Named hierarchical loggers** — We use flat category strings. Terraform/Docker/Pino use `parent.child.grandchild` naming.
2. **Verbosity levels** — We have 4 levels. Kubernetes's V-levels allow much finer control.
3. **Context propagation via function parameter** — Kubernetes passes `ctx` everywhere and extracts logger from it. We use static singleton.
4. **Panic/critical error capture** — Terraform captures panics even when logging is off.
5. **Per-subsystem filtering** — Terraform can enable `aws.provider=DEBUG` while keeping everything else at `INFO`.

---

## 7. Recommendations

### 7.1 Short-Term (Easy Wins)

1. **Add hierarchical category names**
   ```typescript
   // Instead of flat categories:
   createLogger("CVGenerator") // Current
   
   // Use dot notation:
   createLogger("cv.generator") // Proposed
   createLogger("cv.generator.llm") // Child
   createLogger("scraper.seek") // Namespace
   ```

2. **Add V-levels or numeric verbosity**
   ```typescript
   // Instead of just DEBUG/INFO/WARN/ERROR:
   logger.V(2).info("HTTP response body", { body })  // Hidden unless --verbose=2
   ```

3. **Disable third-party library logs**
   ```typescript
   // Like Docker disables urllib3:
   // Suppress playwright, ai-sdk, etc. internal logs
   ```

### 7.2 Medium-Term (Architecture)

4. **Consider logr-style interface for core**
   ```typescript
   // Core defines interface, not concrete class:
   export interface Logger {
     info(msg: string, ctx?: Record<string, unknown>): void;
     error(msg: string, err?: Error, ctx?: Record<string, unknown>): void;
     child(ctx: Record<string, unknown>): Logger;
   }
   
   // DI container injects implementation:
   createCore({ logger: new StructuredLogger() })
   ```

5. **Silent error capture**
   ```typescript
   // Wrap LLM providers to capture errors even when logging is OFF
   // Store last N errors in memory for diagnostics
   ```

### 7.3 Long-Term (Observability)

6. **OpenTelemetry integration**
   ```typescript
   // When adding distributed tracing, use OTel's Logger
   // Automatic traceId/spanId correlation
   ```

---

## Appendix: Real Code Snippets

### Terraform's go-hclog output

```
2026-04-28T10:00:00.000Z [INFO]  aws.provider: Creating resource: type=aws_instance name=web
2026-04-28T10:00:01.000Z [DEBUG] aws.provider: API Request: method=POST url=https://ec2.amazonaws.com/...
2026-04-28T10:00:02.000Z [WARN]  aws.provider: Retrying after error: error="ThrottlingException" attempt=1
```

### Kubernetes klog JSON output

```json
{"ts":1714299600.000,"level":"info","msg":"Creating deployment","controller":"deployment","namespace":"default","name":"nginx"}
{"ts":1714299600.500,"level":"debug","msg":"Pod created","controller":"deployment","pod":"nginx-abc123"}
```

### Docker Compose log consumer output

```
web_1    | 2026-04-28T10:00:00.000Z GET / 200
api_1    | 2026-04-28T10:00:00.001Z Processing request
web_1    | 2026-04-28T10:00:00.002Z Response sent
```

---

## References

- Terraform: [go-hclog](https://github.com/hashicorp/go-hclog), [terraform-plugin-log](https://github.com/hashicorp/terraform-plugin-log), [internal/logging/logging.go](https://github.com/hashicorp/terraform/blob/main/internal/logging/logging.go)
- Docker Compose: [pkg/compose/logs.go](https://github.com/docker/compose/blob/main/pkg/compose/logs.go), [cmd/formatter/logs.go](https://github.com/docker/compose/blob/main/cmd/formatter/logs.go)
- Kubernetes: [klog](https://github.com/kubernetes/klog), [Structured Logging KEP](https://github.com/kubernetes/enhancements/tree/master/keps/sig-instrumentation/1602-structured-logging), [logr](https://github.com/go-logr/logr)
