/**
 * Upload validation by magic bytes, not by the client-supplied extension or MIME type,
 * so a renamed executable cannot be stored as an "offer letter".
 */

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export type AllowedMimeType = "application/pdf" | "image/png" | "image/jpeg";

const SIGNATURES: { mime: AllowedMimeType; bytes: number[] }[] = [
  { mime: "application/pdf", bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] }, // %PDF-
  { mime: "image/png", bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { mime: "image/jpeg", bytes: [0xff, 0xd8, 0xff] },
];

export function detectMimeType(data: Uint8Array): AllowedMimeType | null {
  for (const { mime, bytes } of SIGNATURES) {
    if (data.length >= bytes.length && bytes.every((b, i) => data[i] === b)) return mime;
  }
  return null;
}

export type FileValidationResult = { ok: true; mimeType: AllowedMimeType } | { ok: false; error: string };

export function validateUpload(data: Uint8Array): FileValidationResult {
  if (data.length === 0) return { ok: false, error: "The file is empty." };
  if (data.length > MAX_UPLOAD_BYTES) return { ok: false, error: "The file is larger than 4 MB." };
  const mimeType = detectMimeType(data);
  if (!mimeType) return { ok: false, error: "Only PDF, PNG or JPEG files are accepted." };
  return { ok: true, mimeType };
}

/** Strips path separators and control characters from a user-supplied file name. */
export function sanitizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "offer-letter";
  const cleaned = base.replace(/[^\w.\- ]+/g, "_").slice(0, 120).trim();
  return cleaned || "offer-letter";
}
