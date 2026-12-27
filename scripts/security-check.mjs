#!/usr/bin/env node
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const IGNORE_DIRS = new Set([".git", "node_modules", "dist", "dev-dist", "coverage"]);
const IGNORE_FILES = new Set(["package-lock.json", "scripts/security-check.mjs"]);

const FORBIDDEN_PATTERNS = [
  { name: "Supabase service_role key", regex: /sb_secret_[A-Za-z0-9_-]{16,}/ },
  { name: "Hardcoded JWT token", regex: /eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/ },
  { name: "Hardcoded Mistral API key", regex: /MISTRAL_API_KEY\s*[:=]\s*["'][A-Za-z0-9_-]{20,}["']/ },
  { name: "Bcrypt password/access hash", regex: /\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}/ },
  { name: "Private key block", regex: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { name: "Personal email address", regex: /[a-zA-Z0-9._%+-]+@(gmail|icloud|outlook|hotmail|yahoo|proton)\.[a-z]{2,}/i },
];

const violations = [];

// 1. Check git-tracked files for forbidden env files
try {
  const tracked = execSync("git ls-files", { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .filter(Boolean);
  for (const rel of tracked) {
    const base = path.basename(rel);
    if (base === ".env" || /^\.env\.(?!example$)/.test(base)) {
      violations.push(`Forbidden env file tracked in git: ${rel}`);
    }
  }
} catch {
  // Outside git repo: ignore
}

// 2. Scan source files for forbidden secrets/personal data
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    const rel = path.relative(ROOT, full);

    if (entry.isDirectory()) {
      walk(full);
      continue;
    }

    if (entry.name.startsWith(".env") && entry.name !== ".env.example") continue;
    if (IGNORE_FILES.has(rel)) continue;
    if (!/\.(ts|tsx|js|mjs|cjs|json|sql|html|css|md|yml|yaml)$/i.test(entry.name)) continue;

    const content = fs.readFileSync(full, "utf8");
    for (const rule of FORBIDDEN_PATTERNS) {
      if (rule.regex.test(content)) {
        violations.push(`${rule.name} detected in ${rel}`);
      }
    }
  }
}

walk(ROOT);

if (violations.length > 0) {
  console.error("Security hygiene check FAILED:");
  for (const v of violations) console.error("  -", v);
  process.exit(1);
}

console.log("Security hygiene check PASSED: no secrets, tracked env files, or personal data detected.");
