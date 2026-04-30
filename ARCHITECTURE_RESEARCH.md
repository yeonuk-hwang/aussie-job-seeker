# 아키텍처 분리 타당성 분석 보고서
## API / TUI / CLI 분리 및 Playwright Docker화에 관한 고찰

**작성일:** 2026-04-28  
**대상 프로젝트:** job-seeking-helper-node  
**핵심 기술 스택:** Bun, Playwright (+extra/stealth), bun:sqlite, Drizzle ORM, OpenTUI

---

## 1. Executive Summary

현재 Monorepo 구조(`apps/cli`, `apps/tui`, `packages/core`)를 **API Server / TUI / CLI**로 분리하는 것은 **메트릭 수집, 운영 관찰 가능성(Observability), 다중 클라이언트 지원** 측면에서 매우 바람직한 방향입니다. 그러나 **Playwright(브라우저 자동화 엔진)를 Docker 낶에서 운영하는 것은 상당한 기술적 부채와 운영 복잡도를 수반**하며, 특히 현재 사용 중인 `playwright-extra` + `puppeteer-extra-plugin-stealth` 조합과 `bun:sqlite` 기반 로컬 DB 아키텍처는 Docker 환경과 본질적으로 잘 맞지 않습니다.

**핵심 결론:**
- **API 분리는 권장**하지만, **Playwright는 Docker 낶에 넣지 말고 "Sidecar(주변기)" 또는 "로컬 에이전트" 패턴**으로 운영할 것을 강력히 권장합니다.
- 즉, **"API 서버는 순수 HTTP/DB 로직만 담당"**하고, **"브라우저 스크래핑은 호스트 머신이나 별도 전용 워커에서 실행"**하는 하이브리드 아키텍처가 가장 현실적입니다.

---

## 2. 현재 아키텍처 분석

```
┌─────────────────┐     ┌─────────────────┐
│   apps/cli      │     │   apps/tui      │
│  (meow, table)  │     │ (OpenTUI/React) │
└────────┬────────┘     └────────┬────────┘
         │                       │
         └───────────┬───────────┘
                     │  import @job-scraper/core
                     ▼
         ┌───────────────────────┐
         │    packages/core      │
         │  ├─ Drizzle ORM       │
         │  ├─ bun:sqlite        │
         │  ├─ Playwright Extra  │
         │  └─ AI SDK (Google)   │
         └───────────────────────┘
                     │
                     ▼
         ┌───────────────────────┐
         │  ../../.auth-session  │  (로컬 인증 상태)
         │  (SQLite DB 파일)     │  (로컬 DB)
         └───────────────────────┘
```

**현재 구조의 특징:**
- 모든 것이 **로컬 파일 시스템**에 강하게 결합됨 (`.auth-session`, SQLite)
- Playwright가 **호스트 머신의 Chrome 프로필**을 직접 참조 (`launchPersistentContext`)
- 스크래핑, DB, AI 처리가 하나의 코어 패키지에 몰려 있음

---

## 3. API / TUI / CLI 분리의 장단점

### 3.1 장점 (메트릭 수집 중심)

| 영역 | 분리 전 (현재) | 분리 후 (API 기반) |
|------|---------------|-------------------|
| **메트릭 수집** | CLI/TUI 각각 구현해야 함. 프로세스 종료 후 메트릭 소실 위험 | API 서버가 중앙 집중식 메트릭 저장소 역할. Prometheus/Grafana 연동 용이 |
| **요청 추적** | 로컬 실행이라 분산 추적 불필요하나, 동시 실행 시 충돌 | OpenTelemetry Trace로 스크래핑 요청 전체 흐름 가시화 |
| **비동기 작업** | CLI는 실행 중에만 살아있음. 장시간 스크래핑 시 터미널 유지 필요 | API가 백그라운드 Job Queue 관리. TUI/CLI는 폴리ング으로 상태 확인 가능 |
| **다중 클라이언트** | DB 파일 동시 접근 시 SQLite Lock 문제 | API가 DB 접근 직렬화. 여러 클라이언트 동시 사용 가능 |
| **리소스 모니터링** | 프로세스 단위로만 확인 가능 | API 레벨에서 요청당 지연 시간, 성공률, 재시도 횟수 집계 가능 |
| **배포/버전 관리** | 각 클라이언트마다 core 버전 동기화 필요 | API만 배포하면 클라이언트는 HTTP 규약만 따르면 됨 |

### 3.2 단점 및 리스크

- **네트워크 지연:** 로컬 함수 호출 → HTTP API 호출로 변경되며, 특히 TUI의 실시간 인터랙션에 지연이 생길 수 있음
- **복잡도 증가:** 단일 프로세스에서 3개 프로세스(API 서버, TUI/CLI 클라이언트)로 관리 포인트 증가
- **인증 상태 공유:** `.auth-session` 디렉토리를 API 서버가 어떻게 접근할 것인가?
- **Playwright Docker 문제:** 본 보고서의 핵심 쟁점 (4장 상세 기술)

---

## 4. Playwright Docker 운영: 문제점 심층 분석

Playwright를 Docker 낶에서 운영하는 것은 "그냥 공식 이미지 쓰면 된다" 수준을 훨씬 넘어섭니다. 특히 **스크래핑(Production Crawling)** 목적과 **Bun 런타임** 조합은 추가적인 함정이 존재합니다.

### 4.1 기술적 문제점

#### A. 리소스 요구량 (Critical)
Playwright(Chromium)는 **매우 무거운 프로세스**입니다.

- **최소 권장 사양:** CPU 2코어 / 메모리 2GB (공식 이슈 #2463)
- **CPU 1 / 메모리 1GB 설정 시:** `Target crashed`, `browserContext.newPage: Target page... has been closed` 등 무작위 크래시 발생
- **실제 운영 시:** 메모리 4GB+, 스왑 비활성화 권장
- **Docker 리소스 제한(`--memory`, `--cpus`) 사용 시:** 브라우저 강제 종료 및 좀비 프로세스 발생

> **현재 프로젝트 관점:** 스크래핑은 주기적이고 간헐적인 작업인데, API 서버 컨테이너가 메모리 2~4GB를 상시 점유하는 것은 비효율적입니다.

#### B. IPC 및 메모리 공유 (Critical)
Docker는 기본적으로 IPC Namespace를 격리합니다. Chromium은 **공유 메모리(Shared Memory)**를 직접 사용합니다.

- **필수 플래그:** `docker run --ipc=host`
- **미사용 시:** `Chromium can run out of memory and crash` (공식 문서)
- **보안 Trade-off:** `--ipc=host`는 호스트의 IPC 네임스페이스를 공유하므로 컨테이너 격리 수준을 낮춤

#### C. Sandbox 및 보안 (High)
Docker 낶의 Chromium은 기본적으로 Sandbox를 사용할 수 없습니다.

- **root 사용자 실행 시:** `--no-sandbox` 필수. 공식 Playwright Docker 이미지도 root 기본 실행
- **비신뢰 사이트 스크래핑 시:** Sandbox 비활성화는 보안 리스크. `seccomp` 프로파일 추가 설정 필요
- **공식 이미지 보안 취약점:** 2026년 3월, `mcr.microsoft.com/playwright:v1.58.0-noble`에서 `tar`, `glob`, `minimatch` 등 HIGH 등급 CVE 다수 발견 (이슈 #39511)

> **현재 프로젝트 관점:** 구직 사이트(Seek, Indeed 등)는 상대적으로 신뢰할 수 있으나, 광고/트래킹 스크립트가 많아 Sandbox 없는 실행은 공격 표면이 넓습니다.

#### D. 브라우저 바이너리 및 경로 (Medium)
Playwright는 특정 경로에 브라우저 바이너리를 캐시합니다.

- **문제:** 컨테이너 빌드 시 `/root/.cache/ms-playwright/`에 설치되지만, 런타임 사용자가 다르면 찾지 못함
- **해결:** `PLAYWRIGHT_BROWSERS_PATH` 환경변수로 공유 경로 지정 및 권한 조정 필요
- **버전 매칭:** Playwright npm 패키지 버전과 Docker 이미지/브라우저 바이너리 버전이 **반드시** 일치해야 함. 불일치 시 `Executable doesn't exist` 오류

#### E. 프로세스 종료 및 좀비 프로세스 (High)
Playwright는 브라우저 프로세스를 외부에서 관리합니다. Docker 환경에서 종료 시나리오가 복잡합니다.

- **이슈 #39753:** `Browser.close` CDP 명령은 성공했으나 `chrome-headless-shell` 프로세스가 종료되지 않아 무한 대기
- **Docker PID 1 문제:** 컨테이너의 메인 프로세스가 PID 1이면 자식 프로세스(Chrome)가 좀비가 되기 쉬움. `--init` 플래그 권장
- **SIGKILL 후에도 정리 안 됨:** 극단적인 경우 SIGKILL로도 Chrome 프로세스가 남아있어 컨테이너 재시작 필요

#### F. 플랫폼 호환성 (Medium)
- **Mac Intel:** Docker 내에서 Chromium 크래시. `--single-process` 플래그 필요 (이슈 #28900)
- **WSL2:** CPU 100% 사용 및 시스템 다운 현상 보고 (이슈 #37830)
- **ARM64 (Apple Silicon):** 공식 이미지 사용 가능하나, 일부 네이티브 의존성 문제 가능

### 4.2 Bun + Playwright + Docker 조합의 추가 리스크

현재 프로젝트는 Bun을 런타임으로 사용합니다. Playwright는 **Node.js에 최적화**되어 있습니다.

| 문제 | 상세 내용 |
|------|----------|
| **런타임 호환성** | Playwright는 Node.js 특정 API(Child Process, Pipe 관리 등)에 의존. Bun은 이를 100% 에뮬레이션하지 않음 |
| **Bun 1.1.35+ 이슈** | Windows에서 `chromium.launch()` 무한 대기 (Bun 이슈 #15679). Linux는 상대적으로 안정적이나 edge case 존재 |
| **디버깅 난이도** | Bun + Playwright 조합의 버그는 Bun 커뮤니티와 Playwright 팀 사이에서 책임 소재가 불분명해 해결 지연 |
| **Docker 이미지** | Playwright 공식 이미지는 Node.js 기반. Bun을 추가로 설치하면 이미지 크기 증가 및 빌드 복잡성 상승 |

> **결론:** Bun + Playwright + Docker는 **"가능은 하지만 권장되지 않는"** 조합입니다. 예상치 못한 파이프/프로세스 이슈가 디버깅 지옥을 유발할 수 있습니다.

### 4.3 Playwright-Extra / Stealth 플러그인 문제

현재 AGENTS.md에 명시된 `playwright-extra` + `puppeteer-extra-plugin-stealth`는 Docker 환경에서 추가 복잡도를 유발합니다.

- **Stealth 플러그인:** User-Agent, WebGL, Canvas 등 브라우저 지문을 위조. Docker의 기본 `headless=new` 환경과 충돌 가능성
- **launchPersistentContext:** Docker 낶에서 프로필 디렉토리(`.auth-session`)를 볼륨 마운트해야 함. 권한 문제 발생 가능
- **수동 인증 요구:** "자동 로그인 금지" 정책 하에, Docker 컨테이너를 매번 재시작할 때마다 `.auth-session` 볼륨이 올바른지 확인해야 함

---

## 5. 대안 아키텍처 비교

Playwright Docker화의 문제를 회피하면서 API 분리의 이점을 취하는 여러 패턴을 제안합니다.

### 5.1 방안 A: API 서버는 Docker, Playwright는 호스트 사이드카 (권장)

```
┌─────────────────────────────────────────────────────────────┐
│                      호스트 머신 (Host)                       │
│  ┌─────────────────┐         ┌──────────────────────────┐  │
│  │   apps/cli      │         │   Playwright Scraper     │  │
│  │   apps/tui      │◄────────│   (Bun + Core + SQLite)  │  │
│  │  (HTTP Client)  │  HTTP   │   - launchPersistentCtx  │  │
│  └─────────────────┘         │   - .auth-session 접근   │  │
│                              │   - SQLite 직접 접근     │  │
│                              └──────────────────────────┘  │
│                                       ▲                     │
│  ┌─────────────────┐                  │ IPC/HTTP            │
│  │   API Server    │──────────────────┘                     │
│  │  (Docker/Bun)   │   "스크래핑 요청"                        │
│  │  - Biz Logic    │                                        │
│  │  - Job Queue    │                                        │
│  │  - Metrics      │                                        │
│  │  - PostgreSQL   │   (bun:sqlite → PostgreSQL 권장)       │
│  └─────────────────┘                                        │
└─────────────────────────────────────────────────────────────┘
```

**설명:**
- **API 서버:** 순수 비즈니스 로직, Job Queue(BullMQ/Bull), 메트릭, 외부 DB(PostgreSQL)
- **Playwright 스크래퍼:** 호스트 머신에 그대로 두고, API 서버로부터 HTTP 요청을 받아 스크래핑 실행
- **통신:** API 서버가 스크래퍼의 로컬 HTTP 엔드포인트(예: `localhost:8787/scrape`)를 호출

**장점:**
- Playwright가 **호스트의 Chrome, 프로필, Bun 런타임 그대로** 사용 → 현재와 동일한 안정성
- API 서버는 가벼운 Bun 컨테이너로 운영 가능
- 메트릭 중앙 집중화 달성

**단점:**
- 호스트 머신에 Bun + Playwright 의존성 유지 필요
- 2개 프로세스 관리 필요

---

### 5.2 방안 B: 완전 분리 (API Docker + Playwright Docker) - 위험

```
┌─────────────┐      ┌──────────────────────┐      ┌──────────────────────┐
│  TUI/CLI    │◄────►│   API Server (Bun)   │◄────►│  Scraper Worker      │
│  (HTTP)     │      │   (Docker)           │      │  (Playwright Docker) │
└─────────────┘      │   - Queue            │      │   - --ipc=host       │
                     │   - Metrics          │      │   - --no-sandbox     │
                     │   - PostgreSQL       │      │   - 볼륨: .auth-session│
                     └──────────────────────┘      └──────────────────────┘
```

**설명:**
- 스크래퍼도 Docker 컨테이너로 분리. API 서버와는 Redis/Queue로 통신
- 각 스크래퍼 워커가 독립적인 Chrome 인스턴스 보유

**장점:**
- 완전한 컨테이너 격리
- 스케일 아웃 가능 (워커 여러 개)

**단점:**
- **4장의 모든 문제 그대로 발생** (리소스, IPC, Sandbox, 좀비 프로세스)
- `.auth-session` 볼륨 마운트 및 권한 관리 복잡
- Bun + Playwright Docker 호환성 리스크
- 메모리 사용량 급증 (워커당 2GB+)
- **현재 프로젝트의 SQLite 중심 아키텍처와 맞지 않음**

---

### 5.3 방안 C: 하이브리드 - API 서버 내 Playwright Pool (절충)

```
┌─────────────────────────────────────────┐
│     API Server (단일 Docker)            │
│  ┌──────────────┐  ┌─────────────────┐ │
│  │  HTTP API    │  │  Browser Pool   │ │
│  │  - Queue     │  │  - Max 2 pages  │ │
│  │  - Metrics   │  │  - --ipc=host   │ │
│  │  - SQLite    │  │  - --no-sandbox │ │
│  └──────────────┘  └─────────────────┘ │
└─────────────────────────────────────────┘
```

**설명:**
- API 서버 컨테이너 하나에 모든 것을 넣되, Playwright는 Browser Pool로 제한적으로 운영
- SQLite 대신 SQLite를 볼륨 마운트 (단, 동시 쓰기 주의)

**장점:**
- 배포 단순 (단일 컨테이너)

**단점:**
- **메모리 부족 시 전체 API 서버 다운** 위험
- Playwright 버그가 API 전체를 불안정하게 만듦
- SQLite 볼륨 마운트는 동시 접근 시 corruption 위험

---

### 5.4 방안 D: 브라우저리스(HTTP-only) 우선, Playwright는 Fallback (장기적)

```
┌─────────────┐      ┌──────────────────────────────┐
│  TUI/CLI    │◄────►│   API Server                 │
│             │      │   1. curl-like HTTP fetch    │
└─────────────┘      │   2. 실패 시 → Playwright    │
                     │   3. AI 파싱                 │
                     └──────────────────────────────┘
```

**설명:**
- 대부분의 구직 사이트는 실제로 **JSON API**를 노출하거나, 서버사이드 렌더링되어 있음
- `fetch()`로 80~90% 커버 가능 (Ilmenite 등의 dual-engine 패턴 참고)
- JS 렌더링이 반드시 필요한 경우에만 Playwright 사용

**장점:**
- Playwright 의존도 극적으로 감소 → Docker 문제 대부분 해결
- 속도 10~100배 향상, 비용 감소

**단점:**
- 사이트별로 HTTP 요청 패턴 분석 필요 (유지보수 비용)
- anti-bot 우회가 Playwright만큼 쉽지 않을 수 있음
- **단기 구현 불가 (장기 로드맵)**

---

## 6. 데이터베이스 관점의 추가 고려사항

현재 `bun:sqlite`를 사용 중입니다. API 서버를 Docker로 분리할 경우:

| 현상상태 | 변경 필요 |
|---------|----------|
| SQLite 파일이 로컬에 있음 | Docker 볼륨 마운트 필요 |
| 동시 쓰기 | SQLite는 동시 쓰기 제한. API 서버 멀티스레드/Worker 시 Lock 경쟁 |
| 백업/마이그레이션 | 파일 복사로 충분하나, API 서버 분리 시 PostgreSQL 고려 |

**권장:** API 서버 분리 시 **PostgreSQL 또는 LibSQL(Turso)**로 마이그레이션을 검토하세요. SQLite는 단일 프로세스/단일 머신용입니다.

---

## 7. 권장 로드맵

### Phase 1: API 서버 도입 (Playwright는 호스트에 유지)
- `apps/api` 신설 (Elysia 또는 Hono 권장 - Bun 친화적)
- `packages/core`에서 DB/스키마 분리 유지
- Playwright 스크래핑 로직은 **호스트 머신의 별도 프로세스**로 실행
- API ↔ 스크래퍼 간 HTTP 통신
- **메트릭 수집 시작:** Prometheus 클라이언트 라이브러리 도입

### Phase 2: 메트릭 및 관찰 가능성 강화
- API 서버에 `/metrics` 엔드포인트 노출
- Grafana 대시보드 구성 (스크래핑 성공률, 지연 시간, 재시도)
- Job Queue 도입 (BullMQ for Bun)으로 장시간 스크래핑 안정화

### Phase 3: 장기 - 브라우저 의존도 감소
- 구직 사이트별 HTTP-only 스크래핑 경로 개발
- Playwright 사용률 20% 이하로 감축
- 이후 Playwright Docker 시도 검토 (리스크가 현저히 감소)

### Phase 4: (선택) 전체 컨테이너화
- Playwright 없는 API 서버는 이미 Docker 운영 중
- 필요 시 스크래퍼만 별도 Docker로 분리 (메모리 4GB+ 머신 전제)

---

## 8. 결론

**API/TUI/CLI 분리는 메트릭 수집과 운영 관점에서 강력히 권장됩니다.** 그러나 **Playwright를 Docker 낶에 넣어 "모든 것을 컨테이너화"하는 것은 현재 기술 스택(Bun + Playwright-Extra + Stealth + SQLite) 하에서 운영 지옥을 자초할 가능성이 높습니다.**

**핵심 가이드라인:**
1. **API 서버는 Docker로 분리**하되, **Playwright는 호스트 머신의 사이드카 프로세스**로 유지하세요.
2. **Bun + Playwright + Docker 조합**은 공식적으로 검증되지 않았으며, 디버깅 비용이 매우 큽니다.
3. **SQLite**는 API 서버 분리 시 적합하지 않습니다. PostgreSQL 마이그레이션을 검토하세요.
4. **장기적으로**는 HTTP-only 스크래핑으로 브라우저 의존도를 낮추는 것이 근본적인 해결책입니다.

> "모든 것을 Docker에 넣는 것"이 아니라, "각 도구가 가장 잘 동작하는 환경에 두는 것"이 현명한 아키텍처입니다.

---

**참고 자료:**
- Playwright Docker 공식 문서: https://playwright.dev/docs/docker
- Playwright 이슈 #39511 (Docker 보안 취약점), #39753 (프로세스 종료), #28900 (Mac Intel)
- Bun 이슈 #15679 (Bun + Playwright 호환성)
- Microsoft Sidecar Pattern: https://learn.microsoft.com/en-us/azure/architecture/patterns/sidecar
- Ilmenite Dual-Engine Pattern: https://ilmenite.dev/blog/web-scraping-api-for-llm-agents
