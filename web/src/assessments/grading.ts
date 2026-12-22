export type AnswerRelease = "after_finished" | "after_submit" | "never";
type Question = { id: string; options: string[]; correctOption: number };

/** Keeps only answers that name a question here and one of its options. */
export function validAnswers(questions: Question[], input: unknown): Record<string, number> {
  const given = new Map(Object.entries(input && typeof input === "object" ? input : {}));
  return Object.fromEntries(questions.flatMap(({ id, options }) => {
    const answer: unknown = given.get(id);
    return typeof answer === "number" && Number.isInteger(answer) && answer >= 0 && answer < options.length ? [[id, answer]] : [];
  }));
}

export function grade(questions: Question[], answers: Record<string, number>, passingPercent: number) {
  const correctCount = questions.filter((question) => answers[question.id] === question.correctOption).length;
  return { correctCount, questionCount: questions.length, passed: questions.length > 0 && correctCount * 100 >= passingPercent * questions.length };
}

/** Whether a learner may see the correct answers. By default not while they can still try again. */
export const answersReleased = (release: AnswerRelease, passed: boolean, attemptsLeft: number | null) =>
  release === "after_submit" || (release === "after_finished" && (passed || attemptsLeft === 0));
