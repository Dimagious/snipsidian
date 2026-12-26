import {
  BLOCK_MARKER_TRIGGER_MESSAGE,
  BLOCK_MARKER_TRIGGER_RE,
  SINGLE_STRUCTURAL_TRIGGER_MESSAGE,
  SINGLE_STRUCTURAL_TRIGGER_RE,
  TRIGGER_CHARSET_DESCRIPTION,
  TRIGGER_CHARSET_RE,
  TRIGGER_CHARSET_UNICODE_DESCRIPTION,
  isSelectionTrigger,
  isWordlessTrigger,
  RESERVED_TRIGGER,
  RESERVED_TRIGGER_MESSAGE,
  selectionCharsetProblem,
  matchesTriggerCharset,
} from "../engine/triggers";
import type { PackageData } from "./package-types";

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

/** Categories accepted by the submission validator (B-202). Union of the
 *  original list and the categories the official catalog actually uses. */
export const PACKAGE_CATEGORIES: readonly string[] = [
  // original submission categories
  "markdown", "programming", "academic", "business",
  "creative", "productivity", "language", "other",
  // categories used by the approved catalog
  "development", "emojis", "journaling", "obsidian",
  "research", "symbols", "utility", "work",
];

/** Maximum length of a single package tag before a warning (B-202). */
export const PACKAGE_MAX_TAG_LENGTH = 30;

export interface PackageValidationOptions {
  strictMode?: boolean;
  checkContent?: boolean;
  checkFormat?: boolean;
  checkNaming?: boolean;
}

/**
 * Validates a community package for quality and compliance
 */
export function validatePackage(
  packageData: PackageData,
  options: PackageValidationOptions = {}
): ValidationResult {
  const {
    strictMode = true,
    checkContent = true,
    checkFormat = true,
    checkNaming = true,
  } = options;

  const errors: string[] = [];
  const warnings: string[] = [];

  // Check if package data exists
  if (!packageData) {
    errors.push("Package data is missing");
    return { isValid: false, errors, warnings };
  }

  // Validate required fields
  if (checkFormat) {
    validateRequiredFields(packageData, errors);
  }

  // Validate package structure
  if (checkFormat) {
    validatePackageStructure(packageData, errors, warnings);
  }

  // Validate naming conventions
  if (checkNaming) {
    validateNamingConventions(packageData, errors);
  }

  // Validate content quality
  if (checkContent) {
    validateContentQuality(packageData, errors, warnings);
  }

  // Validate snippets
  validateSnippets(packageData, errors, warnings);

  // B-202: strict mode turns warnings into a failure; a false result must
  // always say why, so surface them as an error instead of an empty list.
  if (strictMode && errors.length === 0 && warnings.length > 0) {
    errors.push(`Strict mode: resolve ${warnings.length} warning(s): ${warnings.join("; ")}`);
  }

  const isValid = errors.length === 0;

  return { isValid, errors, warnings };
}

function validateRequiredFields(packageData: PackageData, errors: string[]) {
  const requiredFields = ["name", "version", "author", "description", "snippets"];
  
  for (const field of requiredFields) {
    if (!packageData[field]) {
      errors.push(`Required field '${field}' is missing`);
    }
  }
}

function validatePackageStructure(packageData: PackageData, errors: string[], warnings: string[]) {
  // Validate name
  if (packageData.name) {
    if (typeof packageData.name !== "string") {
      errors.push("Package name must be a string");
    } else if (packageData.name.length < 3 || packageData.name.length > 50) {
      errors.push("Package name must be between 3 and 50 characters");
    }
  }

  // Validate version
  if (packageData.version) {
    if (typeof packageData.version !== "string") {
      errors.push("Package version must be a string");
    } else if (!isValidSemanticVersion(packageData.version)) {
      errors.push("Package version must follow semantic versioning (e.g., '1.0.0')");
    }
  }

  // Validate author
  if (packageData.author) {
    if (typeof packageData.author !== "string") {
      errors.push("Package author must be a string");
    } else if (packageData.author.length < 3 || packageData.author.length > 50) {
      errors.push("Package author must be between 3 and 50 characters");
    }
  }

  // Validate description
  if (packageData.description) {
    if (typeof packageData.description !== "string") {
      errors.push("Package description must be a string");
    } else if (packageData.description.length < 10 || packageData.description.length > 200) {
      errors.push("Package description must be between 10 and 200 characters");
    }
  }

  // Validate category
  if (packageData.category) {
    if (!PACKAGE_CATEGORIES.includes(packageData.category)) {
      errors.push(`Invalid category. Must be one of: ${PACKAGE_CATEGORIES.join(", ")}`);
    }
  }

  // Validate tags
  if (packageData.tags) {
    if (!Array.isArray(packageData.tags)) {
      errors.push("Tags must be an array");
    } else if (packageData.tags.length < 2 || packageData.tags.length > 10) {
      warnings.push("Tags should be between 2 and 10 items");
    } else {
      for (const tag of packageData.tags) {
        if (typeof tag !== "string") {
          errors.push("All tags must be strings");
        } else if (tag.length < 2 || tag.length > PACKAGE_MAX_TAG_LENGTH) {
          warnings.push(`Tag '${tag}' should be between 2 and ${PACKAGE_MAX_TAG_LENGTH} characters`);
        }
      }
    }
  }

  // Validate license
  if (packageData.license) {
    const validLicenses = ["MIT", "GPL", "Apache", "BSD", "CC", "Other"];
    if (!validLicenses.includes(packageData.license)) {
      warnings.push(`License '${packageData.license}' is not a common license`);
    }
  }
}

function validateNamingConventions(packageData: PackageData, errors: string[]) {
  // Validate package name
  if (packageData.name) {
    // Literal space only (not \s: tabs/newlines are control chars). `&` is
    // used by catalog names such as "GTD & Productivity" (B-202).
    if (!/^[a-zA-Z0-9 _&-]+$/.test(packageData.name)) {
      errors.push("Package name can only contain letters, numbers, spaces, hyphens, underscores, and ampersands");
    }
  }

  // Validate author name
  if (packageData.author) {
    // Hyphen moved to end of character class to avoid escaping
    if (!/^[a-zA-Z0-9\s_-]+$/.test(packageData.author)) {
      errors.push("Author name can only contain letters, numbers, spaces, hyphens, and underscores");
    }
  }
}

function validateContentQuality(packageData: PackageData, _errors: string[], warnings: string[]) {
  // Check for inappropriate content
  const inappropriateWords = ["spam", "test", "dummy", "placeholder"];
  
  if (packageData.name) {
    for (const word of inappropriateWords) {
      if (packageData.name.toLowerCase().includes(word)) {
        warnings.push(`Package name contains potentially inappropriate word: '${word}'`);
      }
    }
  }

  if (packageData.description && typeof packageData.description === "string") {
    for (const word of inappropriateWords) {
      if (packageData.description.toLowerCase().includes(word)) {
        warnings.push(`Package description contains potentially inappropriate word: '${word}'`);
      }
    }
  }
}

function validateSnippets(packageData: PackageData, errors: string[], warnings: string[]) {
  if (!packageData.snippets) {
    errors.push("Package must contain snippets");
    return;
  }

  if (!Array.isArray(packageData.snippets)) {
    errors.push("Snippets must be an array");
    return;
  }

  if (packageData.snippets.length === 0) {
    errors.push("Package must contain at least one snippet");
    return;
  }

  if (packageData.snippets.length > 200) {
    warnings.push("Package contains more than 200 snippets, consider splitting");
  }

  const triggers = new Set<string>();
  const duplicates: string[] = [];

  for (let i = 0; i < packageData.snippets.length; i++) {
    const snippet = packageData.snippets[i];
    if (!snippet) {
      errors.push(`Snippet ${i + 1}: snippet is undefined or null`);
      continue;
    }
    const snippetErrors: string[] = [];
    const snippetWarnings: string[] = [];

    // Validate snippet structure
    if (!snippet.trigger) {
      snippetErrors.push(`Snippet ${i + 1}: trigger is missing`);
    } else if (typeof snippet.trigger !== "string") {
      snippetErrors.push(`Snippet ${i + 1}: trigger must be a string`);
    } else if (snippet.trigger.length < 1 || snippet.trigger.length > 50) {
      snippetErrors.push(`Snippet ${i + 1}: trigger must be between 1 and 50 characters`);
    } else if (!TRIGGER_CHARSET_RE.test(snippet.trigger)) {
      snippetErrors.push(`Snippet ${i + 1}: trigger can only contain ${TRIGGER_CHARSET_DESCRIPTION}`);
    } else if (SINGLE_STRUCTURAL_TRIGGER_RE.test(snippet.trigger)) {
      snippetErrors.push(`Snippet ${i + 1}: trigger "${snippet.trigger}" is not allowed: ${SINGLE_STRUCTURAL_TRIGGER_MESSAGE}`);
    } else {
      // Check for duplicate triggers
      if (triggers.has(snippet.trigger)) {
        duplicates.push(snippet.trigger);
      } else {
        triggers.add(snippet.trigger);
      }
    }

    if (!snippet.replace) {
      snippetErrors.push(`Snippet ${i + 1}: replacement is missing`);
    } else if (typeof snippet.replace !== "string") {
      snippetErrors.push(`Snippet ${i + 1}: replacement must be a string`);
    } else if (snippet.replace.length < 1 || snippet.replace.length > 10000) {
      snippetErrors.push(`Snippet ${i + 1}: replacement must be between 1 and 10000 characters`);
    }

    // Validate description
    if (snippet.description && typeof snippet.description !== "string") {
      snippetErrors.push(`Snippet ${i + 1}: description must be a string`);
    } else if (snippet.description && (snippet.description.length < 5 || snippet.description.length > 200)) {
      snippetWarnings.push(`Snippet ${i + 1}: description should be between 5 and 200 characters`);
    }

    // Validate keywords
    if (snippet.keywords) {
      if (!Array.isArray(snippet.keywords)) {
        snippetErrors.push(`Snippet ${i + 1}: keywords must be an array`);
      } else if (snippet.keywords.length > 10) {
        snippetWarnings.push(`Snippet ${i + 1}: should have no more than 10 keywords`);
      } else {
        for (const keyword of snippet.keywords) {
          if (typeof keyword !== "string") {
            snippetErrors.push(`Snippet ${i + 1}: all keywords must be strings`);
          } else if (keyword.length < 2 || keyword.length > 20) {
            snippetWarnings.push(`Snippet ${i + 1}: keyword '${keyword}' should be between 2 and 20 characters`);
          }
        }
      }
    }

    errors.push(...snippetErrors);
    warnings.push(...snippetWarnings);
  }

  // Add duplicate trigger warnings
  if (duplicates.length > 0) {
    errors.push(`Duplicate triggers found: ${duplicates.join(", ")}`);
  }
}

function isValidSemanticVersion(version: string): boolean {
  const semverRegex = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;
  return semverRegex.test(version);
}

/**
 * Validates a package file path and structure
 */
export function validatePackageFile(filePath: string): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Check file extension
  if (!filePath.endsWith('.yml') && !filePath.endsWith('.yaml')) {
    errors.push("Package file must have .yml or .yaml extension");
  }

  // Check file path structure
  const pathParts = filePath.split('/');
  if (pathParts.length < 2) {
    errors.push("Package file must be in a subdirectory");
  }

  const directory = pathParts[pathParts.length - 2];
  const validDirectories = ['approved', 'pending', 'rejected', 'templates'];
  if (directory && !validDirectories.includes(directory)) {
    errors.push(`Package file must be in one of: ${validDirectories.join(', ')}`);
  }

  // Check file name
  const fileName = pathParts[pathParts.length - 1];
  // Hyphen moved to end of character class to avoid escaping
  if (fileName && !/^[a-zA-Z0-9_-]+\.(yml|yaml)$/.test(fileName)) {
    errors.push("Package file name can only contain letters, numbers, hyphens, and underscores");
  }

  const isValid = errors.length === 0;
  return { isValid, errors, warnings };
}

/**
 * Validates package metadata for community submission
 */
export function validatePackageMetadata(packageData: PackageData): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Check for required metadata
  if (!packageData.author) {
    errors.push("Author is required for community packages");
  }

  if (!packageData.version) {
    errors.push("Version is required for community packages");
  }

  if (!packageData.license) {
    warnings.push("License is recommended for community packages");
  }

  if (!packageData.homepage) {
    warnings.push("Homepage is recommended for community packages");
  }

  // Check for appropriate content
  if (packageData.name && packageData.name.toLowerCase().includes('test')) {
    warnings.push("Package name contains 'test' - ensure this is not a test package");
  }

  const isValid = errors.length === 0;
  return { isValid, errors, warnings };
}

// ---------------------------------------------------------------------------
// Install-time validation
// ---------------------------------------------------------------------------

/** Maximum number of snippets a community package may install in one go.
 *  Bigger packages are almost certainly attacker-controlled bulk-dumps. */
export const INSTALL_MAX_SNIPPETS = 500;

/** Maximum replacement length per snippet at install time. Matches the
 *  submission-time cap in `validateSnippets`. */
export const INSTALL_MAX_REPLACEMENT_LEN = 10000;

/** Maximum trigger length at install time (and JSON import, S-014). */
export const INSTALL_MAX_TRIGGER_LEN = 50;

/** Maximum total bytes a single install may write to `settings.snippets`.
 *  Defence against a small `snippets` count with megabyte-sized replacements. */
export const INSTALL_MAX_TOTAL_BYTES = 2 * 1024 * 1024; // 2 MiB

/** Options of {@link validatePackageForInstall} (see its doc). */
export interface InstallValidationOptions {
  allowUnicode?: boolean;
  allowSelectionTriggers?: boolean;
  maxSnippets?: number;
}

/** Validates a community-package payload at install time. Runs on the
 *  runtime `PackageItem` shape (NOT the YAML submission shape). Catches
 *  attacker-controlled keys/values that bypassed the submission-time
 *  `validatePackage` (e.g. content fetched from a compromised GitHub
 *  repo or a forced direct call to `installPackage`).
 *
 *  Cross-references:
 *   - security S-002 (B-033): close the install-time bypass of validatePackage
 *   - security S-006: reject `/` in label + trigger to keep `splitKey` honest
 *     (trigger charset = `TRIGGER_CHARSET_RE`, shared with `validateSnippets`;
 *     excludes `/` `\\` `$` and separators, allows `- < > = + ~ * ^ | &`, B-171)
 *
 *  `options.allowUnicode` widens the trigger charset to every visible
 *  character a hand-added trigger may hold: Unicode letters, marks, numbers,
 *  symbols and emoji. Only the Text Snippets import opts in (the user's own
 *  library); community packs and every other caller keep the ASCII allowlist,
 *  because a look-alike letter or an invisible character in someone else's
 *  pack is a trigger the user cannot tell from another one, and because one
 *  trigger an older Snipsy rejects fails the whole pack there.
 *
 *  `options.allowSelectionTriggers` lets a trigger hold spaces and separators
 *  (`isSelectionTrigger`, B-257); each of its words has to pass the charset.
 *  Off for packs: their triggers are for typing, and an older Snipsy would
 *  refuse the whole pack.
 *
 *  `options.maxSnippets` replaces the count cap (default
 *  `INSTALL_MAX_SNIPPETS`). Only the first-run migration of the user's OWN
 *  Text Snippets file lifts it (S-010 precedent: a count cap would break
 *  legitimate large libraries); every other caller keeps 500. The per-entry
 *  and total-size limits are never lifted.
 */
export function validatePackageForInstall(
  pkg: { label: string; snippets?: { [trigger: string]: string } },
  options: InstallValidationOptions = {}
): ValidationResult {
  const maxSnippets = options.maxSnippets ?? INSTALL_MAX_SNIPPETS;
  const allowUnicode = options.allowUnicode === true;
  const errors: string[] = [];
  const warnings: string[] = [];

  // Label
  if (!pkg.label || typeof pkg.label !== "string") {
    errors.push("Package label is missing");
    return { isValid: false, errors, warnings };
  }
  if (pkg.label.length < 1 || pkg.label.length > 50) {
    errors.push("Package label must be between 1 and 50 characters");
  }
  if (pkg.label.includes("/") || pkg.label.includes("\\")) {
    errors.push("Package label cannot contain '/' or '\\'");
  }

  // Snippets bag
  const snippets = pkg.snippets ?? {};
  const entries = Object.entries(snippets);

  if (entries.length === 0) {
    errors.push("Package has no snippets to install");
    return { isValid: false, errors, warnings };
  }

  if (entries.length > maxSnippets) {
    errors.push(
      `Package has ${entries.length} snippets, exceeds limit of ${maxSnippets}`
    );
  }

  let totalBytes = 0;
  for (const [trigger, replacement] of entries) {
    if (typeof trigger !== "string" || trigger.length === 0) {
      errors.push("Trigger must be a non-empty string");
      continue;
    }
    if (trigger.length > INSTALL_MAX_TRIGGER_LEN) {
      errors.push(`Trigger "${truncate(trigger)}" exceeds ${INSTALL_MAX_TRIGGER_LEN} characters`);
      continue;
    }
    if (SINGLE_STRUCTURAL_TRIGGER_RE.test(trigger)) {
      errors.push(`Trigger "${trigger}" is not allowed: ${SINGLE_STRUCTURAL_TRIGGER_MESSAGE}`);
      continue;
    }
    if (allowUnicode && BLOCK_MARKER_TRIGGER_RE.test(trigger)) {
      errors.push(`Trigger "${trigger}" is not allowed: ${BLOCK_MARKER_TRIGGER_MESSAGE}`);
      continue;
    }
    if (trigger === RESERVED_TRIGGER) {
      errors.push(`Trigger "${trigger}" is not allowed: ${RESERVED_TRIGGER_MESSAGE}`);
      continue;
    }
    if (options.allowSelectionTriggers === true && (isSelectionTrigger(trigger) || isWordlessTrigger(trigger))) {
      const problem = selectionCharsetProblem(trigger, allowUnicode);
      if (problem !== null) {
        errors.push(`Trigger "${truncate(trigger)}" ${problem}`);
        continue;
      }
    } else if (!matchesTriggerCharset(trigger, allowUnicode)) {
      errors.push(
        `Trigger "${truncate(trigger)}" can only contain ${
          allowUnicode ? TRIGGER_CHARSET_UNICODE_DESCRIPTION : TRIGGER_CHARSET_DESCRIPTION
        }`
      );
      continue;
    }

    if (typeof replacement !== "string") {
      errors.push(`Replacement for trigger "${truncate(trigger)}" must be a string`);
      continue;
    }
    if (replacement.length > INSTALL_MAX_REPLACEMENT_LEN) {
      errors.push(
        `Replacement for "${truncate(trigger)}" is ${replacement.length} chars, exceeds limit of ${INSTALL_MAX_REPLACEMENT_LEN}`
      );
      continue;
    }

    totalBytes += trigger.length + replacement.length;
  }

  if (totalBytes > INSTALL_MAX_TOTAL_BYTES) {
    errors.push(
      `Package total size ${totalBytes} bytes exceeds limit of ${INSTALL_MAX_TOTAL_BYTES}`
    );
  }

  return { isValid: errors.length === 0, errors, warnings };
}

/** Truncate noisy trigger strings in error messages so a malicious
 *  package can't flood a `Notice` toast with attacker-controlled text. */
function truncate(s: string, max = 40): string {
  if (s.length <= max) return s;
  return s.slice(0, max) + "…";
}

