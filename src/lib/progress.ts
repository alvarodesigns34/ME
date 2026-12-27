import type { Goal, GoalProjectLink, Milestone, Project, Task } from "../types/domain";

export interface ProgressMetrics {
  completedUnits: number;
  totalUnits: number;
  percent: number;
  tasksDone: number;
  tasksTotal: number;
  milestonesDone: number;
  milestonesTotal: number;
  hasTrackedWork: boolean;
}

/**
 * Computes real project progress strictly from its linked tasks and milestones.
 * Never uses arbitrary decorative percentages.
 */
export function computeProjectProgress(
  project: Project,
  tasks: Task[],
  milestones: Milestone[],
): ProgressMetrics {
  const projectTasks = tasks.filter((t) => t.project_id === project.id);
  const projectMilestones = milestones.filter((m) => m.project_id === project.id);

  const tasksDone = projectTasks.filter((t) => t.is_completed).length;
  const milestonesDone = projectMilestones.filter((m) => m.is_completed).length;

  const totalUnits = projectTasks.length + projectMilestones.length;
  const completedUnits = tasksDone + milestonesDone;

  if (totalUnits === 0) {
    return {
      completedUnits: 0,
      totalUnits: 0,
      percent: project.status === "completado" ? 100 : 0,
      tasksDone: 0,
      tasksTotal: 0,
      milestonesDone: 0,
      milestonesTotal: 0,
      hasTrackedWork: false,
    };
  }

  return {
    completedUnits,
    totalUnits,
    percent: Math.round((completedUnits / totalUnits) * 100),
    tasksDone,
    tasksTotal: projectTasks.length,
    milestonesDone,
    milestonesTotal: projectMilestones.length,
    hasTrackedWork: true,
  };
}

/**
 * Computes real goal progress from its milestones, directly linked tasks, and linked projects.
 */
export function computeGoalProgress(
  goal: Goal,
  milestones: Milestone[],
  tasks: Task[],
  projects: Project[],
  goalProjects: GoalProjectLink[],
): ProgressMetrics & { linkedProjectsDone: number; linkedProjectsTotal: number } {
  const goalMilestones = milestones.filter((m) => m.goal_id === goal.id);
  const goalTasks = tasks.filter((t) => t.goal_id === goal.id);
  const linkedProjectIds = new Set(
    goalProjects.filter((gp) => gp.goal_id === goal.id).map((gp) => gp.project_id),
  );
  const linkedProjects = projects.filter((p) => linkedProjectIds.has(p.id));

  const milestonesDone = goalMilestones.filter((m) => m.is_completed).length;
  const tasksDone = goalTasks.filter((t) => t.is_completed).length;
  const linkedProjectsDone = linkedProjects.filter((p) => p.status === "completado").length;

  const totalUnits = goalMilestones.length + goalTasks.length + linkedProjects.length;
  const completedUnits = milestonesDone + tasksDone + linkedProjectsDone;

  if (goal.status === "completado") {
    return {
      completedUnits,
      totalUnits,
      percent: 100,
      tasksDone,
      tasksTotal: goalTasks.length,
      milestonesDone,
      milestonesTotal: goalMilestones.length,
      linkedProjectsDone,
      linkedProjectsTotal: linkedProjects.length,
      hasTrackedWork: totalUnits > 0,
    };
  }

  return {
    completedUnits,
    totalUnits,
    percent: totalUnits > 0 ? Math.round((completedUnits / totalUnits) * 100) : 0,
    tasksDone,
    tasksTotal: goalTasks.length,
    milestonesDone,
    milestonesTotal: goalMilestones.length,
    linkedProjectsDone,
    linkedProjectsTotal: linkedProjects.length,
    hasTrackedWork: totalUnits > 0,
  };
}
