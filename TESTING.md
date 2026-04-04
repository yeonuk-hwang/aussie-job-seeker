# Test Suite

이 프로젝트는 Bun의 내장 테스트 러너를 사용하여 테스트를 작성했습니다.

## 테스트 실행

### Core 패키지만 테스트 실행
```bash
# From root directory
bun test packages/core/src/**/*.test.ts

# From packages/core directory
bun test
```

### 모든 테스트 실행 (TUI 포함)
```bash
bun test
```

### 테스트 결과 확인
```bash
bun test --verbose
```

## 테스트 파일 구조

### 1. SearchUrlRepository 테스트
**파일**: `packages/core/src/repositories/search-url.repository.test.ts`

테스트 항목:
- `saveSearchUrl` - 새로운 검색 URL 저장
  - 새 URL 저장
  - 중복 URL 처리 (기존 URL 반환)
  - 제목 없는 URL 저장
- `getAllSearchUrls` - 모든 URL 조회
  - 빈 배열 반환
  - 모든 저장된 URL 반환
- `getEnabledSearchUrls` - 활성화된 URL만 조회
- `getSearchUrlById` - ID로 URL 조회
  - 존재하는 ID
  - 존재하지 않는 ID
- `toggleSearchUrl` - URL 활성화/비활성화 토글
- `deleteSearchUrl` - URL 삭제
- `getSearchUrlByUrl` - URL 문자열로 조회

### 2. JobRepository 테스트
**파일**: `packages/core/src/repositories/job.repository.test.ts`

테스트 항목:
- `saveJob` - 새로운 작업 저장
  - 새 작업 저장
  - 중복 작업 처리
- `saveJobWithAnalysis` - LLM 분석 결과와 함께 작업 저장
  - 새 작업 저장
  - 기존 작업 업데이트
- `getAllJobs` - 모든 작업 조회
- `getJobByPostingId` - posting ID로 작업 조회
- `getCompletedPostingIdsByPlatform` - 완료된 작업 ID 조회

### 3. SearchUrlWorkflow 테스트
**파일**: `packages/core/src/services/search-url.workflow.test.ts`

테스트 항목:
- `addSearchUrl` - 검색 URL 추가
  - 자동 플랫폼 감지 (seek)
  - LinkedIn 플랫폼 감지
  - 알 수 없는 플랫폼 기본값 (seek)
  - 명시적 플랫폼 설정
- `listSearchUrls` - 모든 URL 목록 조회
  - 포맷된 목록 반환
  - 빈 배열 처리
- `toggleSearchUrl` - URL 상태 토글
  - 활성화 → 비활성화
  - 비활성화 → 활성화
  - 존재하지 않는 URL 처리
- `deleteSearchUrl` - URL 삭제
- `getEnabledSearchUrls` - 활성화된 URL만 조회
- `getSearchUrlById` - ID로 URL 조회

## 테스트 아키텍처

### 의존성 주입 (Dependency Injection)

테스트에서는 외부 의존성을 제거하기 위해 다음과 같은 방식을 사용했습니다:

1. **Database 모킹**: `setTestDatabase()` 함수를 사용하여 테스트용 인메모리 SQLite 데이터베이스를 주입

```typescript
// 테스트 설정
const db = createMemoryDatabase();
await initDatabaseSchema(db);
setTestDatabase(db);
```

2. **Repository 메서드 모킹**: Bun의 `mock()` 함수를 사용하여 메서드 모킹

```typescript
(workflow as any).repository.saveSearchUrl = mock(() => Promise.resolve(mockData));
```

### 테스트 데이터베이스

- **인메모리 SQLite**: `:memory:` 데이터베이스 사용
- **스키마 자동 생성**: `initDatabaseSchema()` 함수로 테이블 생성
- **테스트 간 격리**: `beforeEach`에서 테이블 초기화

### 테스트 유틸리티

**파일**: `packages/core/src/test-utils.ts`

- `setupTestDatabase()` - 테스트 데이터베이스 설정
- `clearTestDatabase()` - 테스트 데이터 초기화
- `getTestDatabase()` - 테스트 데이터베이스 인스턴스 반환

## 테스트 결과

```
36 pass
0 fail
68 expect() calls
Ran 36 tests across 3 files. [78.00ms]
```

모든 테스트가 성공적으로 통과합니다!

## 테스트 작성 가이드

### 새로운 테스트 추가하기

1. `.test.ts` 확장자로 파일 생성
2. `describe`와 `it`을 사용하여 테스트 구조화
3. `beforeAll`에서 테스트 DB 설정
4. `beforeEach`에서 데이터 초기화

예시:
```typescript
import { describe, it, expect, beforeAll, beforeEach } from "bun:test";

describe("MyFeature", () => {
  beforeAll(async () => {
    // 전체 테스트 전 한 번 실행
  });

  beforeEach(async () => {
    // 각 테스트 전 실행
  });

  it("should do something", async () => {
    expect(result).toBe(expected);
  });
});
```

### 사용 가능한 Matchers

- `toBe()` - 값 비교
- `toEqual()` - 객체/배열 비교
- `toBeNull()` - null 체크
- `toBeDefined()` - 정의 여부
- `toHaveLength()` - 배열 길이
- `toBeGreaterThan()` - 크기 비교
- `toContain()` - 포함 여부
- `toThrow()` - 예외 발생 체크

자세한 내용은 [Bun Test 문서](https://bun.sh/docs/cli/test) 참조
