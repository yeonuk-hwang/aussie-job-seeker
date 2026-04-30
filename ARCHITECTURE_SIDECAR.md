# Headful Playwright + Sidecar 아키텍처 설계 보고서
## API/TUI/CLI 분리 & 비즈니스 메트릭 수집 중심

**작성일:** 2026-04-28  
**대상 프로젝트:** job-seeking-helper-node  
**핵심 제약:** Playwright 반드시 `headless: false` (headful 모드)  
**선호 패턴:** Sidecar  
**최우선 목표:** 비즈니스 메트릭 손쉬운 수집

---

## 1. Executive Summary

**scrapling은 현재 스택과 제약조건에 적합하지 않습니다.** Python 기반이며, headful GUI 브라우저를 사용하지 않습니다(StealthyFetcher는 headless Camoufox 사용). Bun/TypeScript 기반인 현재 코드베이스와의 통합 비용이 큽니다.

**권장하는 아키텍처는 "Sidecar 패턴"입니다:**
- **API 서버** (`apps/api`): Bun 기반, Docker 운영. 비즈니스 로직, DB, 메트릭, Job Queue 중앙 관리
- **Scraper Sidecar** (`apps/scraper-sidecar`): Bun + Playwright 기반, **호스트 머신**에서 headful 모드로 실행. 브라우저 세션 및 스크래핑 전문 담당
- **클이언트** (`apps/tui`, `apps/cli`): API 서버의 HTTP 클라이언트

이 구조는 Playwright의 headful 모드 요구사항을 **그대로 수용**하면서, API 서버를 통해 **메트릭 수집, 다중 클라이언트 지원, 백그라운드 작업 관리**를 달성합니다.

---

## 2. Scrapling 분석 결과

GitHub `D4Vinci/Scrapling` (37K+ stars, Python)를 조사한 결과입니다.

### 2.1 Scrapling의 Fetcher 종류

| Fetcher | 엔진 | headful 지원 | 특징 |
|---------|------|-------------|------|
| `Fetcher` | 순수 HTTP (curl-impersonate) | ❌ 없음 | TLS fingerprint spoofing, 가장 빠름 |
| `StealthyFetcher` | **Camoufox** (modified Firefox) | ❌ **headless only** | Anti-bot, Cloudflare Turnstile 우회 |
| `DynamicFetcher` | Playwright/Chromium | ❌ 기본 headless | Playwright 기반 동적 렌더링 |

### 2.2 headful 모드와의 괴리

- **StealthyFetcher**는 "modified Firefox with fingerprint spoofing"으로, **headless 환경**에서 동작하도록 설계됨
- 문구상 "JavaScript rendering without headless browsers"는 **HTTP-only Fetcher**를 의미하며, 실제 브라우저 렌더링이 필요한 경우 여전히 headless 브라우저 사용
- **headful GUI 모드는 공식적으로 지원되지 않음**

### 2.3 기술 스택 충돌

| 항목 | 현재 프로젝트 | Scrapling | 호환성 |
|------|------------|-----------|--------|
| 런타임 | Bun | Python | ❌ 별도 프로세스 필요 |
| 타입 시스템 | TypeScript (엄격) | Python (동적) | ❌ 타입 정의 추가 작성 필요 |
| DI/구조 | 직접 구성한 DI Container | Pythonic | ❌ 구조 불일치 |
| Playwright 버전 | 1.58.2 (playwright-extra + stealth) | patchright | ⚠️ 중복 의존성 |
| Auth 세션 | `.auth-session` (Chromium 프로필) | Camoufox 프로필 | ❌ 호환 불가 |

### 2.4 결론

> **Scrapling은 현재 프로젝트에 적합하지 않습니다.**  
> headful 모드가 필수이고, Bun/TypeScript 기반 코드베이스가 이미 Playwright + stealth 로직으로 잘 구축되어 있습니다. Scrapling 도입 시 Python 인터프리터 통합, 타입 불일치, 세션 형식 불일치 등 **기술 부채만 증가**합니다.

---

## 3. Headful Playwright Docker 베스트 프랙티스

사용자는 "API가 Docker 안에서 돌면 좋을텐데"라고 언급했으나, **headful 모드가 추가되면 Docker 운영 난이도가 기하급수적으로 상승**합니다.

### 3.1 Docker에서 headful을 돌리는 방법

Docker 컨테이너에는 디스플레이(X Server)가 없으므로 **가상 디스플레이**가 필수입니다.

```
┌─────────────────────────────────────────┐
│           Docker Container              │
│  ┌─────────┐    ┌────────────────────┐ │
│  │  Xvfb   │───►│  Chromium (headful)│ │
│  │ :99     │    │  DISPLAY=:99       │ │
│  └─────────┘    └────────────────────┘ │
│       ▲                                 │
│  ┌────┴────┐                            │
│  │ x11vnc  │──► 호스트 VNC Viewer      │
│  │ noVNC   │──► 브라우저 localhost:6080 │
│  └─────────┘                            │
└─────────────────────────────────────────┘
```

**필수 구성 요소:**
- **Xvfb**: 가상 프레임버퍼 (가짜 디스플레이)
- **x11vnc**: VNC 서버 (가상 디스플레이를 VNC로 노출)
- **noVNC**: 웹 기반 VNC 클라이언트 (브라우저로 접속)
- **tini 또는 --init**: PID 1 문제 및 좀비 프로세스 방지

### 3.2 Docker 실행 예시

```dockerfile
FROM mcr.microsoft.com/playwright:v1.58.0-noble

RUN apt-get update && apt-get install -y \
    xvfb x11vnc novnc websockify \
    && rm -rf /var/lib/apt/lists/*

ENV DISPLAY=:99
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

# Xvfb + VNC 시작 스크립트
COPY start-vnc.sh /start-vnc.sh
RUN chmod +x /start-vnc.sh

EXPOSE 6080 5900
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["/start-vnc.sh"]
```

```bash
# start-vnc.sh
Xvfb :99 -screen 0 1920x1080x24 &
x11vnc -display :99 -nopw -forever &
/usr/share/novnc/utils/novnc_proxy --vnc localhost:5900 --listen 6080 &
exec bun run src/index.ts
```

```bash
# 컨테이너 실행
 docker run -d \
  --name scraper-sidecar \
  --init \
  --ipc=host \
  --shm-size=2gb \
  -p 6080:6080 \
  -p 5900:5900 \
  -p 8787:8787 \
  -v "$PWD/.auth-session:/app/.auth-session:rw" \
  -e AUTH_SESSION_DIR=/app/.auth-session \
  scraper-sidecar:latest
```

### 3.3 headful Docker의 운영 리스크

| 리스크 | 심각도 | 설명 |
|--------|--------|------|
| **메모리** | 🔴 Critical | Xvfb + Chromium + VNC 동시 실행 시 메모리 3~4GB+ 필요 |
| **복잡도** | 🔴 Critical | Xvfb, VNC, noVNC, tini 모두 설정 및 모니터링 필요 |
| **VNC 보안** | 🟠 High | noVNC에 비밀번호 없이 노출 시 누구든지 브라우저 조작 가능 |
| **프로세스 관리** | 🟠 High | 4개 프로세스(Xvfb, VNC, noVNC, Bun) 중 하나라도 죽으면 전체 장애 |
| `--ipc=host` | 🟡 Medium | 보안 격리 수준 저하 |
| **디버깅** | 🟠 High | GUI 문제를 Docker 낶에서 재현/디버깅 어려움 |
| **Bun 호환성** | 🟠 High | Bun + Playwright + X11 파이프 조합은 검증되지 않음 |

> **판단:** headful Docker는 "가능하지만" 운영 부담이 매우 큽니다. 디버깅 시 VNC 접속, 메모리 부족으로 인한 크래시, 다중 프로세스 관리 등 **DevOps 리소스를 지속적으로 소모**합니다.

---

## 4. 권장 아키텍처: Sidecar 패턴

현재 `headless: false` 제약과 메트릭 수집 목표를 모두 만족하는 아키텍처입니다.

### 4.1 개요

```
┌─────────────────────────────────────────────────────────────────────┐
│                         호스트 머신 (Host)                           │
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │              Scraper Sidecar (apps/scraper-sidecar)          │   │
│  │  ┌─────────────────────────────────────────────────────┐    │   │
│  │  │  Bun + Playwright + playwright-extra + stealth      │    │   │
│  │  │  - headful: false (GUI 브라우저 표시)                │    │   │
│  │  │  - launchPersistentContext(.auth-session)           │    │   │
│  │  │  - SeekScraper, LinkedInScraper                     │    │   │
│  │  └─────────────────────────────────────────────────────┘    │   │
│  │                           │                                   │   │
│  │                    HTTP API (:8787)                           │   │
│  └───────────────────────────┬───────────────────────────────────┘   │
│                              │                                       │
│  ┌───────────────────────────▼───────────────────────────────────┐   │
│  │              API Server (apps/api) - Docker                    │   │
│  │  ┌─────────────────────────────────────────────────────┐       │   │
│  │  │  Bun + Elysia (또는 Hono)                            │       │   │
│  │  │  - Job Queue (BullMQ / in-memory)                   │       │   │
│  │  │  - Business Logic (DB 저장, LLM 분석, 필터링)        │       │   │
│  │  │  - Metrics (Prometheus / OpenTelemetry)             │       │   │
│  │  │  - PostgreSQL (또는 SQLite 볼륨 마운트)              │       │   │
│  │  └─────────────────────────────────────────────────────┘       │   │
│  │                           │                                    │   │
│  │                    HTTP API (:3000)                             │   │
│  └───────────────────────────┬───────────────────────────────────┘   │
│                              │                                       │
│  ┌─────────────┐  ┌──────────┴──────────┐  ┌─────────────────┐      │
│  │  apps/cli   │  │     apps/tui        │  │  Prometheus/    │      │
│  │  (meow)     │  │  (OpenTUI/React)    │  │  Grafana        │      │
│  └─────────────┘  └─────────────────────┘  └─────────────────┘      │
└─────────────────────────────────────────────────────────────────────┘
```

### 4.2 왜 Sidecar인가?

현재 코드를 보면 `BrowserService`가 `playwright-core`의 `BrowserContext`와 `Page`를 직접 소유하고, `ScraperService`가 이를 통해 스크래핑을 수행합니다. 이 브라우저 상태를 API 서버로부터 **물리적으로 분리**하면 다음 이점이 생깁니다.

| 이점 | 설명 |
|------|------|
| **headful 자유도** | Sidecar는 호스트 머신에서 직접 Chrome GUI를 띄움. Xvfb/VNC 불필요 |
| **메트릭 집중** | API 서버가 모든 비즈니스 이벤트의 중심. Sidecar는 스크래핑 전문 메트릭만 담당 |
| **장애 격리** | Chrome이 죽어도 API 서버는 살아있음. Job Queue에서 재시도 가능 |
| **인증 상태 보존** | `.auth-session`을 호스트 파일 시스템 그대로 사용. 볼륨 마운트/권한 문제 없음 |
| **클라이언트 단순화** | CLI/TUI는 HTTP 클라이언트만 구현. Playwright 의존성 제거 가능 |

### 4.3 기존 코드와의 매핑

```
기존 구조                          새 Sidecar 구조
─────────────────────────────────────────────────────────────────
packages/core/src/browser          apps/scraper-sidecar/src/browser
  └─ createBrowserContext()          └─ 그대로 유지 (headless: false)

packages/core/src/scrapers         apps/scraper-sidecar/src/scrapers
  └─ BaseScraper                     └─ 그대로 유지
  └─ SeekScraper                     └─ 그대로 유지
  └─ LinkedInScraper                 └─ 그대로 유지

packages/core/src/services         apps/scraper-sidecar/src
  └─ BrowserService                  └─ BrowserService (그대로)
  └─ ScraperService.scrapeWithSession └─ HTTP handler로 노출
                                     └─ ScraperService (간소화)

packages/core/src/services         apps/api/src/services
  └─ ScraperService (오케스트레이션)  └─ ScraperClient (HTTP 호출)
  └─ JobProcessor                    └─ 그대로 유지
  └─ JobService                      └─ 그대로 유지
  └─ 모든 Repository                  └─ 그대로 유지

packages/core/src/db               apps/api/src/db
  └─ bun:sqlite                      └─ PostgreSQL 권장 (또는 SQLite 유지)
```

---

## 5. Sidecar ↔ API 인터페이스 명세

### 5.1 Scraper Sidecar API (`apps/scraper-sidecar`)

Sidecar는 Bun HTTP 서버(또는 Elysia)로 구현합니다. 인증은 단순 shared secret으로 충분합니다.

```typescript
// POST /health
interface HealthResponse {
  status: "ok" | "degraded" | "unavailable";
  browser: {
    initialized: boolean;
    pages: number;
    contextActive: boolean;
  };
  uptime: number;
}

// POST /scrape
interface ScrapeRequest {
  platform: "seek" | "linkedin";
  url: string;
  maxPages?: number;
  requestId: string; // OpenTelemetry trace 연동
}

interface ScrapeResponse {
  requestId: string;
  platform: string;
  url: string;
  jobs: Array<{
    posting_id: string;
    platform: string;
    company_name: string | null;
    position: string;
    url: string;
  }>;
  totalPagesVisited: number;
  errors: string[];
  metrics: {
    startedAt: string;
    endedAt: string;
    durationMs: number;
    loginCheckMs: number;
    scrapeMs: number;
    retryCount: number;
  };
}

// POST /job/detail
interface JobDetailRequest {
  platform: "seek" | "linkedin";
  postingId: string;
  requestId: string;
}

interface JobDetailResponse {
  requestId: string;
  postingId: string;
  detail: string | null;
  error?: string;
  metrics: {
    durationMs: number;
  };
}

// POST /login/check
interface LoginCheckRequest {
  platform: "seek" | "linkedin";
}

interface LoginCheckResponse {
  platform: string;
  isLoggedIn: boolean;
  username?: string;
  checkedAt: string;
}

// GET /metrics
// Prometheus exposition format
# HELP scraper_browser_pages_total Current number of open pages
# TYPE scraper_browser_pages_total gauge
scraper_browser_pages_total 2

# HELP scraper_request_duration_seconds Scrape request duration
# TYPE scraper_request_duration_seconds histogram
scraper_request_duration_seconds_bucket{platform="seek",le="10"} 5
```

### 5.2 API Server 내부 구조 (`apps/api`)

API 서버는 기존 `JobSeekerCore`의 비즈니스 로직을 그대로 이어받되, `ScraperService` 대신 `ScraperClient`를 주입합니다.

```typescript
// apps/api/src/clients/scraper.client.ts
export class ScraperClient {
  constructor(private sidecarBaseUrl: string, private apiSecret: string) {}

  async scrape(request: ScrapeRequest): Promise<ScrapeResponse> {
    const res = await fetch(`${this.sidecarBaseUrl}/scrape`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Secret": this.apiSecret,
      },
      body: JSON.stringify(request),
    });
    return res.json();
  }

  // ... job/detail, login/check, health
}
```

```typescript
// apps/api/src/services/scraper-orchestrator.service.ts
export class ScraperOrchestratorService {
  private logger = createLogger("ScraperOrchestrator");

  constructor(
    private scraperClient: ScraperClient,
    private jobRepo: JobRepository,
    private searchUrlRepo: SearchUrlRepository,
    private jobProcessor: JobProcessor,
    private metrics: MetricsService, // ★ 메트릭 서비스
  ) {}

  async scrapeById(searchUrlId: number): Promise<ScrapeResult> {
    const searchUrl = await this.searchUrlRepo.getSearchUrlById(searchUrlId);
    if (!searchUrl) throw new Error("Search URL not found");

    // ★ 메트릭: 시작
    const startTime = Date.now();
    this.metrics.increment("scrape.started", { platform: searchUrl.platform });

    try {
      const result = await this.scraperClient.scrape({
        platform: searchUrl.platform as Platform,
        url: searchUrl.url,
        requestId: crypto.randomUUID(),
      });

      // ★ 메트릭: 성공
      this.metrics.timing("scrape.duration", Date.now() - startTime, {
        platform: searchUrl.platform,
      });
      this.metrics.gauge("scrape.jobs.found", result.jobs.length, {
        platform: searchUrl.platform,
      });

      // DB 저장, LLM 분석, 중복 필터링 (기존 로직 그대로)
      const savedCount = await this.processAndSaveJobs(result, searchUrlId);

      return {
        searchUrlId,
        totalFound: result.jobs.length,
        newJobsCount: result.jobs.length, // 필터링 후 실제 값
        savedCount,
        errors: result.errors,
      };
    } catch (error) {
      // ★ 메트릭: 실패
      this.metrics.increment("scrape.failed", {
        platform: searchUrl.platform,
        errorType: error instanceof Error ? error.name : "unknown",
      });
      throw error;
    }
  }
}
```

---

## 6. 비즈니스 메트릭 수집 전략

메트릭 수집이 최우선 목표이므로, **OpenTelemetry + Prometheus** 조합을 권장합니다. Bun 환경에서 가벼운 구현이 가능합니다.

### 6.1 수집할 메트릭 카테고리

#### A. 스크래핑 메트릭 (Scraper Sidecar)

| 메트릭명 | 타입 | 설명 |
|----------|------|------|
| `scraper_requests_total` | Counter | 플랫폼별 총 요청 수 |
| `scraper_request_duration_seconds` | Histogram | 스크래핑 소요 시간 |
| `scraper_jobs_found_total` | Counter | 발견된 총 공고 수 |
| `scraper_errors_total` | Counter | 에러 유형별 카운트 (timeout, navigation, login) |
| `scraper_browser_pages` | Gauge | 현재 열린 브라우저 페이지 수 |
| `scraper_browser_context_active` | Gauge | 브라우저 컨텍스트 활성화 여부 (0/1) |
| `scraper_retry_total` | Counter | 재시도 발생 횟수 |

#### B. 비즈니스 메트릭 (API Server)

| 메트릭명 | 타입 | 설명 |
|----------|------|------|
| `api_jobs_saved_total` | Counter | DB에 저장된 신규 공고 수 |
| `api_jobs_filtered_total` | Counter | 중복/제외 회사로 필터링된 수 |
| `api_llm_requests_total` | Counter | LLM 분석 요청 수 |
| `api_llm_request_duration_seconds` | Histogram | LLM 응답 소요 시간 |
| `api_llm_tokens_total` | Counter | 사용된 토큰 수 (input/output) |
| `api_queue_jobs_pending` | Gauge | 대기 중인 Job Queue 길이 |
| `api_queue_jobs_processing` | Gauge | 처리 중인 Job 수 |
| `api_applications_created_total` | Counter | 생성된 지원 내역 수 |
| `api_cv_generated_total` | Counter | 생성된 CV 수 |

#### C. 시스템 메트릭 (양쪽 모두)

| 메트릭명 | 타입 | 설명 |
|----------|------|------|
| `process_cpu_seconds_total` | Counter | CPU 사용 시간 |
| `process_resident_memory_bytes` | Gauge | 메모리 사용량 |
| `http_requests_total` | Counter | HTTP 요청 수 (경로, 상태코드별) |
| `http_request_duration_seconds` | Histogram | HTTP 응답 시간 |

### 6.2 메트릭 노출 및 수집 파이프라인

```
┌──────────────────────┐         ┌──────────────────────┐
│  Scraper Sidecar     │         │     API Server       │
│  (:8787/metrics)     │         │    (:3000/metrics)   │
└──────────┬───────────┘         └──────────┬───────────┘
           │                                │
           └──────────────┬─────────────────┘
                          ▼
               ┌──────────────────────┐
               │     Prometheus       │
               │   (스크랩 + 저장)     │
               └──────────┬───────────┘
                          ▼
               ┌──────────────────────┐
               │      Grafana         │
               │   (시각화/알림)       │
               └──────────────────────┘
```

**Bun용 Prometheus 클라이언트 예시:**

```typescript
// packages/core/src/metrics/prometheus.ts
// 또는 apps/api/src/metrics/

class PrometheusMetrics {
  private counters = new Map<string, number>();
  private histograms = new Map<string, number[]>();
  private gauges = new Map<string, number>();

  increment(name: string, labels: Record<string, string> = {}, value = 1) {
    const key = this.key(name, labels);
    this.counters.set(key, (this.counters.get(key) || 0) + value);
  }

  gauge(name: string, value: number, labels: Record<string, string> = {}) {
    const key = this.key(name, labels);
    this.gauges.set(key, value);
  }

  timing(name: string, ms: number, labels: Record<string, string> = {}) {
    const key = this.key(name, labels);
    if (!this.histograms.has(key)) this.histograms.set(key, []);
    this.histograms.get(key)!.push(ms / 1000);
  }

  expose(): string {
    // Prometheus exposition format 생성
    let out = "";
    for (const [key, value] of this.counters) {
      out += `${key} ${value}\n`;
    }
    for (const [key, value] of this.gauges) {
      out += `${key} ${value}\n`;
    }
    return out;
  }

  private key(name: string, labels: Record<string, string>): string {
    const labelStr = Object.entries(labels)
      .map(([k, v]) => `${k}="${v}"`)
      .join(",");
    return labelStr ? `${name}{${labelStr}}` : name;
  }
}
```

> **참고:** `prom-client`는 Node.js 전용이므로 Bun에서 정상 동작하지 않을 수 있습니다. 위와 같은 경량 직접 구현 또는 `opentelemetry-js`의 Bun 호환성을 확인 후 사용하세요.

### 6.3 Grafana 대시보드 예시

**"Scraping Overview" 대시보드:**
- Row 1: 시간대별 스크래핑 요청 수 (성공/실패)
- Row 2: 플랫폼별 평균 소요 시간 (Seek vs LinkedIn)
- Row 3: 발견된 공고 수 vs 저장된 공고 수
- Row 4: 브라우저 메모리 사용량 추이
- Row 5: 에러 유형 파이 차트 (timeout, login, navigation, etc.)

**"Business KPI" 대시보드:**
- Row 1: 일별 신규 저장 공고 수
- Row 2: LLM 분석 성공률 및 평균 응답 시간
- Row 3: 제외 회사 필터링 비율
- Row 4: 생성된 CV 수 및 평균 생성 시간

---

## 7. 배포 옵션: 호스트 Sidecar vs VNC Docker Sidecar

사용자가 언급한 Docker 운영 의도를 고려하여 두 가지 방안을 제시합니다.

### 7.1 방안 A: 호스트 Sidecar (강력 권장)

**구성:**
- Scraper Sidecar를 호스트 머신의 Bun 프로세스로 실행 (`bun run apps/scraper-sidecar/src/index.ts`)
- API 서버만 Docker 컨테이너로 실행
- 둘 사이는 `host.docker.internal:8787` (또는 Linux에서 `172.17.0.1:8787`)로 통신

**장점:**
- headful Chrome이 **호스트의 실제 GUI**에서 표시됨 (Xvfb/VNC 불필요)
- `.auth-session`을 파일 경로 그대로 사용 (마운트/권한 문제 없음)
- 메모리 효율적 (Xvfb, VNC 프로세스 없음)
- 디버깅 용이 (Chrome 창을 직접 볼 수 있음)
- 현재 코드베이스와 **99% 동일한 실행 환경**

**단점:**
- 호스트 머신에 Bun + Playwright 의존성 유지 필요
- Sidecar 프로세스 관리 필요 (PM2, systemd, 또는 Docker Compose의 `host` 네트워크)

**docker-compose.yml 예시:**

```yaml
version: "3.8"

services:
  api:
    build:
      context: .
      dockerfile: apps/api/Dockerfile
    ports:
      - "3000:3000"
    environment:
      - SCRAPER_SIDECAR_URL=http://host.docker.internal:8787
      - API_SECRET=${API_SECRET}
      - DATABASE_URL=postgresql://user:pass@db:5432/jobseeker
    depends_on:
      - db
      - redis
    extra_hosts:
      - "host.docker.internal:host-gateway"

  db:
    image: postgres:16-alpine
    volumes:
      - postgres_data:/var/lib/postgresql/data
    environment:
      - POSTGRES_DB=jobseeker
      - POSTGRES_USER=user
      - POSTGRES_PASSWORD=pass

  redis:
    image: redis:7-alpine
    volumes:
      - redis_data:/data

  prometheus:
    image: prom/prometheus:latest
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml
      - prometheus_data:/prometheus
    ports:
      - "9090:9090"

  grafana:
    image: grafana/grafana:latest
    volumes:
      - grafana_data:/var/lib/grafana
      - ./grafana/dashboards:/etc/grafana/provisioning/dashboards
    ports:
      - "3001:3000"

volumes:
  postgres_data:
  redis_data:
  prometheus_data:
  grafana_data:
```

**Sidecar 실행 (호스트에서):**

```bash
# .env
PORT=8787
API_SECRET=your-secret-here
AUTH_SESSION_DIR=./.auth-session
HEADLESS=false

# 실행
bun run apps/scraper-sidecar/src/index.ts
```

### 7.2 방안 B: VNC Docker Sidecar (Docker 순수주의자용)

**구성:**
- Scraper Sidecar도 Docker 컨테이너로 실행
- Xvfb + x11vnc + noVNC 포함
- `.auth-session` 볼륨 마운트

**장점:**
- 모든 것이 Docker 컨테이너로 관리됨
- VNC를 통해 브라우저 GUI를 원격으로 확인 가능 (`localhost:6080`)

**단점:**
- 3.3장의 모든 리스크 그대로 적용 (메모리, 복잡도, 보안)
- Bun + Playwright + X11 환경 검증되지 않음
- `.auth-session` 볼륨 마운트 시 Chromium 프로필 Lock 문제 가능성
- **headful의 장점(디버깅 용이성)이 VNC 복잡도로 상쇄됨**

> **판단:** 현재 프로젝트의 "수동 인증(`.auth-session`)" 및 "headful 디버깅" 특성상 **방안 A(호스트 Sidecar)가 압도적으로 유리**합니다.

---

## 8. 데이터 흐름 및 마이그레이션 계획

### 8.1 스크래핑 요청 흐름 (Sidecar 분리 후)

```
[CLI/TUI] ──HTTP──► [API Server]
                         │
                         ▼
              ┌─────────────────────┐
              │  1. SearchUrl 조회   │
              │  2. Metrics: scrape.started
              │  3. Job Queue 등록   │
              └──────────┬──────────┘
                         │
                         ▼
              ┌─────────────────────┐
              │  Queue Worker        │
              │  - dequeue job       │
              │  - call Sidecar      │
              └──────────┬──────────┘
                         │ HTTP
                         ▼
              ┌─────────────────────┐
              │  [Scraper Sidecar]   │
              │  - ensureBrowser()   │
              │  - ensureLoggedIn()  │
              │  - scrapeSearchResults()
              │  - return raw jobs   │
              └──────────┬──────────┘
                         │ HTTP (JSON)
                         ▼
              ┌─────────────────────┐
              │  [API Server]        │
              │  4. Metrics: scrape.duration
              │  5. LLM 분석 (JobProcessor)
              │  6. DB 저장 (JobRepository)
              │  7. Metrics: jobs.saved
              └─────────────────────┘
```

### 8.2 마이그레이션 단계

**Step 0: 준비**
- `apps/scraper-sidecar` 신설
- `packages/core`에서 scraper/browser 관련 코드를 `apps/scraper-sidecar`로 이동
- `apps/api` 신설 (Elysia 권장)

**Step 1: Sidecar 추출 (1~2일)**
- `BrowserService`, `BaseScraper`, `SeekScraper`, `LinkedInScraper`를 Sidecar로 이동
- Sidecar에 HTTP API 래퍼 작성 (`/scrape`, `/job/detail`, `/login/check`, `/health`)
- `.auth-session` 경로를 환경변수로 주입받도록 수정

**Step 2: API 서버 비즈니스 로직 이관 (2~3일)**
- `ScraperService`를 `ScraperOrchestratorService`로 재작성 (HTTP Client 기반)
- `JobProcessor`, `JobService`, 모든 Repository를 API 서버로 이동
- DB를 PostgreSQL로 마이그레이션 (권장) 또는 SQLite 볼륨 마운트

**Step 3: 메트릭 도입 (1~2일)**
- `packages/core`에 경량 MetricsService 구현
- API 서버와 Sidecar 각각 `/metrics` 엔드포인트 노출
- Prometheus + Grafana Docker Compose 추가

**Step 4: 클라이언트 마이그레이션 (1~2일)**
- `apps/cli`: `JobSeekerCore` 직접 호출 → `fetch()` 기반 API 클라이언트로 교체
- `apps/tui`: 동일하게 API 클라이언트로 교체
- `packages/core`에서 API Client SDK만 남기고, Playwright/browser 의존성 제거

**Step 5: 운영 검증**
- headful Chrome이 호스트에서 정상 표시되는지 확인
- 메트릭이 Prometheus/Grafana에 정상 수집되는지 확인
- CLI/TUI가 API 서버를 통해 정상 동작하는지 확인

---

## 9. 최종 권장사항

### 9.1 핵심 결정사항

| 항목 | 결정 | 근거 |
|------|------|------|
| **Scrapling 사용** | ❌ **사용하지 않음** | headful 미지원, Python/Bun 충돌, 기존 스택 대체 불필요 |
| **Playwright 위치** | 🟢 **호스트 Sidecar** | headful 모드의 자연스러운 실행, `.auth-session` 직접 접근, 운영 단순 |
| **API 서버 위치** | 🟢 **Docker** | Bun 기반 가벼운 컨테이너, 메트릭/큐 중앙 관리, 다중 클라이언트 지원 |
| **DB** | 🟡 **PostgreSQL 권장** | API 서버 분리 시 동시 접근 필수. SQLite는 볼륨 마운트로 임시 가능 |
| **메트릭** | 🟢 **Prometheus + Grafana** | 업계 표준, Bun 환경에서도 경량 구현 가능 |
| **Job Queue** | 🟢 **BullMQ (Redis)** | 장시간 스크래핑 안정화, 재시도, 동시성 제어 |

### 9.2 아키텍처 다이어그램 (최종)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                                사용자 머신                                   │
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                    apps/scraper-sidecar (호스트)                      │   │
│  │  ┌─────────────────────────────────────────────────────────────┐   │   │
│  │  │  Bun                                                          │   │   │
│  │  │  ├─ BrowserService (launchPersistentContext, headful)       │   │   │
│  │  │  ├─ SeekScraper                                             │   │   │
│  │  │  ├─ LinkedInScraper                                         │   │   │
│  │  │  └─ HTTP Server (:8787)                                     │   │   │
│  │  └─────────────────────────────────────────────────────────────┘   │   │
│  │                           │                                        │   │
│  │                    .auth-session (로컬 파일)                        │   │
│  │                    Chrome GUI (실제 화면 표시)                      │   │
│  └───────────────────────────┬────────────────────────────────────────┘   │
│                              │ HTTP                                        │
│  ┌───────────────────────────▼────────────────────────────────────────┐   │
│  │              apps/api (Docker - Bun + Elysia)                       │   │
│  │  ├─ ScraperOrchestratorService (Sidecar HTTP 호출)                 │   │
│  │  ├─ JobProcessor (LLM 분석)                                        │   │
│  │  ├─ Repository Layer (PostgreSQL via Drizzle)                     │   │
│  │  ├─ Job Queue (BullMQ + Redis)                                    │   │
│  │  ├─ MetricsService (Prometheus format)                            │   │
│  │  └─ HTTP API (:3000)                                              │   │
│  └───────────────────────────┬────────────────────────────────────────┘   │
│                              │ HTTP                                        │
│  ┌─────────────┐  ┌──────────┴──────────┐  ┌─────────────────────────┐   │
│  │  apps/cli   │  │     apps/tui        │  │  Prometheus + Grafana   │   │
│  └─────────────┘  └─────────────────────┘  └─────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 9.3 기대 효과

1. **메트릭 가시성:** 스크래핑 성공률, LLM 분석 시간, 저장된 공고 수 등 모든 비즈니스 지표를 Grafana에서 실시간 확인
2. **장애 격리:** Chrome 크래시가 전체 시스템을 멈추지 않음. Queue에서 자동 재시도
3. **클라이언트 확장:** TUI/CLI 외에 Web UI, 모바일 앱 등 추가 클라이언트가 쉽게 연동 가능
4. **운영 안정성:** headful Chrome은 호스트에서 안정적으로 실행, API는 Docker에서 가볍게 실행
5. **스케줄링 가능:** API 서버의 Queue 기반 구조로 cron 없이도 주기적 스크래핑 관리 가능

---

**참고 자료:**
- Scrapling GitHub: https://github.com/D4Vinci/Scrapling
- Playwright Docker headful: https://github.com/microsoft/playwright/issues/2728
- Xvfb + VNC + Playwright: https://francomorero.substack.com/p/headful-scraping-with-playwright
- Microsoft Sidecar Pattern: https://learn.microsoft.com/en-us/azure/architecture/patterns/sidecar
