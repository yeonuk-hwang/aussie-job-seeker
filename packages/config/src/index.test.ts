import { describe, it, expect, beforeEach } from "bun:test";
import { loadConfig } from "./index";

describe("loadConfig", () => {
  // Store original env vars
  const originalEnv = { ...Bun.env };

  beforeEach(() => {
    // Clear all relevant env vars before each test
    delete Bun.env.NODE_ENV;
    delete Bun.env.DB_PATH;
    delete Bun.env.AUTH_SESSION_DIR;
    delete Bun.env.BROWSER_TIMEOUT;
    delete Bun.env.ELEMENT_TIMEOUT;
    delete Bun.env.VIEWPORT_WIDTH;
    delete Bun.env.VIEWPORT_HEIGHT;
    delete Bun.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete Bun.env.GOOGLE_GENERATIVE_AI_MODEL;
  });

  describe("NODE_ENV handling", () => {
    it("should default to 'development' when NODE_ENV is not set", () => {
      Bun.env.GOOGLE_GENERATIVE_AI_API_KEY = "test-key";
      
      const config = loadConfig();
      
      expect(config.nodeEnv).toBe("development");
    });

    it("should use 'development' when NODE_ENV is explicitly set to 'development'", () => {
      Bun.env.NODE_ENV = "development";
      Bun.env.GOOGLE_GENERATIVE_AI_API_KEY = "test-key";
      
      const config = loadConfig();
      
      expect(config.nodeEnv).toBe("development");
    });

    it("should use 'production' when NODE_ENV is set to 'production'", () => {
      Bun.env.NODE_ENV = "production";
      Bun.env.GOOGLE_GENERATIVE_AI_API_KEY = "test-key";
      
      const config = loadConfig();
      
      expect(config.nodeEnv).toBe("production");
    });

    it("should use 'test' when NODE_ENV is set to 'test'", () => {
      Bun.env.NODE_ENV = "test";
      Bun.env.GOOGLE_GENERATIVE_AI_API_KEY = "test-key";
      
      const config = loadConfig();
      
      expect(config.nodeEnv).toBe("test");
    });

    it("should default to 'development' when NODE_ENV has invalid value", () => {
      Bun.env.NODE_ENV = "invalid-env" as any;
      Bun.env.GOOGLE_GENERATIVE_AI_API_KEY = "test-key";
      
      // Should throw validation error for invalid enum value
      expect(() => loadConfig()).toThrow();
    });
  });

  describe("LLM configuration", () => {
    it("should throw error when GOOGLE_GENERATIVE_AI_API_KEY is not set", () => {
      Bun.env.NODE_ENV = "development";
      // API key not set
      
      expect(() => loadConfig()).toThrow();
    });

    it("should throw error when GOOGLE_GENERATIVE_AI_API_KEY is empty string", () => {
      Bun.env.NODE_ENV = "development";
      Bun.env.GOOGLE_GENERATIVE_AI_API_KEY = "";
      
      expect(() => loadConfig()).toThrow("GOOGLE_GENERATIVE_AI_API_KEY is required");
    });

    it("should use provided API key when set", () => {
      Bun.env.NODE_ENV = "development";
      Bun.env.GOOGLE_GENERATIVE_AI_API_KEY = "my-api-key-123";
      
      const config = loadConfig();
      
      expect(config.llm.apiKey).toBe("my-api-key-123");
    });

    it("should use default model when GOOGLE_GENERATIVE_AI_MODEL is not set", () => {
      Bun.env.NODE_ENV = "development";
      Bun.env.GOOGLE_GENERATIVE_AI_API_KEY = "test-key";
      
      const config = loadConfig();
      
      expect(config.llm.model).toBe("gemini-3.1-flash-lite-preview");
    });

    it("should use custom model when GOOGLE_GENERATIVE_AI_MODEL is set", () => {
      Bun.env.NODE_ENV = "development";
      Bun.env.GOOGLE_GENERATIVE_AI_API_KEY = "test-key";
      Bun.env.GOOGLE_GENERATIVE_AI_MODEL = "gemini-pro";
      
      const config = loadConfig();
      
      expect(config.llm.model).toBe("gemini-pro");
    });
  });

  describe("Database path configuration", () => {
    it("should use default dev database path when NODE_ENV is development and DB_PATH not set", () => {
      Bun.env.NODE_ENV = "development";
      Bun.env.GOOGLE_GENERATIVE_AI_API_KEY = "test-key";
      
      const config = loadConfig();
      
      expect(config.database.path).toContain("jobs-dev.sqlite");
    });

    it("should use default prod database path when NODE_ENV is production and DB_PATH not set", () => {
      Bun.env.NODE_ENV = "production";
      Bun.env.GOOGLE_GENERATIVE_AI_API_KEY = "test-key";
      
      const config = loadConfig();
      
      expect(config.database.path).toContain("jobs-prod.sqlite");
    });

    it("should use custom DB_PATH when explicitly set", () => {
      Bun.env.NODE_ENV = "development";
      Bun.env.GOOGLE_GENERATIVE_AI_API_KEY = "test-key";
      Bun.env.DB_PATH = "/custom/path/to/db.sqlite";
      
      const config = loadConfig();
      
      expect(config.database.path).toBe("/custom/path/to/db.sqlite");
    });

    it("should use custom DB_PATH regardless of NODE_ENV when set", () => {
      Bun.env.NODE_ENV = "production";
      Bun.env.GOOGLE_GENERATIVE_AI_API_KEY = "test-key";
      Bun.env.DB_PATH = "/my/custom/db.sqlite";
      
      const config = loadConfig();
      
      expect(config.database.path).toBe("/my/custom/db.sqlite");
      expect(config.database.path).not.toContain("jobs-prod.sqlite");
    });
  });

  describe("Browser configuration", () => {
    beforeEach(() => {
      Bun.env.GOOGLE_GENERATIVE_AI_API_KEY = "test-key";
    });

    it("should use default auth session directory when AUTH_SESSION_DIR not set", () => {
      const config = loadConfig();
      
      expect(config.browser.authSessionDir).toContain("auth-session");
    });

    it("should use custom auth session directory when AUTH_SESSION_DIR is set", () => {
      Bun.env.AUTH_SESSION_DIR = "/custom/auth/dir";
      
      const config = loadConfig();
      
      expect(config.browser.authSessionDir).toBe("/custom/auth/dir");
    });

    it("should use default browser timeout when BROWSER_TIMEOUT not set", () => {
      const config = loadConfig();
      
      expect(config.browser.timeout).toBe(60000);
    });

    it("should use custom browser timeout when BROWSER_TIMEOUT is set", () => {
      Bun.env.BROWSER_TIMEOUT = "30000";
      
      const config = loadConfig();
      
      expect(config.browser.timeout).toBe(30000);
    });

    it("should use default element timeout when ELEMENT_TIMEOUT not set", () => {
      const config = loadConfig();
      
      expect(config.browser.elementTimeout).toBe(15000);
    });

    it("should use custom element timeout when ELEMENT_TIMEOUT is set", () => {
      Bun.env.ELEMENT_TIMEOUT = "10000";
      
      const config = loadConfig();
      
      expect(config.browser.elementTimeout).toBe(10000);
    });

    it("should use default viewport dimensions when not set", () => {
      const config = loadConfig();
      
      expect(config.browser.viewport.width).toBe(1920);
      expect(config.browser.viewport.height).toBe(1080);
    });

    it("should use custom viewport dimensions when set", () => {
      Bun.env.VIEWPORT_WIDTH = "2560";
      Bun.env.VIEWPORT_HEIGHT = "1440";
      
      const config = loadConfig();
      
      expect(config.browser.viewport.width).toBe(2560);
      expect(config.browser.viewport.height).toBe(1440);
    });
  });

  describe("Complete configuration scenarios", () => {
    it("should load complete development configuration with all defaults", () => {
      Bun.env.NODE_ENV = "development";
      Bun.env.GOOGLE_GENERATIVE_AI_API_KEY = "dev-api-key";
      
      const config = loadConfig();
      
      expect(config.nodeEnv).toBe("development");
      expect(config.database.path).toContain("jobs-dev.sqlite");
      expect(config.llm.apiKey).toBe("dev-api-key");
      expect(config.llm.model).toBe("gemini-3.1-flash-lite-preview");
      expect(config.browser.timeout).toBe(60000);
      expect(config.browser.viewport.width).toBe(1920);
    });

    it("should load complete production configuration with all defaults", () => {
      Bun.env.NODE_ENV = "production";
      Bun.env.GOOGLE_GENERATIVE_AI_API_KEY = "prod-api-key";
      
      const config = loadConfig();
      
      expect(config.nodeEnv).toBe("production");
      expect(config.database.path).toContain("jobs-prod.sqlite");
      expect(config.llm.apiKey).toBe("prod-api-key");
      expect(config.llm.model).toBe("gemini-3.1-flash-lite-preview");
    });

    it("should load complete custom configuration with all values set", () => {
      Bun.env.NODE_ENV = "production";
      Bun.env.GOOGLE_GENERATIVE_AI_API_KEY = "custom-key";
      Bun.env.GOOGLE_GENERATIVE_AI_MODEL = "custom-model";
      Bun.env.DB_PATH = "/custom/db.sqlite";
      Bun.env.AUTH_SESSION_DIR = "/custom/auth";
      Bun.env.BROWSER_TIMEOUT = "45000";
      Bun.env.ELEMENT_TIMEOUT = "12000";
      Bun.env.VIEWPORT_WIDTH = "1280";
      Bun.env.VIEWPORT_HEIGHT = "720";
      
      const config = loadConfig();
      
      expect(config.nodeEnv).toBe("production");
      expect(config.database.path).toBe("/custom/db.sqlite");
      expect(config.llm.apiKey).toBe("custom-key");
      expect(config.llm.model).toBe("custom-model");
      expect(config.browser.authSessionDir).toBe("/custom/auth");
      expect(config.browser.timeout).toBe(45000);
      expect(config.browser.elementTimeout).toBe(12000);
      expect(config.browser.viewport.width).toBe(1280);
      expect(config.browser.viewport.height).toBe(720);
    });
  });
});
