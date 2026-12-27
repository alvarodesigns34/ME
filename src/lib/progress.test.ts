import { describe, expect, it } from "vitest";
import { computeGoalProgress, computeProjectProgress } from "./progress";
import type { Goal, Milestone, Project, Task } from "../types/domain";

const baseProject: Project = {
  id: "proj-1",
  user_id: "u1",
  name: "ME App",
  description: "",
  cover_style: "ocean",
  cover_image_url: null,
  status: "activo",
  start_date: "2026-12-01",
  target_date: null,
  notes: "",
  source_idea_id: null,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
};

const baseGoal: Goal = {
  id: "goal-1",
  user_id: "u1",
  title: "Lanzar producto",
  description: "",
  category: "Personal",
  target_date: null,
  status: "activo",
  completed_at: null,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
};

describe("Real Progress Calculations", () => {
  it("returns 0% when an active project has no tasks or milestones (never arbitrary decorative values)", () => {
    const res = computeProjectProgress(baseProject, [], []);
    expect(res.percent).toBe(0);
    expect(res.hasTrackedWork).toBe(false);
  });

  it("calculates exact project progress from completed tasks and milestones", () => {
    const tasks: Task[] = [
      {
        id: "t1",
        user_id: "u1",
        title: "T1",
        description: "",
        due_date: null,
        priority: "media",
        category: "Proyecto",
        project_id: "proj-1",
        goal_id: null,
        is_completed: true,
        completed_at: "2026-12-20T00:00:00Z",
        recurrence: "ninguna",
        is_today_priority: false,
        created_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-01T00:00:00Z",
      },
      {
        id: "t2",
        user_id: "u1",
        title: "T2",
        description: "",
        due_date: null,
        priority: "media",
        category: "Proyecto",
        project_id: "proj-1",
        goal_id: null,
        is_completed: false,
        completed_at: null,
        recurrence: "ninguna",
        is_today_priority: false,
        created_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-01T00:00:00Z",
      },
    ];
    const milestones: Milestone[] = [
      {
        id: "m1",
        user_id: "u1",
        title: "Hito 1",
        description: "",
        due_date: null,
        is_completed: true,
        completed_at: "2026-12-21T00:00:00Z",
        project_id: "proj-1",
        goal_id: null,
        sort_order: 0,
        created_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-01T00:00:00Z",
      },
      {
        id: "m2",
        user_id: "u1",
        title: "Hito 2",
        description: "",
        due_date: null,
        is_completed: false,
        completed_at: null,
        project_id: "proj-1",
        goal_id: null,
        sort_order: 1,
        created_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-01T00:00:00Z",
      },
    ];

    const res = computeProjectProgress(baseProject, tasks, milestones);
    expect(res.completedUnits).toBe(2);
    expect(res.totalUnits).toBe(4);
    expect(res.percent).toBe(50);
    expect(res.hasTrackedWork).toBe(true);
  });

  it("calculates goal progress combining milestones, linked projects, and tasks", () => {
    const milestones: Milestone[] = [
      {
        id: "gm1",
        user_id: "u1",
        title: "M1",
        description: "",
        due_date: null,
        is_completed: true,
        completed_at: "2026-12-20T00:00:00Z",
        project_id: null,
        goal_id: "goal-1",
        sort_order: 0,
        created_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-01T00:00:00Z",
      },
    ];
    const projects: Project[] = [
      { ...baseProject, id: "proj-1", status: "completado" },
      { ...baseProject, id: "proj-2", status: "activo" },
    ];
    const links = [
      { goal_id: "goal-1", project_id: "proj-1", user_id: "u1" },
      { goal_id: "goal-1", project_id: "proj-2", user_id: "u1" },
    ];

    const res = computeGoalProgress(baseGoal, milestones, [], projects, links);
    expect(res.completedUnits).toBe(2);
    expect(res.totalUnits).toBe(3);
    expect(res.percent).toBe(67);
  });
});
