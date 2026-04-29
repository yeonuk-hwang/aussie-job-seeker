import { createContext, useContext, useState, useCallback } from "react";
import type { GeneratedDocument } from "../types/generated.js";

interface GeneratedDocsContextValue {
  documents: GeneratedDocument[];
  addDocument: (doc: GeneratedDocument) => void;
  removeDocument: (id: string) => void;
  clearDocuments: () => void;
}

export const GeneratedDocsContext = createContext<GeneratedDocsContextValue | null>(null);

export function GeneratedDocsProvider({ children }: { children: React.ReactNode }) {
  const [documents, setDocuments] = useState<GeneratedDocument[]>([]);

  const addDocument = useCallback((doc: GeneratedDocument) => {
    setDocuments((prev) => [doc, ...prev]);
  }, []);

  const removeDocument = useCallback((id: string) => {
    setDocuments((prev) => prev.filter((d) => d.id !== id));
  }, []);

  const clearDocuments = useCallback(() => {
    setDocuments([]);
  }, []);

  return (
    <GeneratedDocsContext.Provider value={{ documents, addDocument, removeDocument, clearDocuments }}>
      {children}
    </GeneratedDocsContext.Provider>
  );
}

export function useGeneratedDocs() {
  const ctx = useContext(GeneratedDocsContext);
  if (!ctx) {
    throw new Error("useGeneratedDocs must be used within a GeneratedDocsProvider");
  }
  return ctx;
}
