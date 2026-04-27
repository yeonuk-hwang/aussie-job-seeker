import type { ExcludedCompany } from "../schema";
import type { ExcludedCompanyRepository } from "../repositories/excluded-company-repository";
import { createLogger } from "./logger.service";

export class ExcludedCompanyService {
  private logger = createLogger("ExcludedCompanyService");

  constructor(private repository: ExcludedCompanyRepository) {
    this.logger.info("ExcludedCompanyService initialized");
  }

  async add(companyName: string): Promise<ExcludedCompany> {
    this.logger.info("Adding excluded company", { companyName });
    try {
      const result = await this.repository.addExcludedCompany(companyName);
      this.logger.info("Excluded company added", { id: result.id, name: result.company_name });
      return result;
    } catch (error) {
      this.logger.error("Failed to add excluded company", { companyName, error });
      throw error;
    }
  }

  async remove(id: number): Promise<boolean> {
    this.logger.info("Removing excluded company", { id });
    try {
      const result = await this.repository.removeExcludedCompany(id);
      this.logger.info("Excluded company removed", { id, success: result });
      return result;
    } catch (error) {
      this.logger.error("Failed to remove excluded company", { id, error });
      throw error;
    }
  }

  async list(): Promise<ExcludedCompany[]> {
    this.logger.debug("Listing excluded companies");
    try {
      const result = await this.repository.getAllExcludedCompanies();
      this.logger.info("Retrieved excluded companies", { count: result.length });
      return result;
    } catch (error) {
      this.logger.error("Failed to list excluded companies", error);
      throw error;
    }
  }

  async isExcluded(companyName: string): Promise<boolean> {
    this.logger.debug("Checking if company is excluded", { companyName });
    try {
      const result = await this.repository.isExcluded(companyName);
      this.logger.debug("Company exclusion check", { companyName, excluded: result });
      return result;
    } catch (error) {
      this.logger.error("Failed to check company exclusion", { companyName, error });
      throw error;
    }
  }
}
