export interface GeneratedDocument {
  id: string;
  jobId: number;
  jobTitle: string;
  companyName: string;
  generatedAt: number;
  cvPdfPath: string;
  cvYamlPath: string;
  coverLetterPdfPath: string;
  coverLetterYamlPath: string;
  outputDir: string;
}
