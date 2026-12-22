type State = "draft" | "in_review" | "published";
type Status = "draft" | "published" | "archived";

/** One label for a course and its newest version. */
export function courseLabel(status: Status, state: State, feedback: string) {
  if (status === "archived") return "Archived";
  if (state === "in_review") return status === "published" ? "Published, revision in review" : "In review";
  if (state === "draft") {
    if (feedback) return status === "published" ? "Published, revision needs changes" : "Needs changes";
    return status === "published" ? "Published, draft revision" : "Draft";
  }
  return "Published";
}

export const artworkOptions = [["terminal", "Code"], ["design", "Layers"], ["data", "Database"], ["cloud", "Servers"]] as const;
