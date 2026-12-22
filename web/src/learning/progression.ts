type Step = { id: string; isPreview: boolean };

/**
 * Lessons open in order: one unlocks when every lesson before it is complete.
 * Completed and preview lessons always stay open. Takes lessons in course order.
 */
export function unlockedLessons(steps: Step[], completed: ReadonlySet<string>) {
  const unlocked = new Set<string>();
  let reached = true;
  for (const step of steps) {
    if (reached || step.isPreview || completed.has(step.id)) unlocked.add(step.id);
    if (!completed.has(step.id)) reached = false;
  }
  return unlocked;
}

/** The first unfinished lesson, or the first lesson once everything is done. */
export function resumeLesson<T extends Step>(steps: T[], completed: ReadonlySet<string>): T | undefined {
  return steps.find((step) => !completed.has(step.id)) ?? steps[0];
}
