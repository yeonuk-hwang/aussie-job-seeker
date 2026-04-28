import { createContext, useContext } from "react";
import type { JobSeekerCore } from "@aussie-job-seeker/core";

export const CoreContext = createContext<JobSeekerCore | null>(null);

export function useCore() {
  const core = useContext(CoreContext);
  if (!core) {
    throw new Error("useCore must be used within a CoreProvider");
  }
  return core;
}
