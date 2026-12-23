export type ScanIdentity = { scanKey: string };

export function selectLatestScanKey(scans: ScanIdentity[] | undefined, isAuthenticated: boolean) {
  if (!isAuthenticated || !scans?.length) return undefined;
  if (typeof window !== "undefined") {
    const requested = window.localStorage.getItem("ecdat-last-scan");
    if (requested && scans.some(scan => scan.scanKey === requested)) return requested;
  }
  return scans[0]?.scanKey;
}

export function chooseActiveSource<T>(input: { isAuthenticated: boolean; saved: T | undefined; fallback: T | undefined }) {
  return input.isAuthenticated && input.saved ? input.saved : input.fallback;
}
