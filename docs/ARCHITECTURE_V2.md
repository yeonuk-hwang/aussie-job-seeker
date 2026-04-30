# Architecture V2: Go API + Bun Scraper + LGTM

## 1. Executive Summary

현재 Bun 모노레포(packages/core + apps/cli + apps/tui)를 **Go 기반 API 서버 + CLI + TUI**로 재설계한다.
Playwright 스크래핑은 기존 Bun+TypeScript 코드를 재활용하여 **subprocess**로 실행한다.
Observability는 **LGTM 스택**(Loki, Grafana, Tempo, Mimir)을 Docker Compose로 구성하고,
Go 앱에서 **OpenTelemetry SDK**로 메트릭/로그/트레이스를 OTel Collector에 전송한다.

### 핵심 원칙

- **Go 단일 바이너리**: API 서버, CLI, TUI가 하나의 바이너리에 서브커맨드로 포함
- **Scraper는 Bun subprocess**: stealth plugin 유지, Go API가 필요 시에만 `exec.Command`로 실행
- **SQLite 유지**: 1인 사용자 도구에 PostgreSQL은 과도. Go에서 SQLite 직접 사용
- **Docker는 LGTM만**: Go 앱은 호스트에서 실행. Docker에는 Observability 인프라만
- **Option A**: Scraper는 DB에 접근하지 않음. raw 데이터만 stdout JSON으로 반환

---

## 2. Current Architecture (As-Is)

```
apps/cli (meow)  ──┐
                   ├──  import @aussie-job-seeker/core  ──  bun:sqlite
apps/tui (opentui) ┘                                       .auth-session
                        packages/core 내부:
                        - BrowserService (Playwright + stealth)
                        - ScraperService (orchestration)
                        - JobProcessor (fetch detail + LLM + save)
                        - JobService, SearchUrlService, ...
                        - Logger (transport pattern)
                        - CVGenerator (Claude CLI + rendercv)
```

**문제점:**
- CLI/TUI가 core를 직접 import하여 모든 의존성(Playwright 포함)을 가져감
- 로깅 주체가 분산됨 (CLI 프로세스, TUI 프로세스 각각)
- 메트릭 수집 불가 (프로세스 종료 시 소실)
- Playwright가 core에 강결합

---

## 3. Target Architecture (To-Be)

```
                         Host Machine
 ................................................................
 :                                                              :
 :  Single Go Binary: job-seeker                                :
 :  ┌────────────────────────────────────────────────────────┐  :
 :  │  job-seeker serve  (systemd user service, long-lived)  │  :
 :  │                                                        │  :
 :  │  ┌──────────────────────────────────────────────────┐  │  :
 :  │  │  HTTP API (:3000)                                │  │  :
 :  │  │  - /api/jobs/*          Job CRUD + queries       │  │  :
 :  │  │  - /api/urls/*          Search URL management    │  │  :
 :  │  │  - /api/scrape          Trigger scraping         │  │  :
 :  │  │  - /api/cv/*            CV generation + status   │  │  :
 :  │  │  - /api/excluded/*      Company exclusions       │  │  :
 :  │  │  - /api/applications/*  Application tracking     │  │  :
 :  │  │  - /api/stats/*         Business statistics      │  │  :
 :  │  │  - /api/tasks/*         Async task status        │  │  :
 :  │  └──────────────────────────────────────────────────┘  │  :
 :  │                                                        │  :
 :  │  Internal Services:                                    │  :
 :  │  ├─ ScrapeService    mutex + exec("bun scraper/...")   │  :
 :  │  ├─ LLMService       Google AI Go SDK                  │  :
 :  │  ├─ CVService        exec("uvx rendercv ...")          │  :
 :  │  ├─ TaskManager      goroutine pool + status tracking  │  :
 :  │  ├─ Repository       SQLite via sqlc                   │  :
 :  │  └─ OTel SDK         → Collector (gRPC :4317)          │  :
 :  └────────────────────────────────────────────────────────┘  :
 :                                                              :
 :  ┌──────────────┐  ┌──────────────┐                         :
 :  │ job-seeker   │  │ job-seeker   │   HTTP → localhost:3000  :
 :  │ tui          │  │ list/scrape  │                          :
 :  │ (bubbletea)  │  │ (cobra CLI)  │                          :
 :  └──────────────┘  └──────────────┘                         :
 :                                                              :
 :  Scraper (Bun subprocess, on-demand only):                   :
 :  ┌────────────────────────────────────────────────────────┐  :
 :  │  bun run scraper/index.ts                              │  :
 :  │  - playwright-extra + stealth plugin                   │  :
 :  │  - headful browser + .auth-session                     │  :
 :  │  - stdout: JSON result                                 │  :
 :  │  - stderr: diagnostic logs                             │  :
 :  │  - exits after completion (no persistent process)      │  :
 :  └────────────────────────────────────────────────────────┘  :
 :                                                              :
 :  Local Files:                                                :
 :  ├─ ~/.local/share/job-seeker/jobs.sqlite                   :
 :  ├─ ~/.local/share/job-seeker/auth-session/                 :
 :  └─ ~/.local/share/job-seeker/cv/                           :
 :..............................................................:

                      Docker Compose (LGTM only)
 ┌──────────────────────────────────────────────────────────────┐
 │                                                              │
 │  OTel Collector (:4317 gRPC, :4318 HTTP)                    │
 │  ├─→ Mimir   (:9009)  metrics storage                      │
 │  ├─→ Loki    (:3100)  log storage                           │
 │  └─→ Tempo   (:4317)  trace storage                        │
 │                                                              │
 │  Grafana (:3001)                                            │
 │  ├─ Datasource: Mimir  (metrics)                            │
 │  ├─ Datasource: Loki   (logs)                               │
 │  ├─ Datasource: Tempo  (traces)                             │
 │  └─ Datasource: Infinity → localhost:3000/api/stats/*       │
 │                                                              │
 └──────────────────────────────────────────────────────────────┘
```

---

## 4. Go Binary Structure

하나의 Go 바이너리, 여러 서브커맨드:

```
job-seeker
├── serve                      # API 서버 (장기 실행)
├── tui                        # TUI 클라이언트 (bubbletea)
├── list [--query <name>]      # 잡 목록 출력
├── scrape [id...]             # 스크래핑 트리거 (API 경유)
├── urls list|add|toggle|delete # Search URL 관리
├── apply <id> [--status X]    # 지원 상태 변경
├── cv generate <id> [--theme] # CV 생성
├── stats                      # 통계 출력
└── scrape-worker              # (hidden) subprocess용 — 미사용, Bun이 대체
```

### 디렉토리 구조

```
job-seeker-go/                     # 새로운 Go 프로젝트 (별도 repo)
├── cmd/
│   └── job-seeker/
│       └── main.go                # cobra root command
├── internal/
│   ├── server/                    # HTTP API 서버
│   │   ├── server.go              # chi router setup + middleware
│   │   ├── handler_jobs.go        # /api/jobs/* handlers
│   │   ├── handler_urls.go        # /api/urls/* handlers
│   │   ├── handler_scrape.go      # /api/scrape handler
│   │   ├── handler_cv.go          # /api/cv/* handlers
│   │   ├── handler_applications.go
│   │   ├── handler_excluded.go
│   │   ├── handler_stats.go       # /api/stats/* handlers
│   │   ├── handler_tasks.go       # /api/tasks/* handlers
│   │   └── middleware.go          # logging, otel, recovery
│   ├── domain/                    # 도메인 모델
│   │   ├── job.go
│   │   ├── search_url.go
│   │   ├── application.go
│   │   ├── excluded_company.go
│   │   └── stats.go
│   ├── repository/                # 데이터 접근 (sqlc generated + custom)
│   │   ├── db.go                  # sqlc DB interface
│   │   ├── models.go              # sqlc generated models
│   │   ├── queries.sql.go         # sqlc generated query functions
│   │   ├── job_repo.go
│   │   ├── url_repo.go
│   │   ├── application_repo.go
│   │   └── excluded_repo.go
│   ├── service/                   # 비즈니스 로직
│   │   ├── job_service.go
│   │   ├── url_service.go
│   │   ├── scrape_service.go      # subprocess 관리 + mutex
│   │   ├── llm_service.go         # Google AI SDK
│   │   ├── cv_service.go          # rendercv subprocess
│   │   ├── application_service.go
│   │   ├── excluded_service.go
│   │   ├── stats_service.go       # DB 집계 쿼리
│   │   └── task_manager.go        # 비동기 작업 관리
│   ├── scraper/                   # scraper subprocess 인터페이스
│   │   ├── client.go              # exec.Command wrapper
│   │   └── types.go               # ScraperResult, JobDetail 등
│   ├── otel/                      # OpenTelemetry 초기화
│   │   └── setup.go
│   ├── tui/                       # bubbletea TUI
│   │   ├── app.go                 # main model
│   │   ├── tabs.go                # tab management
│   │   ├── job_list.go            # job list view
│   │   ├── url_list.go            # search url view
│   │   ├── applied_list.go        # applied jobs view
│   │   ├── preview.go             # job preview pane
│   │   ├── status_modal.go        # application status modal
│   │   ├── cv_batch.go            # CV batch generation view
│   │   ├── search.go              # fuzzy search
│   │   ├── styles.go              # lipgloss styles
│   │   └── keys.go                # keybinding definitions
│   └── cli/                       # cobra CLI commands
│       ├── serve.go
│       ├── list.go
│       ├── scrape.go
│       ├── urls.go
│       ├── apply.go
│       ├── cv.go
│       ├── stats.go
│       └── tui.go
├── scraper/                       # Bun+TS scraper (기존 코드 재활용)
│   ├── index.ts                   # CLI 진입점
│   ├── package.json
│   ├── scrapers/
│   │   ├── base-scraper.ts
│   │   ├── seek-scraper.ts
│   │   └── linkedin-scraper.ts
│   └── browser.ts                 # createBrowserContext
├── sql/
│   ├── schema.sql                 # DDL
│   ├── queries/                   # sqlc query files
│   │   ├── jobs.sql
│   │   ├── search_urls.sql
│   │   ├── applications.sql
│   │   ├── excluded_companies.sql
│   │   └── stats.sql
│   └── migrations/                # 마이그레이션 파일
├── deploy/
│   ├── docker-compose.yml         # LGTM stack
│   ├── otel-collector-config.yaml
│   ├── prometheus.yml             # (Mimir 대신 Prometheus 사용시 fallback)
│   └── grafana/
│       ├── provisioning/
│       │   ├── datasources.yaml
│       │   └── dashboards.yaml
│       └── dashboards/
│           ├── operations.json
│           └── business.json
├── sqlc.yaml                      # sqlc 설정
├── go.mod
├── go.sum
├── Makefile
└── README.md
```

---

## 5. Data Model

### 5.1 SQLite Schema (Go에서 재구현)

현재 Drizzle ORM 스키마를 그대로 반영한 SQL DDL:

```sql
-- sql/schema.sql

CREATE TABLE IF NOT EXISTS jobs (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    posting_id      TEXT    NOT NULL,
    platform        TEXT    NOT NULL CHECK (platform IN ('seek', 'linkedin')),
    company_name    TEXT,
    position        TEXT    NOT NULL,
    url             TEXT    NOT NULL,
    raw_detail      TEXT,

    -- LLM analysis
    company_summary      TEXT,
    position_summary     TEXT,
    requirements_summary TEXT,
    tech_stack           TEXT,     -- JSON array: '["React","Go"]'
    location_suburb      TEXT,
    location_city        TEXT,
    work_type            TEXT CHECK (work_type IN ('FULL_TIME','PART_TIME','CONTRACT','CASUAL')),
    work_model           TEXT CHECK (work_model IN ('ON_SITE','HYBRID','FULLY_REMOTE')),
    posted_at            TEXT,     -- YYYY-MM-DD

    -- filtering
    is_filtered          INTEGER NOT NULL DEFAULT 0,
    filter_category      TEXT CHECK (filter_category IN (
        'CITIZENSHIP_OR_PR','REQUIRES_WORKING_RIGHTS',
        'SECURITY_CLEARANCE','LOCATION_MODEL','NON_SOFTWARE_ENGINEERING'
    )),
    filter_explanation   TEXT,

    -- timestamps
    analyzed_at TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at  TEXT NOT NULL DEFAULT (datetime('now')),

    UNIQUE (platform, posting_id)
);

CREATE TABLE IF NOT EXISTS search_urls (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    url        TEXT    NOT NULL UNIQUE,
    title      TEXT,
    platform   TEXT    NOT NULL CHECK (platform IN ('seek', 'linkedin')),
    enabled    INTEGER NOT NULL DEFAULT 1,
    created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS job_search_urls (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id        INTEGER NOT NULL REFERENCES jobs(id),
    search_url_id INTEGER NOT NULL REFERENCES search_urls(id),
    created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
    UNIQUE (job_id, search_url_id)
);

CREATE TABLE IF NOT EXISTS excluded_companies (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    company_name TEXT    NOT NULL UNIQUE,
    excluded_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS application_statuses (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    name         TEXT    NOT NULL UNIQUE,
    display_name TEXT    NOT NULL,
    color        TEXT,
    created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS job_applications (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id     INTEGER NOT NULL REFERENCES jobs(id),
    status     TEXT    NOT NULL,
    notes      TEXT,
    changed_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_jobs_platform ON jobs(platform);
CREATE INDEX IF NOT EXISTS idx_jobs_is_filtered ON jobs(is_filtered);
CREATE INDEX IF NOT EXISTS idx_jobs_created_at ON jobs(created_at);
CREATE INDEX IF NOT EXISTS idx_job_applications_job_id ON job_applications(job_id);
CREATE INDEX IF NOT EXISTS idx_job_applications_status ON job_applications(status);
```

### 5.2 Go Domain Models

```go
// internal/domain/job.go

type Platform string
const (
    PlatformSeek     Platform = "seek"
    PlatformLinkedIn Platform = "linkedin"
)

type WorkType string
const (
    WorkTypeFullTime WorkType = "FULL_TIME"
    WorkTypePartTime WorkType = "PART_TIME"
    WorkTypeContract WorkType = "CONTRACT"
    WorkTypeCasual   WorkType = "CASUAL"
)

type WorkModel string
const (
    WorkModelOnSite     WorkModel = "ON_SITE"
    WorkModelHybrid     WorkModel = "HYBRID"
    WorkModelFullRemote WorkModel = "FULLY_REMOTE"
)

type FilterCategory string
const (
    FilterCitizenship    FilterCategory = "CITIZENSHIP_OR_PR"
    FilterWorkingRights  FilterCategory = "REQUIRES_WORKING_RIGHTS"
    FilterSecurity       FilterCategory = "SECURITY_CLEARANCE"
    FilterLocation       FilterCategory = "LOCATION_MODEL"
    FilterNonSWE         FilterCategory = "NON_SOFTWARE_ENGINEERING"
)

type Job struct {
    ID                  int64           `json:"id"`
    PostingID           string          `json:"postingId"`
    Platform            Platform        `json:"platform"`
    CompanyName         *string         `json:"companyName"`
    Position            string          `json:"position"`
    URL                 string          `json:"url"`
    RawDetail           *string         `json:"rawDetail,omitempty"`
    CompanySummary      *string         `json:"companySummary"`
    PositionSummary     *string         `json:"positionSummary"`
    RequirementsSummary *string         `json:"requirementsSummary"`
    TechStack           []string        `json:"techStack"`
    LocationSuburb      *string         `json:"locationSuburb"`
    LocationCity        *string         `json:"locationCity"`
    WorkType            *WorkType       `json:"workType"`
    WorkModel           *WorkModel      `json:"workModel"`
    PostedAt            *string         `json:"postedAt"`
    IsFiltered          bool            `json:"isFiltered"`
    FilterCategory      *FilterCategory `json:"filterCategory"`
    FilterExplanation   *string         `json:"filterExplanation"`
    AnalyzedAt          *time.Time      `json:"analyzedAt"`
    CreatedAt           time.Time       `json:"createdAt"`
    UpdatedAt           time.Time       `json:"updatedAt"`
}

// internal/domain/application.go

type JobApplication struct {
    ID        int64     `json:"id"`
    JobID     int64     `json:"jobId"`
    Status    string    `json:"status"`
    Notes     *string   `json:"notes"`
    ChangedAt time.Time `json:"changedAt"`
}

type ApplicationStatus struct {
    ID          int64     `json:"id"`
    Name        string    `json:"name"`
    DisplayName string    `json:"displayName"`
    Color       *string   `json:"color"`
    CreatedAt   time.Time `json:"createdAt"`
}

// Default statuses (seeded on first run)
var DefaultStatuses = []ApplicationStatus{
    {Name: "APPLIED", DisplayName: "Applied"},
    {Name: "PHONE_SCREEN", DisplayName: "Phone Screen"},
    {Name: "INTERVIEW_SCHEDULED", DisplayName: "Interview Scheduled"},
    {Name: "INTERVIEW_DONE", DisplayName: "Interview Done"},
    {Name: "OFFER", DisplayName: "Offer"},
    {Name: "REJECTED", DisplayName: "Rejected"},
    {Name: "WITHDRAWN", DisplayName: "Withdrawn"},
    {Name: "GHOSTED", DisplayName: "Ghosted"},
}
```

### 5.3 sqlc Query 예시

```sql
-- sql/queries/jobs.sql

-- name: GetJobByID :one
SELECT * FROM jobs WHERE id = ?;

-- name: GetJobByPostingID :one
SELECT * FROM jobs WHERE posting_id = ? AND platform = ?;

-- name: ListPassedFilterJobs :many
SELECT * FROM jobs
WHERE is_filtered = 0
  AND LOWER(COALESCE(company_name, '')) NOT IN (
      SELECT LOWER(company_name) FROM excluded_companies
  )
ORDER BY created_at DESC;

-- name: ExistsByPostingID :one
SELECT COUNT(*) > 0 FROM jobs WHERE posting_id = ? AND platform = ?;

-- name: GetCompletedPostingIDs :many
SELECT posting_id FROM jobs WHERE platform = ? AND raw_detail IS NOT NULL;

-- name: InsertJob :one
INSERT INTO jobs (posting_id, platform, company_name, position, url)
VALUES (?, ?, ?, ?, ?)
RETURNING *;

-- name: SaveJobWithAnalysis :one
INSERT INTO jobs (
    posting_id, platform, company_name, position, url, raw_detail,
    company_summary, position_summary, requirements_summary, tech_stack,
    location_suburb, location_city, work_type, work_model, posted_at,
    is_filtered, filter_category, filter_explanation, analyzed_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
ON CONFLICT (platform, posting_id) DO UPDATE SET
    raw_detail = excluded.raw_detail,
    company_summary = excluded.company_summary,
    position_summary = excluded.position_summary,
    requirements_summary = excluded.requirements_summary,
    tech_stack = excluded.tech_stack,
    location_suburb = excluded.location_suburb,
    location_city = excluded.location_city,
    work_type = excluded.work_type,
    work_model = excluded.work_model,
    posted_at = excluded.posted_at,
    is_filtered = excluded.is_filtered,
    filter_category = excluded.filter_category,
    filter_explanation = excluded.filter_explanation,
    analyzed_at = excluded.analyzed_at,
    updated_at = datetime('now')
RETURNING *;

-- name: LinkJobToSearchUrl :exec
INSERT OR IGNORE INTO job_search_urls (job_id, search_url_id)
VALUES (?, ?);
```

```sql
-- sql/queries/stats.sql

-- name: StatsByTechStack :many
SELECT value AS tech, COUNT(*) AS count
FROM jobs, json_each(jobs.tech_stack)
WHERE is_filtered = 0
GROUP BY value
ORDER BY count DESC
LIMIT ?;

-- name: StatsByCity :many
SELECT COALESCE(location_city, 'Unknown') AS city, COUNT(*) AS count
FROM jobs WHERE is_filtered = 0
GROUP BY location_city
ORDER BY count DESC;

-- name: StatsByPlatform :many
SELECT platform, COUNT(*) AS count
FROM jobs
GROUP BY platform;

-- name: StatsDailyCollected :many
SELECT DATE(created_at) AS date, COUNT(*) AS count
FROM jobs
GROUP BY DATE(created_at)
ORDER BY date DESC
LIMIT ?;

-- name: StatsApplicationFunnel :many
SELECT status, COUNT(DISTINCT job_id) AS count
FROM job_applications
GROUP BY status
ORDER BY count DESC;

-- name: StatsOverview :one
SELECT
    (SELECT COUNT(*) FROM jobs) AS total_jobs,
    (SELECT COUNT(*) FROM jobs WHERE is_filtered = 0) AS passed_filter,
    (SELECT COUNT(*) FROM jobs WHERE is_filtered = 1) AS filtered_out,
    (SELECT COUNT(DISTINCT job_id) FROM job_applications) AS applied,
    (SELECT COUNT(*) FROM search_urls WHERE enabled = 1) AS active_urls;
```

---

## 6. HTTP API Specification

### 6.1 Jobs

```
GET    /api/jobs                     # 필터 통과한 잡 목록 (excluded companies 제외)
GET    /api/jobs/:id                 # 잡 상세
GET    /api/jobs/filtered            # 필터된 잡 목록 (is_filtered=true)
GET    /api/jobs/by-url/:searchUrlId # 특정 URL에서 수집된 잡 목록
```

**Response: `GET /api/jobs`**
```json
{
  "jobs": [
    {
      "id": 1,
      "postingId": "abc123",
      "platform": "seek",
      "companyName": "Atlassian",
      "position": "Senior Software Engineer",
      "url": "https://seek.com.au/job/abc123",
      "companySummary": "...",
      "positionSummary": "...",
      "requirementsSummary": "...",
      "techStack": ["Go", "React", "AWS"],
      "locationSuburb": "CBD",
      "locationCity": "Sydney",
      "workType": "FULL_TIME",
      "workModel": "HYBRID",
      "postedAt": "2026-04-25",
      "isFiltered": false,
      "filterCategory": null,
      "filterExplanation": null,
      "analyzedAt": "2026-04-25T10:30:00Z",
      "createdAt": "2026-04-25T10:30:00Z",
      "updatedAt": "2026-04-25T10:30:00Z",
      "currentStatus": "APPLIED"
    }
  ],
  "total": 312
}
```

### 6.2 Search URLs

```
GET    /api/urls                     # 전체 목록
POST   /api/urls                     # 추가 { url, title? }
PATCH  /api/urls/:id                 # 수정 { url?, title? }
PATCH  /api/urls/:id/toggle          # 활성/비활성 토글
DELETE /api/urls/:id                 # 삭제
```

### 6.3 Scraping

```
POST   /api/scrape                   # 스크래핑 시작 (비동기)
       Body: { urlIds?: number[] }   # 생략 시 전체 enabled URLs
       Response: { taskId: "uuid" }

GET    /api/tasks/:taskId            # 작업 상태 조회
       Response: {
         taskId, type, status,       # queued|in_progress|completed|failed
         result?, error?,
         startedAt?, completedAt?
       }
```

**스크래핑 흐름:**
1. `POST /api/scrape` → task 생성, taskId 반환
2. goroutine에서 비동기 실행:
   - 각 URL에 대해 `exec.Command("bun", "run", "scraper/index.ts", ...)` 실행
   - subprocess stdout (JSON) 파싱 → raw jobs 획득
   - 각 job에 대해 detail 가져오기 (별도 subprocess 호출)
   - LLM 분석 (Google AI Go SDK)
   - DB 저장
3. `GET /api/tasks/:taskId`로 폴링하여 진행상황 확인

### 6.4 Applications

```
GET    /api/applications/statuses           # 사용 가능한 상태 목록
POST   /api/applications/statuses           # 커스텀 상태 추가 { name, displayName? }
DELETE /api/applications/statuses/:name     # 상태 삭제

GET    /api/jobs/:id/application            # 현재 상태 + 히스토리
PUT    /api/jobs/:id/application            # 상태 변경 { status, notes? }
DELETE /api/jobs/:id/application            # 상태 초기화 (not applied)
GET    /api/jobs/applied                    # 지원한 잡 목록
```

### 6.5 Excluded Companies

```
GET    /api/excluded                        # 제외 회사 목록
POST   /api/excluded                        # 추가 { companyName }
DELETE /api/excluded/:id                    # 제거
```

### 6.6 CV Generation

```
POST   /api/cv/generate                     # 단일 CV 생성
       Body: { jobId, theme? }
       Response: { taskId }

POST   /api/cv/batch                        # 배치 CV 생성
       Body: { jobIds: number[], theme? }
       Response: {
         batchId,
         tasks: [{ taskId, jobId, status: "queued" }]
       }

GET    /api/cv/batch/:batchId               # 배치 상태 조회
       Response: {
         batchId,
         tasks: [{
           taskId, jobId, status,
           pdfPath?, error?
         }]
       }
```

### 6.7 Statistics (DB Aggregation)

```
GET    /api/stats/overview                  # 전체 요약
GET    /api/stats/by-tech-stack?limit=10    # 기술스택별
GET    /api/stats/by-city                   # 도시별
GET    /api/stats/by-platform               # 플랫폼별
GET    /api/stats/daily-collected?limit=30  # 일별 수집 추이
GET    /api/stats/application-funnel        # 지원 퍼널
```

**Response: `GET /api/stats/overview`**
```json
{
  "totalJobs": 847,
  "passedFilter": 312,
  "filteredOut": 535,
  "applied": 45,
  "activeUrls": 8
}
```

**Response: `GET /api/stats/application-funnel`**
```json
{
  "stages": [
    { "stage": "COLLECTED",     "count": 847 },
    { "stage": "PASSED_FILTER", "count": 312 },
    { "stage": "APPLIED",       "count": 45  },
    { "stage": "PHONE_SCREEN",  "count": 12  },
    { "stage": "INTERVIEW",     "count": 7   },
    { "stage": "OFFER",         "count": 2   },
    { "stage": "GHOSTED",       "count": 18  },
    { "stage": "REJECTED",      "count": 8   }
  ]
}
```

---

## 7. Scraper Subprocess Interface

### 7.1 스크래핑 모드: search results

```bash
bun run scraper/index.ts search \
  --platform seek \
  --url "https://www.seek.com.au/software-engineer-jobs/in-All-Sydney-NSW" \
  --auth-session ~/.local/share/job-seeker/auth-session \
  --max-pages 3
```

**stdout (JSON):**
```json
{
  "jobs": [
    {
      "posting_id": "abc123",
      "platform": "seek",
      "company_name": "Atlassian",
      "position": "Senior Software Engineer",
      "url": "https://www.seek.com.au/job/abc123"
    }
  ],
  "totalPagesVisited": 3,
  "errors": []
}
```

### 7.2 상세 정보 모드: job detail

```bash
bun run scraper/index.ts detail \
  --platform seek \
  --posting-id abc123 \
  --auth-session ~/.local/share/job-seeker/auth-session
```

**stdout (JSON):**
```json
{
  "postingId": "abc123",
  "detail": "<full job description HTML/text>",
  "error": null
}
```

### 7.3 Go에서의 호출

```go
// internal/scraper/client.go

type ScraperClient struct {
    bunPath        string   // "bun"
    scraperScript  string   // "scraper/index.ts"
    authSessionDir string
    mu             sync.Mutex
}

type SearchResult struct {
    Jobs []RawJob `json:"jobs"`
    TotalPagesVisited int `json:"totalPagesVisited"`
    Errors []string `json:"errors"`
}

type RawJob struct {
    PostingID   string  `json:"posting_id"`
    Platform    string  `json:"platform"`
    CompanyName *string `json:"company_name"`
    Position    string  `json:"position"`
    URL         string  `json:"url"`
}

type DetailResult struct {
    PostingID string  `json:"postingId"`
    Detail    *string `json:"detail"`
    Error     *string `json:"error"`
}

func (c *ScraperClient) Search(ctx context.Context, platform, url string, maxPages int) (*SearchResult, error) {
    c.mu.Lock()
    defer c.mu.Unlock()

    cmd := exec.CommandContext(ctx, c.bunPath, "run", c.scraperScript,
        "search",
        "--platform", platform,
        "--url", url,
        "--auth-session", c.authSessionDir,
        "--max-pages", strconv.Itoa(maxPages),
    )

    var stdout, stderr bytes.Buffer
    cmd.Stdout = &stdout
    cmd.Stderr = &stderr

    if err := cmd.Run(); err != nil {
        slog.Error("scraper failed",
            "stderr", stderr.String(),
            "error", err,
        )
        return nil, fmt.Errorf("scraper process failed: %w", err)
    }

    // stderr를 API 서버 로그에 포함
    if stderr.Len() > 0 {
        slog.Info("scraper output", "stderr", stderr.String())
    }

    var result SearchResult
    if err := json.Unmarshal(stdout.Bytes(), &result); err != nil {
        return nil, fmt.Errorf("failed to parse scraper output: %w", err)
    }
    return &result, nil
}

func (c *ScraperClient) FetchDetail(ctx context.Context, platform, postingID string) (*DetailResult, error) {
    c.mu.Lock()
    defer c.mu.Unlock()

    cmd := exec.CommandContext(ctx, c.bunPath, "run", c.scraperScript,
        "detail",
        "--platform", platform,
        "--posting-id", postingID,
        "--auth-session", c.authSessionDir,
    )

    var stdout, stderr bytes.Buffer
    cmd.Stdout = &stdout
    cmd.Stderr = &stderr

    if err := cmd.Run(); err != nil {
        return nil, fmt.Errorf("scraper detail failed: %w", err)
    }

    if stderr.Len() > 0 {
        slog.Info("scraper detail output", "stderr", stderr.String())
    }

    var result DetailResult
    if err := json.Unmarshal(stdout.Bytes(), &result); err != nil {
        return nil, fmt.Errorf("failed to parse detail output: %w", err)
    }
    return &result, nil
}
```

---

## 8. Key Service Designs

### 8.1 ScrapeService (Orchestration)

```go
// internal/service/scrape_service.go

type ScrapeService struct {
    scraper    *scraper.ScraperClient
    jobRepo    repository.JobRepository
    urlRepo    repository.URLRepository
    llm        *LLMService
    tasks      *TaskManager
    meter      metric.Meter  // OTel
    tracer     trace.Tracer  // OTel
}

func (s *ScrapeService) ScrapeURLs(ctx context.Context, urlIDs []int64) (string, error) {
    // 1. task 생성
    taskID := s.tasks.Create("scrape", map[string]any{"urlIds": urlIDs})

    // 2. goroutine에서 비동기 실행
    go func() {
        ctx, span := s.tracer.Start(context.Background(), "ScrapeURLs")
        defer span.End()

        s.tasks.SetStatus(taskID, "in_progress")
        var totalSaved int

        for _, urlID := range urlIDs {
            searchURL, _ := s.urlRepo.GetByID(ctx, urlID)
            saved, err := s.scrapeOneURL(ctx, searchURL)
            if err != nil {
                span.RecordError(err)
                slog.Error("scrape url failed", "urlId", urlID, "error", err)
                continue
            }
            totalSaved += saved
        }

        s.tasks.SetCompleted(taskID, map[string]any{"savedCount": totalSaved})
    }()

    return taskID, nil
}

func (s *ScrapeService) scrapeOneURL(ctx context.Context, url domain.SearchURL) (int, error) {
    ctx, span := s.tracer.Start(ctx, "scrapeOneURL",
        trace.WithAttributes(attribute.String("platform", string(url.Platform))))
    defer span.End()

    start := time.Now()

    // 1. subprocess로 검색 결과 스크래핑
    result, err := s.scraper.Search(ctx, string(url.Platform), url.URL, 10)
    if err != nil {
        s.meter.Int64Counter("scrape_requests_total").Add(ctx, 1,
            metric.WithAttributes(attribute.String("result", "error")))
        return 0, err
    }

    s.meter.Float64Histogram("scrape_duration_seconds").Record(ctx,
        time.Since(start).Seconds(),
        metric.WithAttributes(attribute.String("platform", string(url.Platform))))

    // 2. 이미 수집된 posting_id 제외
    existing, _ := s.jobRepo.GetCompletedPostingIDs(ctx, url.Platform)
    var newJobs []scraper.RawJob
    for _, job := range result.Jobs {
        if !existing[job.PostingID] {
            newJobs = append(newJobs, job)
        }
    }

    // 3. 각 신규 job: detail 가져오기 + LLM 분석 + DB 저장
    savedCount := 0
    for _, raw := range newJobs {
        detail, err := s.scraper.FetchDetail(ctx, raw.Platform, raw.PostingID)
        if err != nil || detail.Detail == nil {
            slog.Warn("failed to fetch detail", "postingId", raw.PostingID, "error", err)
            continue
        }

        analysis, err := s.llm.Analyze(ctx, *detail.Detail)
        if err != nil {
            slog.Warn("llm analysis failed", "postingId", raw.PostingID, "error", err)
            continue
        }

        _, err = s.jobRepo.SaveWithAnalysis(ctx, raw, *detail.Detail, analysis)
        if err != nil {
            slog.Warn("save failed", "postingId", raw.PostingID, "error", err)
            continue
        }

        s.jobRepo.LinkToSearchURL(ctx, raw.PostingID, raw.Platform, url.ID)
        savedCount++
    }

    s.meter.Int64Counter("scrape_requests_total").Add(ctx, 1,
        metric.WithAttributes(
            attribute.String("platform", string(url.Platform)),
            attribute.String("result", "success"),
        ))
    s.meter.Int64Counter("scrape_jobs_found").Add(ctx, int64(len(result.Jobs)),
        metric.WithAttributes(attribute.String("platform", string(url.Platform))))

    slog.Info("scrape completed",
        "platform", url.Platform,
        "found", len(result.Jobs),
        "new", len(newJobs),
        "saved", savedCount,
    )

    return savedCount, nil
}
```

### 8.2 TaskManager (Async Task Tracking)

```go
// internal/service/task_manager.go

type TaskStatus string
const (
    TaskQueued     TaskStatus = "queued"
    TaskInProgress TaskStatus = "in_progress"
    TaskCompleted  TaskStatus = "completed"
    TaskFailed     TaskStatus = "failed"
)

type Task struct {
    ID          string         `json:"id"`
    Type        string         `json:"type"`      // "scrape", "cv_generate", "cv_batch"
    Status      TaskStatus     `json:"status"`
    Result      map[string]any `json:"result,omitempty"`
    Error       *string        `json:"error,omitempty"`
    CreatedAt   time.Time      `json:"createdAt"`
    StartedAt   *time.Time     `json:"startedAt,omitempty"`
    CompletedAt *time.Time     `json:"completedAt,omitempty"`
}

type TaskManager struct {
    mu    sync.RWMutex
    tasks map[string]*Task
}

func (tm *TaskManager) Create(taskType string, metadata map[string]any) string {
    id := uuid.New().String()
    tm.mu.Lock()
    defer tm.mu.Unlock()
    tm.tasks[id] = &Task{
        ID:        id,
        Type:      taskType,
        Status:    TaskQueued,
        CreatedAt: time.Now(),
    }
    return id
}

func (tm *TaskManager) Get(id string) (*Task, bool) {
    tm.mu.RLock()
    defer tm.mu.RUnlock()
    t, ok := tm.tasks[id]
    return t, ok
}

func (tm *TaskManager) SetStatus(id string, status TaskStatus)      { ... }
func (tm *TaskManager) SetCompleted(id string, result map[string]any) { ... }
func (tm *TaskManager) SetFailed(id string, err error)               { ... }
```

### 8.3 CVService

```go
// internal/service/cv_service.go

type CVService struct {
    jobRepo  repository.JobRepository
    tasks    *TaskManager
    llm      *LLMService
    tracer   trace.Tracer
    config   CVConfig
}

type CVConfig struct {
    OutputDir   string // ~/.local/share/job-seeker/cv/
    ProfilePath string // profile.md
    DefaultTheme string
    MaxRetries   int
}

type CVResult struct {
    PDFPath   string `json:"pdfPath"`
    YAMLPath  string `json:"yamlPath"`
    OutputDir string `json:"outputDir"`
}

func (s *CVService) Generate(ctx context.Context, jobID int64, theme string) (*CVResult, error) {
    ctx, span := s.tracer.Start(ctx, "CVService.Generate")
    defer span.End()

    job, err := s.jobRepo.GetByID(ctx, jobID)
    if err != nil || job.RawDetail == nil {
        return nil, fmt.Errorf("job %d not found or no detail", jobID)
    }

    // 1. LLM으로 sections.yaml 생성
    sections, err := s.llm.GenerateCVSections(ctx, s.config.ProfilePath, *job.RawDetail,
        deref(job.CompanyName), job.Position)
    if err != nil {
        return nil, err
    }

    // 2. 출력 디렉토리 생성
    dirName := fmt.Sprintf("%s_%s_%s_%s",
        time.Now().Format("20060102"),
        sanitize(deref(job.CompanyName)),
        sanitize(job.Position),
        job.Platform,
    )
    outputDir := filepath.Join(s.config.OutputDir, dirName)
    os.MkdirAll(outputDir, 0755)

    // 3. YAML 작성
    yamlPath := filepath.Join(outputDir, "CV.yaml")
    os.WriteFile(yamlPath, []byte(sections), 0644)

    // 4. rendercv 실행 (retry loop)
    var pdfPath string
    for attempt := 0; attempt <= s.config.MaxRetries; attempt++ {
        cmd := exec.CommandContext(ctx, "uvx", "--from", "rendercv[full]",
            "rendercv", "render", yamlPath,
            "--output-folder-name", "output")
        cmd.Dir = outputDir

        output, err := cmd.CombinedOutput()
        if err == nil {
            pdfPath = findPDF(outputDir)
            break
        }

        if attempt < s.config.MaxRetries {
            // LLM에게 에러 수정 요청
            fixed, fixErr := s.llm.FixCVSections(ctx, sections, string(output))
            if fixErr == nil {
                sections = fixed
                os.WriteFile(yamlPath, []byte(sections), 0644)
            }
        }
    }

    if pdfPath == "" {
        return nil, fmt.Errorf("rendercv failed after %d retries", s.config.MaxRetries)
    }

    return &CVResult{PDFPath: pdfPath, YAMLPath: yamlPath, OutputDir: outputDir}, nil
}

func (s *CVService) BatchGenerate(ctx context.Context, jobIDs []int64, theme string) (string, error) {
    batchID := uuid.New().String()

    // 각 job에 대해 task 생성
    for _, jobID := range jobIDs {
        taskID := s.tasks.Create("cv_generate", map[string]any{
            "batchId": batchID, "jobId": jobID,
        })

        go func(jID int64, tID string) {
            s.tasks.SetStatus(tID, TaskInProgress)
            result, err := s.Generate(ctx, jID, theme)
            if err != nil {
                s.tasks.SetFailed(tID, err)
                return
            }
            s.tasks.SetCompleted(tID, map[string]any{
                "pdfPath": result.PDFPath,
            })
        }(jobID, taskID)
    }

    return batchID, nil
}
```

---

## 9. Observability (LGTM)

### 9.1 OTel SDK Initialization

```go
// internal/otel/setup.go

func Setup(ctx context.Context, serviceName, collectorEndpoint string) (shutdown func(), err error) {
    res := resource.NewWithAttributes(
        semconv.SchemaURL,
        semconv.ServiceNameKey.String(serviceName),
    )

    // Trace exporter
    traceExp, _ := otlptracegrpc.New(ctx,
        otlptracegrpc.WithEndpoint(collectorEndpoint),
        otlptracegrpc.WithInsecure(),
    )
    tp := sdktrace.NewTracerProvider(
        sdktrace.WithBatcher(traceExp),
        sdktrace.WithResource(res),
    )
    otel.SetTracerProvider(tp)

    // Metric exporter
    metricExp, _ := otlpmetricgrpc.New(ctx,
        otlpmetricgrpc.WithEndpoint(collectorEndpoint),
        otlpmetricgrpc.WithInsecure(),
    )
    mp := sdkmetric.NewMeterProvider(
        sdkmetric.WithReader(sdkmetric.NewPeriodicReader(metricExp)),
        sdkmetric.WithResource(res),
    )
    otel.SetMeterProvider(mp)

    // Log exporter (slog bridge)
    logExp, _ := otlploggrpc.New(ctx,
        otlploggrpc.WithEndpoint(collectorEndpoint),
        otlploggrpc.WithInsecure(),
    )
    lp := sdklog.NewLoggerProvider(
        sdklog.WithProcessor(sdklog.NewBatchProcessor(logExp)),
        sdklog.WithResource(res),
    )
    // slog → OTel bridge
    slog.SetDefault(slog.New(slogmulti.Fanout(
        slog.NewJSONHandler(os.Stdout, nil),   // stdout에도 출력
        otelslog.NewHandler("", otelslog.WithLoggerProvider(lp)), // OTel로도 전송
    )))

    return func() {
        tp.Shutdown(ctx)
        mp.Shutdown(ctx)
        lp.Shutdown(ctx)
    }, nil
}
```

### 9.2 HTTP Middleware (자동 계측)

```go
// internal/server/middleware.go

func OTelMiddleware(next http.Handler) http.Handler {
    return otelhttp.NewHandler(next, "api",
        otelhttp.WithMessageEvents(otelhttp.ReadEvents, otelhttp.WriteEvents),
    )
}

// chi router setup
r := chi.NewRouter()
r.Use(OTelMiddleware)
r.Use(middleware.Recoverer)
r.Use(middleware.RequestID)
```

이것만으로 HTTP 요청마다:
- `http.server.request.duration` histogram (Mimir)
- `http.server.request.size` / `response.size` (Mimir)
- 각 요청에 trace span (Tempo)
- slog 로그에 trace_id 자동 주입 (Loki)

### 9.3 Prometheus Metrics (OTel로 수집)

Go API 서버에서 수집하는 커스텀 메트릭:

| 메트릭 | 타입 | Labels | 설명 |
|--------|------|--------|------|
| `scrape_requests_total` | Counter | platform, result | 스크래핑 요청 수 |
| `scrape_duration_seconds` | Histogram | platform | 스크래핑 소요 시간 |
| `scrape_jobs_found` | Counter | platform | 발견된 잡 수 |
| `llm_requests_total` | Counter | type, result | LLM 호출 수 (analyze/cv) |
| `llm_duration_seconds` | Histogram | type | LLM 응답 시간 |
| `cv_generate_total` | Counter | result | CV 생성 수 |
| `cv_generate_duration_seconds` | Histogram | | CV 생성 시간 |
| `tasks_active` | Gauge | type | 현재 활성 비동기 작업 수 |

### 9.4 OTel Collector Configuration

```yaml
# deploy/otel-collector-config.yaml

receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317
      http:
        endpoint: 0.0.0.0:4318

processors:
  batch:
    timeout: 5s
    send_batch_size: 1000

  attributes:
    actions:
      - key: deployment.environment
        value: local
        action: upsert

exporters:
  otlphttp/mimir:
    endpoint: http://mimir:9009/otlp

  otlphttp/loki:
    endpoint: http://loki:3100/otlp

  otlp/tempo:
    endpoint: tempo:4317
    tls:
      insecure: true

service:
  pipelines:
    metrics:
      receivers: [otlp]
      processors: [batch, attributes]
      exporters: [otlphttp/mimir]
    logs:
      receivers: [otlp]
      processors: [batch, attributes]
      exporters: [otlphttp/loki]
    traces:
      receivers: [otlp]
      processors: [batch, attributes]
      exporters: [otlp/tempo]
```

### 9.5 Docker Compose

```yaml
# deploy/docker-compose.yml

services:
  otel-collector:
    image: otel/opentelemetry-collector-contrib:latest
    command: ["--config", "/etc/otel/config.yaml"]
    volumes:
      - ./otel-collector-config.yaml:/etc/otel/config.yaml
    ports:
      - "4317:4317"   # gRPC (Go API가 연결)
      - "4318:4318"   # HTTP (Bun scraper가 필요시 연결)

  mimir:
    image: grafana/mimir:latest
    command: ["-config.file=/etc/mimir/config.yaml", "-target=all"]
    volumes:
      - ./mimir-config.yaml:/etc/mimir/config.yaml
      - mimir_data:/data
    ports:
      - "9009:9009"

  loki:
    image: grafana/loki:latest
    command: -config.file=/etc/loki/local-config.yaml
    ports:
      - "3100:3100"
    volumes:
      - loki_data:/loki

  tempo:
    image: grafana/tempo:latest
    command: ["-config.file=/etc/tempo/config.yaml"]
    volumes:
      - ./tempo-config.yaml:/etc/tempo/config.yaml
      - tempo_data:/var/tempo
    ports:
      - "3200:3200"    # Tempo query frontend

  grafana:
    image: grafana/grafana:latest
    ports:
      - "3001:3000"
    volumes:
      - grafana_data:/var/lib/grafana
      - ./grafana/provisioning:/etc/grafana/provisioning
    environment:
      - GF_AUTH_ANONYMOUS_ENABLED=true
      - GF_AUTH_ANONYMOUS_ORG_ROLE=Admin
    depends_on:
      - mimir
      - loki
      - tempo

volumes:
  mimir_data:
  loki_data:
  tempo_data:
  grafana_data:
```

### 9.6 Grafana Datasource Provisioning

```yaml
# deploy/grafana/provisioning/datasources.yaml

apiVersion: 1
datasources:
  - name: Mimir
    type: prometheus
    access: proxy
    url: http://mimir:9009/prometheus
    isDefault: true

  - name: Loki
    type: loki
    access: proxy
    url: http://loki:3100

  - name: Tempo
    type: tempo
    access: proxy
    url: http://tempo:3200

  - name: JobSeekerAPI
    type: yesoreyeram-infinity-datasource
    access: proxy
    jsonData:
      url: http://host.docker.internal:3000
```

### 9.7 Grafana Dashboards

**Dashboard 1: Operations**
- Panel: API Request Rate (Mimir - `http_server_request_duration_seconds_count`)
- Panel: API Latency P50/P95/P99 (Mimir - histogram)
- Panel: Scrape Duration by Platform (Mimir - `scrape_duration_seconds`)
- Panel: Scrape Success/Failure (Mimir - `scrape_requests_total`)
- Panel: LLM Latency (Mimir - `llm_duration_seconds`)
- Panel: Active Tasks (Mimir - `tasks_active`)
- Panel: Recent Errors (Loki - `{level="ERROR"}`)
- Panel: Recent Traces (Tempo - linked from logs via trace_id)

**Dashboard 2: Business**
- Panel: Overview Stats (Infinity - `/api/stats/overview`)
- Panel: Application Funnel (Infinity - `/api/stats/application-funnel` → Bar chart)
- Panel: Tech Stack Top 10 (Infinity - `/api/stats/by-tech-stack`)
- Panel: Jobs by City (Infinity - `/api/stats/by-city` → Pie chart)
- Panel: Daily Collection Trend (Infinity - `/api/stats/daily-collected` → Time series)
- Panel: Platform Distribution (Infinity - `/api/stats/by-platform` → Pie chart)

---

## 10. Logging Strategy

### 10.1 전체 흐름

```
Go API Server                    어디로 가나
─────────────────────────────────────────────────
slog.Info(...)                → stdout (JSON)
                              → OTel SDK → Collector → Loki

Scraper subprocess stderr    → Go API가 캡처 → slog.Info("scraper output", ...)
                              → 동일하게 stdout + Loki로

CLI                          → fmt.Fprintf(os.Stderr, ...)  (유저에게만)
TUI                          → UI 상태바에 표시 (유저에게만)
```

### 10.2 각 컴포넌트별 로깅

| 컴포넌트 | 방식 | Loki로 전송 | 근거 |
|----------|------|-------------|------|
| Go API (serve) | `slog` → OTel bridge | O | 모든 비즈니스 로직의 로그 중심 |
| Scraper (Bun) | stderr → Go가 캡처 | O (API slog 경유) | subprocess 진단 로그 |
| CLI | `fmt` stderr | X | 유저 터미널 출력만 |
| TUI | UI 상태바 | X | 유저 화면 표시만 |

### 10.3 Structured Log 포맷

```json
{
  "time": "2026-04-28T10:30:00.123Z",
  "level": "INFO",
  "msg": "scrape completed",
  "platform": "seek",
  "found": 42,
  "new": 18,
  "saved": 15,
  "duration_ms": 12500,
  "trace_id": "abc123def456",
  "span_id": "789xyz"
}
```

Loki에서 `{service_name="job-seeker"} | json | platform="seek"` 같은 LogQL로 검색 가능.
trace_id 클릭하면 Tempo에서 해당 trace 확인 가능 (Grafana 연동).

---

## 11. TUI Design (bubbletea)

### 11.1 기존 기능 그대로 포팅

현재 OpenTUI/React TUI의 모든 기능을 bubbletea로 포팅:

| 기능 | 현재 (OpenTUI) | Go (bubbletea) |
|------|---------------|----------------|
| 탭 네비게이션 | 1/2/3, gt/gT | 동일 |
| 잡 목록 | JobListTab | job_list.go |
| URL 관리 | SearchUrlTab | url_list.go |
| 지원 현황 | AppliedJobsTab | applied_list.go |
| 프리뷰 | JobPreview (Space) | preview.go |
| 퍼지 검색 | fuse.js, `/` | go-fuzz (sahilm/fuzzy) |
| 상태 모달 | StatusModal | status_modal.go |
| 제외 회사 | ExcludedCompaniesModal | excluded_modal.go |
| URL 추가/편집 | AddSearchUrlModal, EditSearchUrlModal | url_form.go |
| 도움말 | HelpModal, `?` | help.go |
| 키바인딩 | j/k, Ctrl+d/u, gg/G 등 | keys.go (bubbles/key) |

### 11.2 새로운 기능: CV Generation 탭

```
Tab 4: CV Generation

┌─ CV Generation ─────────────────────────────────────────┐
│                                                         │
│  Batch #1 (3 jobs)                          2/3 done    │
│  ✅ Atlassian / Senior SWE        12.3s                 │
│     ~/.local/share/.../20260428_.../Charlie_Hwang_CV.pdf │
│  ⏳ Canva / Frontend Engineer     processing...         │
│  ⏸  CBA / Platform Engineer       queued                │
│                                                         │
│  ─────────────────────────────────────────────────────  │
│                                                         │
│  Batch #2 (1 job)                           1/1 done    │
│  ✅ Optus / DevOps Engineer       8.7s                  │
│     ~/.local/share/.../20260428_.../Charlie_Hwang_CV.pdf │
│                                                         │
├─ Keys ──────────────────────────────────────────────────┤
│  o: open PDF   r: retry failed   Enter: view details    │
└─────────────────────────────────────────────────────────┘
```

**흐름:**
1. Jobs 탭에서 여러 잡 선택 (v로 토글, V로 범위 선택 — 추가 기능)
2. `g` 키 → 선택된 잡들로 `POST /api/cv/batch` 호출
3. CV Generation 탭으로 자동 전환
4. 2초마다 `GET /api/cv/batch/:batchId` 폴링
5. 완료된 항목에서 `o` → `xdg-open` PDF

### 11.3 TUI-API 통신

```go
// internal/tui/api_client.go

type APIClient struct {
    baseURL string
    http    *http.Client
}

func (c *APIClient) ListJobs() ([]domain.Job, error) {
    resp, _ := c.http.Get(c.baseURL + "/api/jobs")
    // ...
}

func (c *APIClient) TriggerScrape(urlIDs []int64) (string, error) {
    // POST /api/scrape → returns taskID
}

func (c *APIClient) GetTaskStatus(taskID string) (*service.Task, error) {
    // GET /api/tasks/:taskId
}

func (c *APIClient) BatchGenerateCV(jobIDs []int64) (string, error) {
    // POST /api/cv/batch → returns batchID
}
```

TUI Model의 Update 루프에서 `tea.Tick`으로 폴링:

```go
func (m Model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
    switch msg := msg.(type) {
    case tea.KeyMsg:
        switch msg.String() {
        case "g":
            if m.activeTab == 0 && len(m.selectedJobs) > 0 {
                batchID, _ := m.api.BatchGenerateCV(m.selectedJobs)
                m.cvBatch.AddBatch(batchID, m.selectedJobs)
                m.activeTab = 3  // CV Generation 탭으로 전환
                return m, m.pollBatch(batchID)
            }
        }

    case BatchStatusMsg:
        m.cvBatch.UpdateBatch(msg.BatchID, msg.Tasks)
        if !msg.AllDone() {
            return m, tea.Tick(2*time.Second, func(t time.Time) tea.Msg {
                status, _ := m.api.GetBatchStatus(msg.BatchID)
                return BatchStatusMsg{BatchID: msg.BatchID, Tasks: status.Tasks}
            })
        }
    }
}
```

---

## 12. Migration Plan

### Phase 0: Scraper 분리 (현재 TS 코드에서)
- `packages/core`에서 scraper/browser 코드를 `scraper/` 디렉토리로 추출
- CLI wrapper 작성: `scraper/index.ts` (args → search/detail → stdout JSON)
- 기존 코드 동작 확인

### Phase 1: Go 프로젝트 초기화
- `job-seeker-go/` 생성
- SQLite schema + sqlc 설정
- Domain models
- Repository layer
- 기본 CRUD API (jobs, urls, excluded, applications)
- CLI: list, urls

### Phase 2: 스크래핑 연동
- `ScrapeService` 구현 (exec.Command → Bun scraper)
- `LLMService` 구현 (Google AI Go SDK)
- `TaskManager` 구현
- API: `/api/scrape`, `/api/tasks`
- CLI: scrape

### Phase 3: CV 생성
- `CVService` 구현 (profile 로딩, LLM sections 생성, rendercv exec)
- 배치 생성 지원
- API: `/api/cv/*`

### Phase 4: TUI (bubbletea)
- 기본 프레임: 탭, 키바인딩, 상태바
- Jobs 탭 (목록 + 프리뷰 + 검색)
- URLs 탭
- Applied 탭
- CV Generation 탭

### Phase 5: Observability
- OTel SDK 초기화
- HTTP middleware 계측
- 커스텀 메트릭 추가
- Docker Compose: Collector + Mimir + Loki + Tempo + Grafana
- Grafana 대시보드 프로비저닝

### Phase 6: Statistics API
- DB 집계 쿼리 (sqlc)
- `/api/stats/*` 엔드포인트
- Grafana Infinity datasource 연결
- Business dashboard

---

## 13. Tech Stack Summary

| 영역 | 기술 | 근거 |
|------|------|------|
| 언어 | Go 1.22+ | 학습 목적, 단일 바이너리, 동시성 |
| HTTP Router | chi | 경량, 표준 net/http 호환 |
| CLI Framework | cobra | Go CLI 표준 |
| TUI Framework | bubbletea + lipgloss + bubbles | Go TUI 생태계 최고 성숙도 |
| DB | SQLite (modernc.org/sqlite) | CGo-free, 1인 도구에 적합 |
| DB Codegen | sqlc | SQL → Go 타입세이프 코드 생성 |
| LLM | Google AI Go SDK | 기존 Gemini 사용 유지 |
| Scraper | Bun + playwright-extra + stealth | 기존 코드 재활용, subprocess 실행 |
| Observability | OTel Go SDK | 메트릭/로그/트레이스 통합 |
| Metrics Storage | Grafana Mimir | LGTM 스택 |
| Log Storage | Grafana Loki | LGTM 스택 |
| Trace Storage | Grafana Tempo | LGTM 스택 |
| Visualization | Grafana + Infinity plugin | 통합 대시보드 |
| Process Mgmt | systemd user service | 호스트에서 API 서버 관리 |
| Fuzzy Search | sahilm/fuzzy | Go native fuzzy matching |

---

## 14. Key Design Decisions Log

| # | 결정 | 대안 | 선택 이유 |
|---|------|------|----------|
| 1 | Go 단일 바이너리 | API/CLI/TUI 별도 바이너리 | 배포/관리 단순화. cobra 서브커맨드로 충분 |
| 2 | SQLite 유지 | PostgreSQL | 1인 도구. 별도 DB 서버 관리 불필요 |
| 3 | Scraper를 Bun subprocess | Playwright-Go | stealth plugin 유지, 기존 코드 재활용 |
| 4 | OTel Collector 중심 | Prometheus 직접 scrape | 메트릭/로그/트레이스 통합 파이프라인. 학습 가치 |
| 5 | Mimir (not Prometheus) | Prometheus | LGTM 스택 일관성. OTel native 수신 |
| 6 | TaskManager (in-memory) | Redis/BullMQ | 1인 도구에 외부 큐 불필요. goroutine + map 충분 |
| 7 | DB 집계 API + Infinity | Grafana SQLite plugin | API 경유가 더 깔끔. 볼륨 공유 불필요 |
| 8 | CV 서비스 내장 | 별도 Python 서비스 | exec.Command로 rendercv 호출이면 충분 |
| 9 | API 서버 호스트 실행 | Docker | Go 바이너리에 Docker 격리 이점 없음. 로컬 파일 접근 필요 |
| 10 | slog (표준 라이브러리) | zap, zerolog | Go 1.21+ 표준. OTel bridge 공식 지원 |
