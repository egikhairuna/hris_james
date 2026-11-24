// Photo Storage and Processing Service (Personal Data / UU PDP Compliant)
// Accepts jpeg, png, webp up to 5 MB, verifies magic bytes, strips EXIF,
// resizes with sharp to 512x512 full and 128x128 thumbnail, and re-encodes to WebP.
// Governing Rule: R-02 (no em dashes)

import fs from "fs";
import path from "path";
import sharp from "sharp";
import { logger } from "@/lib/logger";

const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export function getUploadsDirectory(): string {
  if (process.env.UPLOADS_DIR) {
    return process.env.UPLOADS_DIR;
  }
  // If running in Linux container with /data/uploads mounted and writable
  if (process.platform !== "win32") {
    try {
      if (!fs.existsSync("/data/uploads")) {
        fs.mkdirSync("/data/uploads", { recursive: true });
      }
      fs.accessSync("/data/uploads", fs.constants.W_OK);
      return "/data/uploads";
    } catch {
      // Fallback to local project directory
    }
  }

  const localDir = path.resolve(process.cwd(), "data", "uploads");
  if (!fs.existsSync(localDir)) {
    fs.mkdirSync(localDir, { recursive: true });
  }
  return localDir;
}

export type SupportedPhotoFormat = "jpeg" | "png" | "webp";

/**
 * Validates file buffer length and binary magic bytes to prevent MIME spoofing.
 */
export function validatePhotoBuffer(buffer: Buffer): {
  valid: boolean;
  format?: SupportedPhotoFormat;
  error?: string;
} {
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: "File foto kosong." };
  }

  if (buffer.length > MAX_PHOTO_SIZE_BYTES) {
    return { valid: false, error: "Ukuran foto melebihi batas maksimum 5 MB." };
  }

  // Check JPEG magic bytes: FF D8 FF
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { valid: true, format: "jpeg" };
  }

  // Check PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { valid: true, format: "png" };
  }

  // Check WebP magic bytes: RIFF (bytes 0-3) and WEBP (bytes 8-11)
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return { valid: true, format: "webp" };
  }

  return {
    valid: false,
    error: "Format file tidak didukung. Harap unggah format JPG, PNG, atau WebP yang valid.",
  };
}

/**
 * Strips EXIF metadata, crops to square, resizes to full (512x512) and thumb (128x128),
 * re-encodes to webp, and saves to the storage volume.
 */
export async function processAndSavePhoto(
  employeeId: string,
  rawBuffer: Buffer
): Promise<{ photoPath: string; fullPath: string; thumbPath: string }> {
  const validation = validatePhotoBuffer(rawBuffer);
  if (!validation.valid) {
    throw new Error(validation.error || "Validasi file foto gagal.");
  }

  const uploadDir = getUploadsDirectory();
  const timestamp = Date.now();
  const fileKey = `${employeeId}_${timestamp}`;

  const fullFileName = `${fileKey}_full.webp`;
  const thumbFileName = `${fileKey}_thumb.webp`;

  const fullFilePath = path.join(uploadDir, fullFileName);
  const thumbFilePath = path.join(uploadDir, thumbFileName);

  // Resize full: 512x640 center (4:5 aspect ratio), webp 85% quality, strip EXIF (.rotate() respects orientation)
  const fullWebpBuffer = await sharp(rawBuffer)
    .rotate()
    .resize(512, 640, { fit: "cover", position: "center" })
    .webp({ quality: 85 })
    .toBuffer();

  // Resize thumb: 128x160 center (4:5 aspect ratio), webp 80% quality
  const thumbWebpBuffer = await sharp(rawBuffer)
    .rotate()
    .resize(128, 160, { fit: "cover", position: "center" })
    .webp({ quality: 80 })
    .toBuffer();

  await Promise.all([
    fs.promises.writeFile(fullFilePath, fullWebpBuffer),
    fs.promises.writeFile(thumbFilePath, thumbWebpBuffer),
  ]);

  logger.info(
    { employeeId, fileKey, uploadDir },
    "Successfully processed and stored employee photo in webp format"
  );

  return {
    photoPath: fileKey,
    fullPath: fullFilePath,
    thumbPath: thumbFilePath,
  };
}

/**
 * Returns the absolute path of an existing photo file, or null if it does not exist.
 */
export function getPhotoFilePath(
  photoPath: string,
  size: "thumb" | "full" = "thumb"
): string | null {
  if (!photoPath || photoPath.trim() === "") {
    return null;
  }

  // Disallow directory traversal characters
  const sanitizedKey = path.basename(photoPath.trim());
  const uploadDir = getUploadsDirectory();
  const targetFileName = `${sanitizedKey}_${size}.webp`;
  const targetFilePath = path.join(uploadDir, targetFileName);

  if (fs.existsSync(targetFilePath)) {
    return targetFilePath;
  }

  return null;
}

/**
 * Safely removes stored full and thumbnail photo files from disk.
 */
export async function deletePhotoFiles(photoPath: string | null): Promise<void> {
  if (!photoPath || photoPath.trim() === "") {
    return;
  }

  const sanitizedKey = path.basename(photoPath.trim());
  const uploadDir = getUploadsDirectory();

  const filesToDelete = [
    path.join(uploadDir, `${sanitizedKey}_full.webp`),
    path.join(uploadDir, `${sanitizedKey}_thumb.webp`),
  ];

  for (const f of filesToDelete) {
    try {
      if (fs.existsSync(f)) {
        await fs.promises.unlink(f);
      }
    } catch (err) {
      logger.warn({ err, file: f }, "Failed to delete photo file from storage");
    }
  }
}
