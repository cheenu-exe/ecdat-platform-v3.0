import { ml_dsa44, ml_dsa65, ml_dsa87 } from "@noble/post-quantum/ml-dsa.js";
import { ml_kem512, ml_kem768, ml_kem1024 } from "@noble/post-quantum/ml-kem.js";
import { equalBytes } from "@noble/post-quantum/utils.js";

export type MlKemDemoOutcome = {
  publicKeyBytes: number;
  ciphertextBytes: number;
  sharedSecretBytes: number;
  sharedSecretMatches: boolean;
};

export type MlDsaDemoOutcome = {
  publicKeyBytes: number;
  signatureBytes: number;
  signatureValid: boolean;
  tamperDetected: boolean;
};

/**
 * Runs an in-browser ML-KEM-768 demonstration through the vetted noble
 * implementation. Private key and secret material never leave this function.
 */
export function runMlKemDemo(parameter: "512" | "768" | "1024" = "768"): MlKemDemoOutcome {
  const kem = { "512": ml_kem512, "768": ml_kem768, "1024": ml_kem1024 }[parameter];
  const recipient = kem.keygen();
  const encapsulated = kem.encapsulate(recipient.publicKey);
  const recovered = kem.decapsulate(encapsulated.cipherText, recipient.secretKey);
  return {
    publicKeyBytes: recipient.publicKey.length,
    ciphertextBytes: encapsulated.cipherText.length,
    sharedSecretBytes: encapsulated.sharedSecret.length,
    sharedSecretMatches: equalBytes(encapsulated.sharedSecret, recovered),
  };
}

/**
 * Runs an in-browser ML-DSA-65 signing and altered-message verification demo.
 * Key and signature bytes are deliberately summarized rather than displayed.
 */
export function runMlDsaDemo(message: string, parameter: "44" | "65" | "87" = "65"): MlDsaDemoOutcome {
  const dsa = { "44": ml_dsa44, "65": ml_dsa65, "87": ml_dsa87 }[parameter];
  const encoder = new TextEncoder();
  const signingKey = dsa.keygen();
  const signature = dsa.sign(encoder.encode(message), signingKey.secretKey);
  const signatureValid = dsa.verify(signature, encoder.encode(message), signingKey.publicKey);
  const tamperDetected = !dsa.verify(signature, encoder.encode(`${message} [modified]`), signingKey.publicKey);
  return {
    publicKeyBytes: signingKey.publicKey.length,
    signatureBytes: signature.length,
    signatureValid,
    tamperDetected,
  };
}
