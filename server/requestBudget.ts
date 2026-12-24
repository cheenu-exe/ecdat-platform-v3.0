// Per-process burst protection. Durable lab execution quotas are enforced separately.
const limits = new Map([["ecdat.scanRepository",6],["ecdat.runDemo",8],["ecdat.chat",15],["system.diagnostics",6],["lab.checkGeneration",3],["system.notifyOwner",4]]);
const windows = new Map<string,{until:number;count:number}>();
export function withinBudget(user:number, path:string, now=Date.now()) {
  const limit=limits.get(path);
  if(!limit) return true;
  const key=user+"|"+path;
  const current=windows.get(key);
  if(current && current.until>now) return ++current.count<=limit;
  if(windows.size>=1024) {
    for(const [id,entry] of windows) if(entry.until<=now) windows.delete(id);
    if(windows.size>=1024) return false;
  }
  windows.set(key,{until:now+60000,count:1});
  return true;
}
