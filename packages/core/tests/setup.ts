import { Logger } from "../src/services/logger.service";

// Disable console logging during tests to reduce noise
Logger.configure({
  enableConsole: false,
});
