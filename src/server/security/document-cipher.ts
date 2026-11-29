import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/** AES-256-GCM authenticated encryption for offer letters stored at rest. */

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;

export interface EncryptedBlob {
  iv: Uint8Array<ArrayBuffer>;
  authTag: Uint8Array<ArrayBuffer>;
  ciphertext: Uint8Array<ArrayBuffer>;
}

function toBytes(buffer: Buffer): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(buffer.length));
  out.set(buffer);
  return out;
}

export function encryptDocument(plaintext: Uint8Array, key: Buffer): EncryptedBlob {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return { iv: toBytes(iv), authTag: toBytes(cipher.getAuthTag()), ciphertext: toBytes(ciphertext) };
}

/** Throws if the ciphertext or tag was tampered with. */
export function decryptDocument(blob: EncryptedBlob, key: Buffer): Buffer {
  const decipher = createDecipheriv(ALGORITHM, key, blob.iv);
  decipher.setAuthTag(blob.authTag);
  return Buffer.concat([decipher.update(blob.ciphertext), decipher.final()]);
}
