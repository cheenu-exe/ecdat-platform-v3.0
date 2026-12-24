import { expect, test } from "vitest";
import { readinessPercent } from "../shared/readiness";
import { withinBudget } from "./requestBudget";
import { findingPriorityBand, urgencyScore } from "../client/src/lib/migrationInsights";
import { buildCycloneDxOrientedCbom } from "./ecdatExport";
import { nextLabStage } from "../shared/remediationEngine";

test("readiness tracks proportions and excludes empty evidence",()=>{
  expect(readinessPercent(72,17)).toBe(76);
  expect(readinessPercent(144,34)).toBe(76);
  expect(readinessPercent(100,6)).toBe(94);
  expect(readinessPercent(1,1)).toBe(0);
  expect(readinessPercent(5,0)).toBe(100);
  expect(readinessPercent(0,0)).toBeNull();
  expect(readinessPercent(3,4)).toBeNull();
});
test("priority ignores recommendation position and long migration does not lower urgency",()=>{
  expect(["Critical","High","Medium","Low"].map(findingPriorityBand)).toEqual(["P1","P2","P3","P4"]);
  const f={riskLevel:"High",criticality:"High",quantumVulnerable:true,hndlExposure:false,dataLifetimeYears:8,migrationMonths:6};
  expect(urgencyScore({...f,migrationMonths:36})).toBeGreaterThanOrEqual(urgencyScore(f));
});
test("request limits separate users and expire",()=>{
  for(let i=0;i<6;i++)expect(withinBudget(12,"ecdat.scanRepository",10)).toBe(true);
  expect(withinBudget(12,"ecdat.scanRepository",11)).toBe(false);
  expect(withinBudget(13,"ecdat.scanRepository",11)).toBe(true);
  expect(withinBudget(12,"ecdat.scanRepository",60010)).toBe(true);
});
test("lab sequence retains validation stages",()=>{
  expect(nextLabStage("patch")).toBe("build");
  expect(nextLabStage("build")).toBe("rescan");
  expect(nextLabStage("rescan")).toBe("verify");
  expect(nextLabStage("verify")).toBeUndefined();
});
test("CBOM retains evidence identifiers and locations",()=>{
  const cbom=buildCycloneDxOrientedCbom({scanKey:"test",displayName:"test",createdAt:new Date(0),findings:[{
    findingKey:"ref-1",assetName:"example",assetType:"Source file",algorithm:"example",cryptoRole:"test",
    library:null,version:null,sourceLocation:"example.ts:8",usageContext:"test",confidence:90,evidence:"sample",
    provenance:"fixture",riskLevel:"Low",quantumRisk:"Low"
  }]});
  expect(cbom.components.map(c=>c["bom-ref"])).toEqual(["ref-1"]);
  expect(cbom.components[0].properties).toContainEqual({name:"org.ecdat:location",value:"example.ts:8"});
});
