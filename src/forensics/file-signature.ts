export interface FileSignatureMatch {
  mime: string;
  extension: string;
  description: string;
  category: "image" | "document" | "archive" | "executable" | "database" | "media" | "unknown";
  spoofedExtension: boolean;
}

interface SigRule {
  mime: string;
  ext: string[];
  desc: string;
  category: FileSignatureMatch["category"];
  match: (b: Uint8Array) => boolean;
}

const hasPrefix = (b: Uint8Array, bytes: number[], offset = 0): boolean => {
  if (b.length < offset + bytes.length) return false;
  for (let i = 0; i < bytes.length; i++) {
    if (b[offset + i] !== bytes[i]) return false;
  }
  return true;
};

const RULES: SigRule[] = [
  { mime: "image/png", ext: ["png"], desc: "PNG Image", category: "image", match: (b) => hasPrefix(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
  { mime: "image/jpeg", ext: ["jpg", "jpeg"], desc: "JPEG Image", category: "image", match: (b) => hasPrefix(b, [0xff, 0xd8, 0xff]) },
  { mime: "image/webp", ext: ["webp"], desc: "WebP Image", category: "image", match: (b) => hasPrefix(b, [0x52, 0x49, 0x46, 0x46]) && hasPrefix(b, [0x57, 0x45, 0x42, 0x50], 8) },
  { mime: "application/pdf", ext: ["pdf"], desc: "PDF Document", category: "document", match: (b) => hasPrefix(b, [0x25, 0x50, 0x44, 0x46, 0x2d]) },
  { mime: "application/zip", ext: ["zip", "docx", "xlsx", "pptx", "apk", "jar"], desc: "ZIP Archive / Office / APK Container", category: "archive", match: (b) => hasPrefix(b, [0x50, 0x4b, 0x03, 0x04]) || hasPrefix(b, [0x50, 0x4b, 0x05, 0x06]) },
  { mime: "application/gzip", ext: ["gz", "tgz"], desc: "GZIP Compressed Archive", category: "archive", match: (b) => hasPrefix(b, [0x1f, 0x8b, 0x08]) },
  { mime: "application/x-elf", ext: ["elf", "so", "bin", "out"], desc: "Linux ELF Executable / Shared Object", category: "executable", match: (b) => hasPrefix(b, [0x7f, 0x45, 0x4c, 0x46]) },
  { mime: "application/vnd.microsoft.portable-executable", ext: ["exe", "dll", "sys"], desc: "Windows PE Executable (MZ)", category: "executable", match: (b) => hasPrefix(b, [0x4d, 0x5a]) },
  { mime: "application/x-sqlite3", ext: ["sqlite", "db", "sqlite3"], desc: "SQLite 3 Database", category: "database", match: (b) => hasPrefix(b, [0x53, 0x51, 0x4c, 0x69, 0x74, 0x65, 0x20, 0x66, 0x6f, 0x72, 0x6d, 0x61, 0x74, 0x20, 0x33, 0x00]) },
  { mime: "audio/wav", ext: ["wav"], desc: "RIFF WAVE Audio", category: "media", match: (b) => hasPrefix(b, [0x52, 0x49, 0x46, 0x46]) && hasPrefix(b, [0x57, 0x41, 0x56, 0x45], 8) },
  { mime: "video/mp4", ext: ["mp4", "m4a", "mov"], desc: "ISO Base Media (MP4/M4A)", category: "media", match: (b) => hasPrefix(b, [0x66, 0x74, 0x79, 0x70], 4) },
];

/**
 * Inspect raw file magic bytes to identify true file format and flag extension spoofing (e.g. an .exe disguised as .pdf).
 */
export function inspectFileSignature(bytes: Uint8Array, claimedFilename?: string): FileSignatureMatch {
  const claimedExt = claimedFilename?.includes(".")
    ? claimedFilename.split(".").pop()!.trim().toLowerCase()
    : "";

  for (const rule of RULES) {
    if (rule.match(bytes)) {
      const spoofed = Boolean(claimedExt && !rule.ext.includes(claimedExt));
      return {
        mime: rule.mime,
        extension: rule.ext[0],
        description: rule.desc,
        category: rule.category,
        spoofedExtension: spoofed,
      };
    }
  }

  return {
    mime: "application/octet-stream",
    extension: "bin",
    description: "Unknown Binary / Plain Text",
    category: "unknown",
    spoofedExtension: false,
  };
}
