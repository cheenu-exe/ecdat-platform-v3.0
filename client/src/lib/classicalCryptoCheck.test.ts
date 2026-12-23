import { describe, expect, it } from "vitest";
import { webcrypto } from "node:crypto";
import { checkClassicalAlgorithm } from "./classicalCryptoCheck";
describe("isolated classical algorithm checks", () => {
  it("checks SHA-256 against the known digest of abc", async () => {
    expect((await checkClassicalAlgorithm("SHA-256", webcrypto as unknown as Crypto)).passed).toBe(true);
  });
  it("checks AES-GCM roundtrip and altered ciphertext rejection", async () => {
    expect((await checkClassicalAlgorithm("AES-256-GCM", webcrypto as unknown as Crypto)).passed).toBe(true);
  });
});
