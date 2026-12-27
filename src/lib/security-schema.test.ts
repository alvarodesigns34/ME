import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const INITIAL_MIGRATION_PATH = path.resolve(
  process.cwd(),
  "supabase/migrations/20261227000001_initial_me_schema.sql",
);
const GATE_MIGRATION_PATH = path.resolve(
  process.cwd(),
  "supabase/migrations/20261227000002_access_gate_and_hardening.sql",
);
const ZERO_TRUST_MIGRATION_PATH = path.resolve(
  process.cwd(),
  "supabase/migrations/20261227000003_zero_trust_gate_rpcs.sql",
);
const HARDENING_MIGRATION_PATH = path.resolve(
  process.cwd(),
  "supabase/migrations/20261227000004_audit_security_hardening.sql",
);
const ASSISTANT_FN_PATH = path.resolve(
  process.cwd(),
  "supabase/functions/me-assistant/index.ts",
);
const GATE_FN_PATH = path.resolve(
  process.cwd(),
  "supabase/functions/me-gate/index.ts",
);

describe("Database RLS, Access Gate & Zero-Trust Security Architecture", () => {
  const sqlInit = fs.readFileSync(INITIAL_MIGRATION_PATH, "utf8");
  const sqlGate = fs.readFileSync(GATE_MIGRATION_PATH, "utf8");
  const sqlZeroTrust = fs.readFileSync(ZERO_TRUST_MIGRATION_PATH, "utf8");
  const sqlHardening = fs.readFileSync(HARDENING_MIGRATION_PATH, "utf8");
  const assistantFn = fs.readFileSync(ASSISTANT_FN_PATH, "utf8");
  const gateFn = fs.readFileSync(GATE_FN_PATH, "utf8");

  const tables = [
    "profiles",
    "categories",
    "projects",
    "ideas",
    "goals",
    "goal_projects",
    "milestones",
    "tasks",
    "transactions",
    "subscriptions",
    "activity_entries",
    "ai_conversations",
    "ai_messages",
  ];

  it("enables Row Level Security on every private table and enforces is_authorized_user()", () => {
    for (const table of tables) {
      expect(sqlInit).toContain(`alter table public.${table} enable row level security;`);
    }
    expect(sqlGate).toContain("private.is_authorized_user()");
    expect(sqlGate).toContain("trg_guard_profile_insert_auth");
    expect(sqlGate).toContain("trg_guard_profile_update_auth");
  });

  it("uses optimized (select auth.uid()) RLS checks and never deprecated auth.role()", () => {
    expect(sqlInit).toContain("(select auth.uid())");
    expect(sqlInit).not.toContain("auth.role()");
    expect(sqlGate).not.toContain("auth.role()");
    expect(sqlInit).not.toContain("user_metadata");
  });

  it("restricts all SECURITY DEFINER gate & rate-limit RPCs strictly to service_role with advisory locks", () => {
    expect(sqlZeroTrust).toContain(
      "revoke all on function public.me_internal_verify_gate(text, text) from public, anon, authenticated;",
    );
    expect(sqlZeroTrust).toContain(
      "revoke all on function public.me_internal_authorize_user(uuid, text, text) from public, anon, authenticated;",
    );
    expect(sqlZeroTrust).toContain(
      "revoke all on function public.me_internal_consume_ai_rate_limit(uuid) from public, anon, authenticated;",
    );
    expect(sqlHardening).toContain("pg_advisory_xact_lock");
    expect(sqlHardening).toContain("alter table private.app_access_gate enable row level security;");
    expect(sqlHardening).toContain("projects_cover_image_url_https_check");
  });

  it("never stores any plaintext access key or hash inside public migration files", () => {
    const combinedSql = `${sqlInit}\n${sqlGate}\n${sqlZeroTrust}\n${sqlHardening}`;
    expect(combinedSql).not.toContain("$2a$");
    expect(combinedSql).not.toContain("$2b$");
    expect(combinedSql).not.toContain("insert into private.app_access_gate");
  });

  it("protects Mistral credits and enforces untrusted Origin 403, trusted IP HMAC, and atomic DB confirm_action", () => {
    expect(assistantFn).toContain('Deno.env.get("MISTRAL_API_KEY")');
    expect(assistantFn).toContain("supabase.auth.getUser()");
    expect(assistantFn).toContain("profileGate.is_authorized !== true");
    expect(assistantFn).toContain("me_internal_consume_ai_rate_limit");
    expect(assistantFn).toContain('.eq("action_status", "pending")');
    expect(assistantFn).toContain('mode === "cancel_action"');
    expect(assistantFn).toContain("AbortSignal.timeout");

    expect(gateFn).toContain("me_internal_verify_gate");
    expect(gateFn).toContain("me_internal_authorize_user");
    expect(gateFn).toContain('name: "HMAC"');
    expect(gateFn).toContain("Origen no permitido.");
    expect(gateFn.toLowerCase()).not.toContain('headers.get("user-agent")');
    expect(gateFn.toLowerCase()).not.toContain("headers.get('user-agent')");
  });
});
