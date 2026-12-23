/** Isolated Web Crypto checks with fixed test messages and ephemeral keys. */
export async function checkClassicalAlgorithm(kind: "SHA-256" | "AES-256-GCM", cryptoProvider: Crypto = globalThis.crypto) {
  const subtle = cryptoProvider.subtle;
  if (kind === "SHA-256") {
    const digest = new Uint8Array(await subtle.digest("SHA-256", new TextEncoder().encode("abc")));
    const hex = Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
    const passed = hex === "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    return { passed, description: `SHA-256 known-answer check: ${passed ? "matches" : "does not match"} the expected 32-byte digest.` };
  }
  const key = await subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const iv = cryptoProvider.getRandomValues(new Uint8Array(12));
  const message = new TextEncoder().encode("ECDAT isolated AES-GCM check");
  const ciphertext = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv }, key, message));
  const plaintext = new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext));
  const match = message.length === plaintext.length && message.every((byte, index) => byte === plaintext[index]);
  const altered = ciphertext.slice();
  altered[altered.length - 1] = altered[altered.length - 1]! ^ 1;
  let rejected = false;
  try { await subtle.decrypt({ name: "AES-GCM", iv }, key, altered); } catch { rejected = true; }
  return { passed: match && rejected, description: `AES-256-GCM: plaintext ${match ? "matches" : "does not match"} after decryption; altered ciphertext ${rejected ? "rejected" : "not rejected"}.` };
}
