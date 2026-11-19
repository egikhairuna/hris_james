import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

describe("Anti Slop Hard Gates", () => {
  it("verifies zero em dashes in src/ UI copy (R-02 Hard Gate)", () => {
    const srcDir = path.resolve(__dirname, "../src");

    function scanFiles(dir: string): string[] {
      const results: string[] = [];
      const list = fs.readdirSync(dir);
      for (const file of list) {
        const fullPath = path.join(dir, file);
        const stat = fs.statSync(fullPath);
        if (stat.isDirectory()) {
          results.push(...scanFiles(fullPath));
        } else if (file.endsWith(".ts") || file.endsWith(".tsx")) {
          results.push(fullPath);
        }
      }
      return results;
    }

    const tsFiles = scanFiles(srcDir);
    const violations: { file: string; line: number; text: string }[] = [];

    for (const file of tsFiles) {
      const content = fs.readFileSync(file, "utf-8");
      const lines = content.split("\n");
      lines.forEach((line, index) => {
        // Exclude comments that cite the rule itself
        if (line.includes("// Governing Rule: R-02") || line.includes("R-02")) {
          return;
        }
        if (line.includes("—")) {
          violations.push({
            file: path.relative(path.resolve(__dirname, ".."), file),
            line: index + 1,
            text: line.trim(),
          });
        }
      });
    }

    expect(violations).toEqual([]);
  });
});
