import type { ApplicationStatusRepository } from "../repositories/application-status-repository";
import type { ApplicationStatus, NewApplicationStatus } from "../schema";
import { createLogger } from "./logger.service";

const DEFAULT_STATUSES: Array<{ name: string; display_name: string }> = [
  { name: "APPLIED", display_name: "Applied" },
  { name: "PHONE_SCREEN", display_name: "Phone Screen" },
  { name: "INTERVIEW_SCHEDULED", display_name: "Interview Scheduled" },
  { name: "INTERVIEW_DONE", display_name: "Interview Done" },
  { name: "OFFER", display_name: "Offer" },
  { name: "REJECTED", display_name: "Rejected" },
  { name: "WITHDRAWN", display_name: "Withdrawn" },
  { name: "GHOSTED", display_name: "Ghosted" },
];

export class ApplicationStatusService {
  private logger = createLogger("ApplicationStatusService");

  constructor(private repository: ApplicationStatusRepository) {
    this.logger.info("ApplicationStatusService initialized");
  }

  async list(): Promise<ApplicationStatus[]> {
    this.logger.debug("Listing application statuses");
    return this.repository.getAll();
  }

  async getByName(name: string): Promise<ApplicationStatus | null> {
    this.logger.debug("Getting status by name", { name });
    return this.repository.getByName(name);
  }

  async add(name: string, displayName?: string): Promise<ApplicationStatus> {
    const normalized = name.trim().toUpperCase().replace(/\s+/g, "_");
    const existing = await this.repository.getByName(normalized);
    if (existing) {
      this.logger.warn("Status already exists", { name: normalized });
      throw new Error(`Status '${normalized}' already exists`);
    }

    const data: NewApplicationStatus = {
      name: normalized,
      display_name: displayName?.trim() || normalized.replace(/_/g, " "),
    };

    const created = await this.repository.create(data);
    this.logger.info("Created application status", { name: normalized });
    return created;
  }

  async remove(name: string): Promise<boolean> {
    this.logger.info("Removing application status", { name });
    const success = await this.repository.delete(name);
    if (success) {
      this.logger.info("Removed application status", { name });
    } else {
      this.logger.warn("Status not found for removal", { name });
    }
    return success;
  }
}
