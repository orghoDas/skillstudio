import type { AnswerRelease } from "./grading";

export const releaseLabels: Record<AnswerRelease, string> = {
  after_finished: "Once they pass or run out of attempts",
  after_submit: "After every attempt",
  never: "Never",
};

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
export const assessmentTitle = (lessonTitle: string | null) => lessonTitle ? `Quiz: ${lessonTitle}` : "Final exam";

/** The rules on one line, for instructors and reviewers. */
export const describeRules = (set: { passingPercent: number; timeLimitMinutes: number | null; maxAttempts: number | null; answerRelease: AnswerRelease }) => [
  `Pass at ${set.passingPercent}%`,
  set.timeLimitMinutes === null ? "no time limit" : `${set.timeLimitMinutes} min`,
  set.maxAttempts === null ? "unlimited attempts" : plural(set.maxAttempts, "attempt"),
  `answers shown: ${releaseLabels[set.answerRelease].toLowerCase()}`,
].join(", ");
