export interface ExcludeCompanyDeps {
  companyName: string;
  addExcluded: (name: string) => Promise<unknown>;
  refresh: () => Promise<void>;
  clampIndex: (i: number) => number;
  setSelectedIndex: (fn: (i: number) => number) => void;
  onNotification: (msg: string) => void;
  onExcludeCompany?: () => void;
}

export async function executeExcludeCompany(deps: ExcludeCompanyDeps): Promise<void> {
  try {
    await deps.addExcluded(deps.companyName);
    deps.onNotification(`Excluded ${deps.companyName}`);
    await deps.refresh();
    deps.setSelectedIndex((i) => deps.clampIndex(i));
    deps.onExcludeCompany?.();
  } catch (err) {
    deps.onNotification(`Failed: ${err}`);
  }
}
