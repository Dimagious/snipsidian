import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import type { PackageData } from "./package-types";
import { RESERVED_TRIGGER_MESSAGE, TRIGGER_CHARSET_DESCRIPTION } from "../engine/triggers";
import {
  validatePackage,
  validatePackageFile,
  validatePackageMetadata,
  validatePackageForInstall,
  INSTALL_MAX_SNIPPETS,
  INSTALL_MAX_REPLACEMENT_LEN,
  PACKAGE_CATEGORIES,
  PACKAGE_MAX_TAG_LENGTH,
} from "./package-validator";

/** Package files are user-supplied JSON or YAML. These cases feed field types `PackageData` rules out, to check the validator reports them. */
function wrongShape(value: object): PackageData {
  return value as PackageData;
}

describe("package-validator", () => {
  describe("validatePackage", () => {
    it("should validate a correct package", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package for validation",
        category: "productivity",
        tags: ["test", "example"],
        license: "MIT",
        snippets: [
          {
            trigger: ":test",
            replace: "This is a test",
            description: "Test snippet",
            keywords: ["test", "example"]
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("should detect missing required fields", () => {
      const packageData = {
        name: "Test Package",
        // Missing version, author, description, snippets
      };

      const result = validatePackage(packageData);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("Required field 'version' is missing");
      expect(result.errors).toContain("Required field 'author' is missing");
      expect(result.errors).toContain("Required field 'description' is missing");
      expect(result.errors).toContain("Required field 'snippets' is missing");
    });

    it("should validate package name length", () => {
      const packageData = {
        name: "A", // Too short
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        snippets: []
      };

      const result = validatePackage(packageData);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("Package name must be between 3 and 50 characters");
    });

    it("should validate semantic version", () => {
      const packageData = {
        name: "Test Package",
        version: "invalid-version",
        author: "test-author",
        description: "A test package",
        snippets: []
      };

      const result = validatePackage(packageData);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("Package version must follow semantic versioning (e.g., '1.0.0')");
    });

    it("should validate category", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        category: "invalid-category",
        snippets: []
      };

      const result = validatePackage(packageData);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain(`Invalid category. Must be one of: ${PACKAGE_CATEGORIES.join(", ")}`);
    });

    it("should validate snippets", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        snippets: [
          {
            trigger: "", // Empty trigger
            replace: "This is a test"
          },
          {
            trigger: ":test",
            replace: "" // Empty replacement
          }
        ]
      };

      const result = validatePackage(packageData);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("Snippet 1: trigger is missing");
      expect(result.errors).toContain("Snippet 2: replacement is missing");
    });

    it("should detect duplicate triggers", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        snippets: [
          {
            trigger: ":test",
            replace: "First test"
          },
          {
            trigger: ":test", // Duplicate
            replace: "Second test"
          }
        ]
      };

      const result = validatePackage(packageData);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("Duplicate triggers found: :test");
    });

    it("should validate trigger format", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        snippets: [
          {
            trigger: ":test with spaces", // Invalid characters
            replace: "This is a test"
          }
        ]
      };

      const result = validatePackage(packageData);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("Snippet 1: trigger can only contain letters, numbers, colons, underscores, and the symbols - < > = + ~ * ^ | &");
    });

    it("should not warn about missing optional fields", () => {
      const packageData = {
        name: "Sample Pack",
        version: "1.0.0",
        author: "sample-author",
        description: "A sample package",
        snippets: [
          {
            trigger: ":smp",
            replace: "Sample text"
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.isValid).toBe(true);
      expect(result.warnings).toEqual([]);
      expect(validatePackage(packageData).isValid).toBe(true);
    });

    it("should warn about inappropriate content", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "This is a test package with spam content",
        snippets: [
          {
            trigger: ":test",
            replace: "This is a test"
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.isValid).toBe(true);
      expect(result.warnings).toContain("Package description contains potentially inappropriate word: 'spam'");
    });
  });

  describe("validatePackageFile", () => {
    it("should validate correct file path", () => {
      const result = validatePackageFile("community-packages/approved/test-package.yml");
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("should reject invalid file extension", () => {
      const result = validatePackageFile("community-packages/approved/test-package.txt");
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("Package file must have .yml or .yaml extension");
    });

    it("should reject invalid directory", () => {
      const result = validatePackageFile("invalid-directory/test-package.yml");
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("Package file must be in one of: approved, pending, rejected, templates");
    });

    it("should reject invalid file name", () => {
      const result = validatePackageFile("community-packages/approved/test package.yml");
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("Package file name can only contain letters, numbers, hyphens, and underscores");
    });
  });

  describe("validatePackageMetadata", () => {
    it("should validate correct metadata", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        license: "MIT",
        homepage: "https://github.com/test/package"
      };

      const result = validatePackageMetadata(packageData);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("should require author for community packages", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        description: "A test package"
      };

      const result = validatePackageMetadata(packageData);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("Author is required for community packages");
    });

    it("should require version for community packages", () => {
      const packageData = {
        name: "Test Package",
        author: "test-author",
        description: "A test package"
      };

      const result = validatePackageMetadata(packageData);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("Version is required for community packages");
    });

    it("should warn about missing optional metadata", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package"
      };

      const result = validatePackageMetadata(packageData);
      expect(result.isValid).toBe(true);
      expect(result.warnings).toContain("License is recommended for community packages");
      expect(result.warnings).toContain("Homepage is recommended for community packages");
    });

    it("should warn about test packages", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package"
      };

      const result = validatePackageMetadata(packageData);
      expect(result.isValid).toBe(true);
      expect(result.warnings).toContain("Package name contains 'test' - ensure this is not a test package");
    });
  });

  describe("snippet validation edge cases", () => {
    it("should validate snippet description length", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement",
            description: "ab" // Too short
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.warnings).toContain("Snippet 1: description should be between 5 and 200 characters");
    });

    it("should validate snippet description too long", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement",
            description: "a".repeat(201) // Too long
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.warnings).toContain("Snippet 1: description should be between 5 and 200 characters");
    });

    it("should validate keywords array", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement",
            keywords: "not-an-array" // Should be array
          }
        ]
      };

      const result = validatePackage(wrongShape(packageData), { strictMode: false });
      expect(result.errors).toContain("Snippet 1: keywords must be an array");
    });

    it("should validate too many keywords", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement",
            keywords: Array(11).fill("keyword") // Too many keywords
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.warnings).toContain("Snippet 1: should have no more than 10 keywords");
    });

    it("should validate keyword types", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement",
            keywords: ["valid", 123, "another"] // Mixed types
          }
        ]
      };

      const result = validatePackage(wrongShape(packageData), { strictMode: false });
      expect(result.errors).toContain("Snippet 1: all keywords must be strings");
    });

    it("should validate keyword length too short", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement",
            keywords: ["a"] // Too short
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.warnings).toContain("Snippet 1: keyword 'a' should be between 2 and 20 characters");
    });

    it("should validate keyword length too long", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement",
            keywords: ["a".repeat(21)] // Too long
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.warnings).toContain(`Snippet 1: keyword '${"a".repeat(21)}' should be between 2 and 20 characters`);
    });

    it("should validate empty snippets array", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        snippets: []
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.errors).toContain("Package must contain at least one snippet");
    });

    it("should warn about too many snippets", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        snippets: Array(201).fill({
          trigger: ":test",
          replace: "test replacement"
        })
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.warnings).toContain("Package contains more than 200 snippets, consider splitting");
    });

    it("should validate trigger length too long", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        snippets: [
          {
            trigger: "a".repeat(51), // Too long
            replace: "test replacement"
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.errors).toContain("Snippet 1: trigger must be between 1 and 50 characters");
    });

    it("should validate trigger with invalid characters", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        snippets: [
          {
            trigger: ":test@invalid", // Invalid characters
            replace: "test replacement"
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.errors).toContain("Snippet 1: trigger can only contain letters, numbers, colons, underscores, and the symbols - < > = + ~ * ^ | &");
    });

    it("should validate trigger as non-string", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        snippets: [
          {
            trigger: 123, // Not a string
            replace: "test replacement"
          }
        ]
      };

      const result = validatePackage(wrongShape(packageData), { strictMode: false });
      expect(result.errors).toContain("Snippet 1: trigger must be a string");
    });

    it("should validate author name with invalid characters", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test@author", // Invalid characters
        description: "A test package",
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement"
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.errors).toContain("Author name can only contain letters, numbers, spaces, hyphens, and underscores");
    });

    it("should validate package name with invalid characters", () => {
      const packageData = {
        name: "Test@Package", // Invalid characters
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement"
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.errors).toContain("Package name can only contain letters, numbers, spaces, hyphens, underscores, and ampersands");
    });

    it("should warn about inappropriate words in package name", () => {
      const packageData = {
        name: "Spam Package", // Contains "spam"
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement"
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.warnings).toContain("Package name contains potentially inappropriate word: 'spam'");
    });

    it("should warn about inappropriate words in description", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "This is a dummy package", // Contains "dummy"
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement"
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.warnings).toContain("Package description contains potentially inappropriate word: 'dummy'");
    });

    it("should validate snippets as non-array", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        snippets: "not-an-array" // Should be array
      };

      const result = validatePackage(wrongShape(packageData), { strictMode: false });
      expect(result.errors).toContain("Snippets must be an array");
    });

    it("should validate tag length too short", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        tags: ["valid", "a"], // One tag too short, but array has 2 items
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement"
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.warnings).toContain("Tag 'a' should be between 2 and 30 characters");
    });

    it("should validate tag length too long", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        tags: ["valid", "a".repeat(31)], // One tag too long, but array has 2 items
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement"
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.warnings).toContain(`Tag '${"a".repeat(31)}' should be between 2 and 30 characters`);
    });

    it("accepts a tag of exactly the maximum length without a warning", () => {
      const result = validatePackage({
        name: "Sample Pack", version: "1.0.0", author: "sample-author",
        description: "A sample package", tags: ["valid", "a".repeat(PACKAGE_MAX_TAG_LENGTH)],
        snippets: [{ trigger: ":smp", replace: "x" }],
      }, { strictMode: false });
      expect(PACKAGE_MAX_TAG_LENGTH).toBe(30);
      expect(result.warnings).toEqual([]);
    });

    it("should validate tag as non-string", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        tags: ["valid", 123, "another"], // Mixed types
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement"
          }
        ]
      };

      const result = validatePackage(wrongShape(packageData), { strictMode: false });
      expect(result.errors).toContain("All tags must be strings");
    });

    it("should warn about uncommon license", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        license: "Custom License", // Not a common license
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement"
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.warnings).toContain("License 'Custom License' is not a common license");
    });

    it("should validate description as non-string", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: 123, // Not a string
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement"
          }
        ]
      };

      const result = validatePackage(wrongShape(packageData), { strictMode: false });
      expect(result.errors).toContain("Package description must be a string");
    });

    it("should validate description too short", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "short", // Too short
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement"
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.errors).toContain("Package description must be between 10 and 200 characters");
    });

    it("should validate description too long", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "a".repeat(201), // Too long
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement"
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.errors).toContain("Package description must be between 10 and 200 characters");
    });

    it("should validate invalid category", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        category: "invalid-category",
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement"
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.errors).toContain(`Invalid category. Must be one of: ${PACKAGE_CATEGORIES.join(", ")}`);
    });

    it("should validate tags as non-array", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        tags: "not-an-array", // Should be array
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement"
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.errors).toContain("Tags must be an array");
    });

    it("should warn about too few tags", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        tags: ["single"], // Only one tag
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement"
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.warnings).toContain("Tags should be between 2 and 10 items");
    });

    it("should warn about too many tags", () => {
      const packageData = {
        name: "Test Package",
        version: "1.0.0",
        author: "test-author",
        description: "A test package",
        tags: Array(11).fill("tag"), // Too many tags
        snippets: [
          {
            trigger: ":test",
            replace: "test replacement"
          }
        ]
      };

      const result = validatePackage(packageData, { strictMode: false });
      expect(result.warnings).toContain("Tags should be between 2 and 10 items");
    });
  });

  // ---------------------------------------------------------------------
  // validatePackageForInstall — closes B-033 (install-time bypass) and
  // S-006 (slash in label/trigger). Boundary cases per ADR-0005:
  // a test should fail if the *contract* breaks, not just if a line is
  // unexecuted.
  // ---------------------------------------------------------------------

  describe("validatePackageForInstall", () => {
    const okPkg = () => ({
      label: "My Pack",
      snippets: { ":hi": "hello", ":br": "be right back" },
    });

    it("accepts a well-formed package", () => {
      const r = validatePackageForInstall(okPkg());
      expect(r.isValid).toBe(true);
      expect(r.errors).toEqual([]);
    });

    it("rejects a missing or non-string label", () => {
      const r1 = validatePackageForInstall({ label: "", snippets: { ":a": "x" } });
      expect(r1.isValid).toBe(false);
      expect(r1.errors[0]).toMatch(/label is missing/i);

      const r2 = validatePackageForInstall({ label: undefined as unknown as string, snippets: { ":a": "x" } });
      expect(r2.isValid).toBe(false);
    });

    it("rejects an empty snippets bag", () => {
      const r = validatePackageForInstall({ label: "Empty", snippets: {} });
      expect(r.isValid).toBe(false);
      expect(r.errors.join(" ")).toMatch(/no snippets/i);
    });

    it("rejects a snippets count over INSTALL_MAX_SNIPPETS", () => {
      const snippets: Record<string, string> = {};
      for (let i = 0; i <= INSTALL_MAX_SNIPPETS; i++) snippets[`t${i}`] = "x";
      const r = validatePackageForInstall({ label: "Huge", snippets });
      expect(r.isValid).toBe(false);
      expect(r.errors.join(" ")).toMatch(/exceeds limit of 500/);
    });

    it("accepts exactly INSTALL_MAX_SNIPPETS entries (boundary)", () => {
      const snippets: Record<string, string> = {};
      for (let i = 0; i < INSTALL_MAX_SNIPPETS; i++) snippets[`t${i}`] = "x";
      const r = validatePackageForInstall({ label: "Big", snippets });
      expect(r.isValid).toBe(true);
    });

    it("options.maxSnippets lifts ONLY the count cap (per-entry limits still hold)", () => {
      const snippets: Record<string, string> = {};
      for (let i = 0; i <= INSTALL_MAX_SNIPPETS; i++) snippets[`t${i}`] = "x";
      expect(validatePackageForInstall({ label: "Mine", snippets }, { maxSnippets: Infinity }).isValid).toBe(true);
      expect(validatePackageForInstall({ label: "Mine", snippets }, { maxSnippets: 10 }).errors.join(" ")).toMatch(/exceeds limit of 10/);
      const bad = validatePackageForInstall(
        { label: "Mine", snippets: { ...snippets, bad: "a".repeat(INSTALL_MAX_REPLACEMENT_LEN + 1) } },
        { maxSnippets: Infinity },
      );
      expect(bad.isValid).toBe(false);
    });

    it("rejects replacement over INSTALL_MAX_REPLACEMENT_LEN", () => {
      const r = validatePackageForInstall({
        label: "Big-replace",
        snippets: { ":big": "a".repeat(INSTALL_MAX_REPLACEMENT_LEN + 1) },
      });
      expect(r.isValid).toBe(false);
      expect(r.errors.join(" ")).toMatch(/exceeds limit of 10000/);
    });

    it("accepts replacement of exactly INSTALL_MAX_REPLACEMENT_LEN chars (boundary)", () => {
      const r = validatePackageForInstall({
        label: "Edge-replace",
        snippets: { ":edge": "a".repeat(INSTALL_MAX_REPLACEMENT_LEN) },
      });
      expect(r.isValid).toBe(true);
    });

    it("rejects '/' in the label (B-033 + S-006)", () => {
      const r = validatePackageForInstall({ label: "evil/label", snippets: { ":a": "x" } });
      expect(r.isValid).toBe(false);
      expect(r.errors.join(" ")).toMatch(/cannot contain '\/'/);
    });

    it("rejects '\\' in the label (Windows separator)", () => {
      const r = validatePackageForInstall({ label: "evil\\label", snippets: { ":a": "x" } });
      expect(r.isValid).toBe(false);
    });

    it("rejects '/' in a trigger (S-006: would corrupt splitKey)", () => {
      const r = validatePackageForInstall({ label: "Pack", snippets: { "evil/trigger": "x" } });
      expect(r.isValid).toBe(false);
      expect(r.errors.join(" ")).toMatch(/can only contain letters, numbers, colons, underscores, and the symbols/);
    });

    it("rejects whitespace in a trigger", () => {
      const r = validatePackageForInstall({ label: "Pack", snippets: { "two words": "x" } });
      expect(r.isValid).toBe(false);
    });

    it("rejects a control character in a trigger (S-002 RTL-override / zero-width unicode angle)", () => {
      const r = validatePackageForInstall({ label: "Pack", snippets: { "‮:legit": "x" } });
      expect(r.isValid).toBe(false);
    });

    it("rejects a non-string replacement (defence against malformed YAML)", () => {
      const r = validatePackageForInstall({
        label: "Pack",
        snippets: { ":a": 42 as unknown as string },
      });
      expect(r.isValid).toBe(false);
      expect(r.errors.join(" ")).toMatch(/must be a string/);
    });

    it("truncates noisy trigger strings in error messages", () => {
      const longTrigger = "x".repeat(200);
      const r = validatePackageForInstall({
        label: "Pack",
        snippets: { [longTrigger]: "x" },
      });
      // First error mentions the trigger but only the truncated form (≤40 chars + "…").
      const errMsg = r.errors[0] ?? "";
      expect(errMsg).toContain("…");
      expect(errMsg.length).toBeLessThan(longTrigger.length + 80);
    });

    it("rejects aggregate-size attack (low count, huge content)", () => {
      // 250 snippets of ~10000 chars each = ~2.5 MiB total, over the 2 MiB cap.
      const snippets: Record<string, string> = {};
      const big = "a".repeat(INSTALL_MAX_REPLACEMENT_LEN);
      for (let i = 0; i < 250; i++) snippets[`t${i}`] = big;
      const r = validatePackageForInstall({ label: "Aggregate", snippets });
      expect(r.isValid).toBe(false);
      expect(r.errors.join(" ")).toMatch(/total size/);
    });

    // ---- Gap-filling boundary cases (B-080) ----

    it("rejects a label longer than 50 characters (upper boundary)", () => {
      // Pinned at 50 by the validator. 51 should fail; 50 should pass.
      // Both directions matter so a future refactor that uses `>=`
      // instead of `>` (off-by-one) gets caught.
      const tooLong = "x".repeat(51);
      const r = validatePackageForInstall({
        label: tooLong,
        snippets: { ok: "value" },
      });
      expect(r.isValid).toBe(false);
      expect(r.errors.join(" ")).toMatch(/between 1 and 50/);
    });

    it("accepts a label of exactly 50 characters (upper boundary, valid side)", () => {
      const exact = "x".repeat(50);
      const r = validatePackageForInstall({
        label: exact,
        snippets: { ok: "value" },
      });
      expect(r.isValid).toBe(true);
    });

    it("rejects an empty-string trigger in the snippets bag", () => {
      // The snippets bag is `Record<string, string>`; the key type
      // makes JSON.parse handle this, but a hand-crafted YAML with
      // an empty string key reaches us. Catch it.
      const r = validatePackageForInstall({
        label: "EmptyKey",
        snippets: { "": "value", ok: "value" },
      });
      expect(r.isValid).toBe(false);
      expect(r.errors.join(" ")).toMatch(/non-empty string/);
    });

    it("accepts a trigger of exactly 50 characters (upper boundary, valid side)", () => {
      // 50 is the limit. Pin both sides so off-by-one regressions
      // surface.
      const trigger = "t".repeat(50);
      const r = validatePackageForInstall({
        label: "ExactTrigger",
        snippets: { [trigger]: "value" },
      });
      expect(r.isValid).toBe(true);
    });

    // B-171: symbol triggers
    it("accepts symbol triggers (->, <=, >=, +-, --, <->, ~=, =>, <<, >>, &x, *x, ||, ^2)", () => {
      const snippets: { [k: string]: string } = {};
      for (const t of ["->", "<=", ">=", "+-", "--", "<->", "~=", "=>", "<<", ">>", "&x", "*x", "||", "^2"]) {
        snippets[t] = "x";
      }
      const r = validatePackageForInstall({ label: "Typography", snippets });
      expect(r.errors).toEqual([]);
      expect(r.isValid).toBe(true);
    });

    it("rejects '\\', '$' and whitespace in triggers even next to symbols", () => {
      for (const bad of ["a\\b", "$x", "a b", "->/", "<-\\", "-\t>"]) {
        const r = validatePackageForInstall({ label: "Pack", snippets: { [bad]: "x" } });
        expect(r.isValid, JSON.stringify(bad)).toBe(false);
      }
    });

    it("rejects single structural triggers (- + * > |) at install and submission; `--` and `->` pass", () => {
      for (const t of ["-", "+", "*", ">", "|"]) {
        const inst = validatePackageForInstall({ label: "Pack", snippets: { [t]: "x" } });
        expect(inst.isValid, t).toBe(false);
        expect(inst.errors.join(" "), t).toMatch(/single -, \+, \*, > or \|/);
        const sub = validatePackage({
          name: "Test Package", version: "1.0.0", author: "test-author", description: "A test package",
          snippets: [{ trigger: t, replace: "x" }],
        }, { strictMode: false });
        expect(sub.errors.join(" "), t).toMatch(/single -, \+, \*, > or \|/);
      }
      for (const t of ["--", "->"]) {
        expect(validatePackageForInstall({ label: "Pack", snippets: { [t]: "x" } }).isValid, t).toBe(true);
      }
    });

    it("symbol triggers pass the submission-time validator and bad ones fail it", () => {
      const mk = (trigger: string) => validatePackage({
        name: "Test Package", version: "1.0.0", author: "test-author", description: "A test package",
        snippets: [{ trigger, replace: "x" }],
      }, { strictMode: false });
      expect(mk("->").errors.join(" ")).not.toMatch(/can only contain/);
      expect(mk("<=").errors.join(" ")).not.toMatch(/can only contain/);
      expect(mk("a/b").errors.join(" ")).toMatch(/can only contain/);
      expect(mk("a\\b").errors.join(" ")).toMatch(/can only contain/);
      expect(mk("$x").errors.join(" ")).toMatch(/can only contain/);
      expect(mk("a b").errors.join(" ")).toMatch(/can only contain/);
    });
  });

  describe("validatePackageForInstall: allowUnicode (Text Snippets import)", () => {
    const pkg = (trigger: string) => ({ label: "g", snippets: { [trigger]: "x" } });
    const opt = { allowUnicode: true };

    it("default call still rejects a Cyrillic trigger (community packs stay ASCII)", () => {
      const r = validatePackageForInstall(pkg("прив"));
      expect(r.isValid).toBe(false);
      expect(r.errors[0]).toMatch(/can only contain letters, numbers/);
    });

    it("an explicit false behaves like the default", () => {
      expect(validatePackageForInstall(pkg("прив"), { allowUnicode: false }).isValid).toBe(false);
    });

    it.each(["прив", "δ", "café", "日付", "cafe\u0301", ":прив", "a-б", "٣x"])(
      "accepts %s with the opt-in",
      (t) => {
        expect(validatePackageForInstall(pkg(t), opt).isValid).toBe(true);
      },
    );

    it.each(["@me", "#t", "50%", "\u{1F600}", "\u2764\uFE0F", "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}", "€", "→"])(
      "accepts %s with the opt-in, community packs still refuse it",
      (t) => {
        expect(validatePackageForInstall(pkg(t), opt).isValid).toBe(true);
        expect(validatePackageForInstall(pkg(t)).isValid).toBe(false);
      },
    );

    it.each(["#", "###", "%%"])("refuses the block marker %s with the opt-in, and says why", (t) => {
      const r = validatePackageForInstall(pkg(t), opt);
      expect(r.isValid).toBe(false);
      expect(r.errors[0]).toContain("Markdown headings");
    });

    it.each([
      ["backtick", "`x"],
      ["zero-width joiner", "a\u200Db"],
      ["zero-width space", "a\u200Bb"],
      ["bidi override", "a\u202Eb"],
      ["private-use marker", "a\uE002"],
      ["variation selector", "a\uFE0F"],
      ["combining grapheme joiner", "a\u034F"],
      ["Hangul filler U+115F", "a\u115F"],
      ["Hangul filler U+1160", "a\u1160"],
      ["Hangul filler U+3164", "a\u3164"],
      ["Hangul filler U+FFA0", "a\uFFA0"],
      ["Khmer invisible vowel U+17B4", "a\u17B4"],
      ["Khmer invisible vowel U+17B5", "a\u17B5"],
      ["Khitan filler U+16FE4", "a\u{16FE4}"],
      ["Brahmi number joiner U+1107F", "a\u{1107F}"],
      ["Duployan thick letter selector U+1BC9D", "a\u{1BC9D}"],
      ["Egyptian hieroglyph mirror U+13440", "a\u{13440}"],
      ["Mongolian selector U+180F (range end)", "a\u180F"],
      ["supplementary selector U+E01EF (range end)", "a\u{E01EF}"],
      ["Mongolian free variation selector", "a\u180B"],
      ["supplementary variation selector", "a\u{E0100}"],
      ["lone combining mark", "\u0301"],
      ["mark-leading trigger", "\u0301a"],
      ["enclosing mark", "a\u20DD"],
      ["space", "a b"],
      ["no-break space", "a\u00A0b"],
      ["slash", "a/b"],
      ["backslash", "a\\b"],
      ["dollar", "a$b"],
      ["period", "a.b"],
      ["control", "a\u0007"],
    ])("still rejects %s with the opt-in", (_n, t) => {
      expect(validatePackageForInstall(pkg(t), opt).isValid).toBe(false);
    });

    it("keeps the length cap and the single structural symbol rule", () => {
      expect(validatePackageForInstall(pkg("б".repeat(51)), opt).isValid).toBe(false);
      expect(validatePackageForInstall(pkg("б".repeat(50)), opt).isValid).toBe(true);
      expect(validatePackageForInstall(pkg("-"), opt).isValid).toBe(false);
    });

    it("the error for a rejected trigger names the wider charset", () => {
      const r = validatePackageForInstall(pkg("a.b"), opt);
      expect(r.errors[0]).toContain("letters of any language");
    });
  });

  describe("validatePackageForInstall: allowSelectionTriggers (B-257)", () => {
    const install = (trigger: string, options = {}) =>
      validatePackageForInstall({ label: "Mine", snippets: { [trigger]: "x" } }, options);

    it("refuses spaces and separators by default, as for packs", () => {
      expect(install("best regards").isValid).toBe(false);
      expect(install("e.g.", { allowUnicode: true }).isValid).toBe(false);
    });

    it("takes them when opted in, and still checks each word", () => {
      expect(install("best regards", { allowSelectionTriggers: true }).isValid).toBe(true);
      expect(install("e.g.", { allowSelectionTriggers: true }).isValid).toBe(true);
      expect(install("с уважением", { allowSelectionTriggers: true, allowUnicode: true }).isValid).toBe(true);
      expect(install("с уважением", { allowSelectionTriggers: true }).errors).toEqual([
        `Trigger "с уважением" has the word "с", which can only contain ${TRIGGER_CHARSET_DESCRIPTION}`,
      ]);
      expect(install("a b/c", { allowSelectionTriggers: true }).isValid).toBe(false);
    });

    it("a trigger with only spaces and punctuation is refused, and says so", () => {
      for (const bare of ["...", "()", "?!"]) {
        expect(install(bare, { allowSelectionTriggers: true }).errors).toEqual([
          `Trigger "${bare}" has only spaces and punctuation, no letter, number or symbol`,
        ]);
      }
    });

    it("a colon inside a word (a:b) is valid with the default options, packs and Espanso included", () => {
      expect(install("a:b").isValid).toBe(true);
      expect(install("a:b", { allowUnicode: true }).isValid).toBe(true);
    });

    it("the reserved name gets its own reason, whatever the options", () => {
      const reason = `Trigger "snipsy patterns" is not allowed: ${RESERVED_TRIGGER_MESSAGE}`;
      expect(install("snipsy patterns").errors).toEqual([reason]);
      expect(install("snipsy patterns", { allowSelectionTriggers: true, allowUnicode: true }).errors).toEqual([reason]);
    });
  });

  describe("catalog compatibility (B-202)", () => {
    const dir = join(__dirname, "__fixtures__", "catalog");
    const files = readdirSync(dir).filter((f) => f.endsWith(".yml"));

    const base = (over: Record<string, unknown> = {}): PackageData => ({
      name: "Sample Pack",
      version: "1.0.0",
      author: "sample-author",
      description: "A sample package for tests",
      category: "other",
      tags: ["one", "two"],
      license: "MIT",
      homepage: "https://example.com",
      snippets: [{ trigger: ":a", replace: "b" }],
      ...over,
    });

    it("fixture dir holds every approved catalog pack", () => {
      expect(files.length).toBe(13);
    });

    it.each(files)("accepts approved pack %s (default strict and non-strict)", (file) => {
      const data = parseYaml(readFileSync(join(dir, file), "utf8")) as PackageData;
      for (const opts of [undefined, { strictMode: false }]) {
        const result = validatePackage(data, opts);
        expect(result.errors).toEqual([]);
        expect(result.warnings).toEqual([]);
        expect(result.isValid).toBe(true);
      }
    });

    it.each(PACKAGE_CATEGORIES.map((c) => [c]))("accepts category %s", (category) => {
      expect(validatePackage(base({ category }), { strictMode: false }).errors).toEqual([]);
    });

    it("keeps the catalog categories in the allowlist", () => {
      for (const c of ["development", "emojis", "journaling", "markdown", "obsidian",
        "productivity", "research", "symbols", "utility", "work"]) {
        expect(PACKAGE_CATEGORIES).toContain(c);
      }
    });

    it("rejects an unknown category and lists the allowed values", () => {
      const result = validatePackage(base({ category: "bogus" }), { strictMode: false });
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain(`Invalid category. Must be one of: ${PACKAGE_CATEGORIES.join(", ")}`);
    });

    it("accepts '&' in the package name", () => {
      expect(validatePackage(base({ name: "GTD & Productivity" }), { strictMode: false }).errors).toEqual([]);
    });

    it.each(["Bad <b>", "a/b pack", "a\\b pack", "Tab\tName", "New\nLine", "Nul\u0000Name"])(
      "still rejects name %j",
      (name) => {
        const result = validatePackage(base({ name }), { strictMode: false });
        expect(result.isValid).toBe(false);
        expect(result.errors.join(" ")).toMatch(/Package name can only contain/);
      }
    );

    it("still enforces the name length limit with '&'", () => {
      const result = validatePackage(base({ name: "&".repeat(51) }));
      expect(result.errors).toContain("Package name must be between 3 and 50 characters");
    });

    it("explains a strict-mode failure caused only by warnings", () => {
      const result = validatePackage(base({ tags: ["x"] }));
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors[0]).toMatch(/^Strict mode: resolve \d+ warning/);
    });

    it("never returns isValid=false with an empty errors list", () => {
      const cases: PackageData[] = [
        base(), base({ homepage: undefined }), base({ tags: ["x"] }),
        base({ category: "nope" }), base({ name: "" }),
      ];
      for (const strictMode of [true, false]) {
        for (const c of cases) {
          const r = validatePackage(c, { strictMode });
          if (!r.isValid) expect(r.errors.length).toBeGreaterThan(0);
        }
      }
    });
  });
});
