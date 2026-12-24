import { describe, expect, it, vi } from "vitest";
import { prepareProposal, ruleForJob } from "./proposal";
import { applyExactEdit } from "./patchPolicy";
import { analyzeRepositoryFiles, parsePublicGitHubRepository } from "../scanners/repositoryScanner";
import { recommendationsFor } from "../ecdatSeed";
import type { LabRecord } from "../../shared/remediationEngine";

const javaSource=`import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.Signature;
import javax.crypto.Cipher;

public class CryptoExample {
    // Local signature key generation
    public static KeyPair generateRSA() throws Exception {
        KeyPairGenerator gen = KeyPairGenerator.getInstance("RSA");
        gen.initialize(2048);
        return gen.generateKeyPair();
    }

    // RSA signature
    public static byte[] signRSA(byte[] data, java.security.PrivateKey key) throws Exception {
        Signature sig = Signature.getInstance("SHA256withRSA");
        sig.initSign(key);
        sig.update(data);
        return sig.sign();
    }
    public static byte[] encryptAES(byte[] data) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        return cipher.doFinal(data);
    }
}`;
const repo=parsePublicGitHubRepository("https://github.com/example/crypto");
function job(source=javaSource, path="CryptoExample.java"):LabRecord {
  const findings=analyzeRepositoryFiles(repo,"main",[{path,content:source}]);
  const target=findings.find(f=>f.quantumVulnerable)!;
  const recommendation=recommendationsFor(findings).find(r=>r.findingKey===target.findingKey)!;
  return {
    repository:repo.canonicalUrl,commit:"a".repeat(40),targetPath:path,targetKey:target.findingKey,stage:"plan",source,commands:[],
    baseline:{files:[path],findings:findings.map(f=>({findingKey:f.findingKey,algorithm:f.algorithm,path,risk:f.riskLevel,quantumVulnerable:f.quantumVulnerable})),incomplete:false},
    strategy:{target:recommendation.candidate,rationale:recommendation.migrationNotes,validationGates:[recommendation.compatibility],source:"pqc-guidance",approved:true},
  };
}

describe("API-key-free lab proposal path",()=>{
  it("matches the same Java RSA helper pattern as the test repository and never calls AI",async()=>{
    const state=job(), ai=vi.fn();
    expect(ruleForJob(state)).not.toBeNull();
    await prepareProposal(state,{allowAI:true},ai,false);
    expect(ai).not.toHaveBeenCalled();
    expect(state.patchSource).toBe("deterministic");
    const changed=applyExactEdit(javaSource,state.patch!);
    expect(changed).toContain('KeyPairGenerator.getInstance("ML-DSA-65")');
    expect(changed).toContain('Signature.getInstance("ML-DSA-65")');
    expect(changed).not.toContain("initialize(2048)");
    const findings=analyzeRepositoryFiles(repo,"main",[{path:state.targetPath,content:changed}]);
    expect(findings.some(f=>f.findingKey===state.targetKey)).toBe(false);
    expect(findings.some(f=>f.algorithm==="AES-GCM")).toBe(true);
    expect(state.patch?.caveats).toContain("JDK 24");
    expect(state.approved).toBeUndefined();
  });
  it("does not substitute a hybrid or key exchange strategy with pure signatures",()=>{
    const state=job();
    state.strategy!.target="ECDSA + ML-DSA-65";
    expect(ruleForJob(state)).toBeNull();
    state.strategy!.target="ML-KEM-768";
    expect(ruleForJob(state)).toBeNull();
  });
  it("declines the Java helper rule if additional RSA operations exist",()=>{
    const state=job(javaSource.replace("public class CryptoExample {",'public class CryptoExample { static final String extra = "RSA";'));
    expect(ruleForJob(state)).toBeNull();
  });
  it("accepts manual proposal with no API key and still requires separate approval",async()=>{
    const state=job('const key = createECDH("prime256v1");',"src/keys.ts");
    const ai=vi.fn();
    expect(ruleForJob(state)).toBeNull();
    await prepareProposal(state,{manual:{before:'createECDH("prime256v1")',after:"createReviewedKeyAgreement()",rationale:"Operator-reviewed migration prototype",designNotes:"Both endpoints will negotiate a versioned hybrid key agreement. The design validates KDF and transcript handling, provider support, compatibility fallback, and rollback before deployment."}},ai,false);
    expect(state.patchSource).toBe("manual");
    expect(state.patch?.path).toBe(state.targetPath);
    expect(state.approved).toBeUndefined();
    expect(ai).not.toHaveBeenCalled();
  });
  it("gives a manual path rather than requiring Gemini for unsupported rules",async()=>{
    const state=job('const key = createECDH("prime256v1");',"src/keys.ts"),ai=vi.fn();
    await expect(prepareProposal(state,{},ai,false)).rejects.toThrow("Migration design required");
    await expect(prepareProposal(state,{allowAI:true},ai,false)).rejects.toThrow("Migration design required");
    expect(ai).not.toHaveBeenCalled();
    expect(state.patch).toBeUndefined();
  });
  it("rejects invalid manual fragments and unapproved plans",async()=>{
    const state=job('const key = createECDH("prime256v1");',"src/keys.ts");
    const manual={before:"not present",after:"x",rationale:"Review",designNotes:"Both endpoints will negotiate a versioned hybrid key agreement with provider compatibility, transcript handling, and rollback."};
    await expect(prepareProposal(state,{manual},vi.fn(),false)).rejects.toThrow("unique existing");
    state.strategy!.approved=false;
    await expect(prepareProposal(state,{manual},vi.fn(),false)).rejects.toThrow("Approve the stored");
  });
});
