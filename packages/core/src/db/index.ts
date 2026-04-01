import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import * as schema from "../schema";

function createDatabaseManager() {
  // Closure - 외부에서 접근 불가
  const dbCache = new Map<string, ReturnType<typeof drizzle>>();
  
  return {
    getDatabase(path: string): ReturnType<typeof drizzle> {
      // 캐시 확인
      if (dbCache.has(path)) {
        return dbCache.get(path)!;
      }
      
      // 새로 생성
      const sqlite = new Database(path);
      const db = drizzle(sqlite, { schema });
      
      sqlite.run("PRAGMA journal_mode = WAL;");
      sqlite.run("PRAGMA synchronous = NORMAL;");
      
      // 캐시에 저장
      dbCache.set(path, db);
      
      return db;
    },
    
    // 테스트용: 특정 path 캐시 제거
    clearCache(path?: string): void {
      if (path) {
        dbCache.delete(path);
      } else {
        dbCache.clear();
      }
    },
    
    // 디버깅용: 캐시된 경로 목록
    getCachedPaths(): string[] {
      return Array.from(dbCache.keys());
    }
  };
}

// 싱글톤 인스턴스 생성
const manager = createDatabaseManager();

// 외부에 노출되는 함수들
export const getDatabase = manager.getDatabase;
export const clearDatabaseCache = manager.clearCache;
export const getCachedDatabasePaths = manager.getCachedPaths;

export { schema };
