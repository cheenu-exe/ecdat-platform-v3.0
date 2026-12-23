const search = new URLSearchParams(window.location.search);
const scanId = search.get("scanId");
const findingId = search.get("findingId");
window.location.replace(scanId && findingId ? `/remediation-lab/${encodeURIComponent(scanId)}/${encodeURIComponent(findingId)}` : "/remediation-queue");
