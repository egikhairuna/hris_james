import { describe, it, expect } from "vitest";
import { validatePhotoBuffer } from "@/lib/photo-storage";
import { calculateTenure, getCurrentWibMonth } from "@/lib/employee-utils";

describe("Milestone F3: Employees Photo, Tenure & Profile Logic", () => {
  describe("1. Photo Buffer Validation (Magic Bytes & Size)", () => {
    it("accepts valid JPEG magic bytes (FF D8 FF)", () => {
      const jpegBuffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
      const res = validatePhotoBuffer(jpegBuffer);
      expect(res.valid).toBe(true);
      expect(res.format).toBe("jpeg");
    });

    it("accepts valid PNG magic bytes (89 50 4E 47 0D 0A 1A 0A)", () => {
      const pngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
      const res = validatePhotoBuffer(pngBuffer);
      expect(res.valid).toBe(true);
      expect(res.format).toBe("png");
    });

    it("accepts valid WebP magic bytes (RIFF .... WEBP)", () => {
      const webpBuffer = Buffer.from([
        0x52, 0x49, 0x46, 0x46, // RIFF
        0x20, 0x00, 0x00, 0x00, // length
        0x57, 0x45, 0x42, 0x50, // WEBP
        0x56, 0x50, 0x38, 0x20, // VP8
      ]);
      const res = validatePhotoBuffer(webpBuffer);
      expect(res.valid).toBe(true);
      expect(res.format).toBe("webp");
    });

    it("rejects non-image text files pretending to be images", () => {
      const textBuffer = Buffer.from("Hello world, this is a plain text file");
      const res = validatePhotoBuffer(textBuffer);
      expect(res.valid).toBe(false);
      expect(res.error).toContain("Format file tidak didukung");
    });

    it("rejects empty buffers", () => {
      const emptyBuffer = Buffer.alloc(0);
      const res = validatePhotoBuffer(emptyBuffer);
      expect(res.valid).toBe(false);
      expect(res.error).toBe("File foto kosong.");
    });

    it("rejects buffers exceeding 5 MB", () => {
      const oversizedBuffer = Buffer.alloc(5 * 1024 * 1024 + 1);
      // Put JPEG header
      oversizedBuffer[0] = 0xff;
      oversizedBuffer[1] = 0xd8;
      oversizedBuffer[2] = 0xff;

      const res = validatePhotoBuffer(oversizedBuffer);
      expect(res.valid).toBe(false);
      expect(res.error).toContain("5 MB");
    });
  });

  describe("2. Indonesian Tenure Calculation", () => {
    it("handles null or undefined join dates", () => {
      expect(calculateTenure(null)).toBe("Belum diatur");
      expect(calculateTenure("")).toBe("Belum diatur");
    });

    it("calculates tenure for recent joiner (< 1 bln)", () => {
      const today = new Date();
      expect(calculateTenure(today)).toBe("< 1 bln");
    });

    it("calculates tenure for months and years correctly", () => {
      const oneYearAgo = new Date();
      oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
      const tenure = calculateTenure(oneYearAgo);
      expect(tenure).toBe("1 thn");
    });
  });

  describe("3. WIB Current Month Resolution", () => {
    it("returns valid year and 1-based month matching WIB timezone", () => {
      const wib = getCurrentWibMonth();
      expect(wib.year).toBeGreaterThanOrEqual(2026);
      expect(wib.month).toBeGreaterThanOrEqual(1);
      expect(wib.month).toBeLessThanOrEqual(12);
    });
  });
});
