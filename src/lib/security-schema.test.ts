import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  "supabase/migrations/20261227000001_initial_me_schema.sql",
);

const EDGE_FN_PATH = path.resolve(
  process.cwd(),
  "supabase/functions/me-assistant/index.ts",
);

describe("Database RLS & Security Architecture Verification", () => {
  const sql = fs.readFileSync(MIGRATION_PATH, "utf8");
  const edgeFn = fs.readFileSync(EDGE_FN_PATH, "utf8");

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

  it("enables Row Level Security on every private table", () => {
    for (const table of tables) {
      expect(sql).toContain(`alter table public.${table} enable row level security;`);
    }
  });

  it("uses optimized (select auth.uid()) RLS checks and never deprecated auth.role()", () => {
    expect(sql).toContain("(select auth.uid())");
    expect(sql).not.toContain("auth.role()");
    expect(sql).not.toContain("user_metadata");
  });

  it("secures private storage bucket me-attachments with SELECT, INSERT, UPDATE, and DELETE policies", () => {
    expect(sql).toContain("'me-attachments'");
    expect(sql).toContain("me_attachments_select_own");
    expect(sql).toContain("me_attachments_insert_own");
    expect(sql).toContain("me_attachments_update_own");
    expect(sql).toContain("me_attachments_delete_own");
  });

  it("keeps Mistral API key strictly server-side and never uses service_role in me-assistant", () => {
    expect(edgeFn).toContain('Deno.env.get("MISTRAL_API_KEY")');
    expect(edgeFn).toContain("supabase.auth.getUser()");
    expect(edgeFn).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
  });
});
