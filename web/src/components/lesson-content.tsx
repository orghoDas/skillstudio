import Markdown from "react-markdown";
import type { questionSets } from "@/assessments/state";
import { describeRules } from "@/assessments/labels";
import { videoEmbedUrl } from "@/learning/video";

/** Raw HTML shows as text, unsafe links are dropped, and images aren't loaded. */
export function SafeMarkdown({ children }: { children: string }) {
  return (
    <Markdown disallowedElements={["img"]} components={{
      h1: ({ children }) => <h2>{children}</h2>,
      // Unsafe addresses arrive here empty.
      a: ({ href, children }) => !href ? <>{children}</> : <a href={href} rel="noopener noreferrer nofollow" target="_blank">{children}</a>,
    }}>{children}</Markdown>
  );
}

type Content = { title: string; kind: "article" | "video"; videoUrl: string | null; body: string };

export function LessonContent({ title, kind, videoUrl, body }: Content) {
  const embed = kind === "video" ? videoEmbedUrl(videoUrl) : null;
  return (
    <>
      {kind === "video" && (embed
        ? <iframe className="lesson-video" src={embed} title={`Video: ${title}`} allow="fullscreen; picture-in-picture; encrypted-media" allowFullScreen loading="lazy" />
        : <p className="empty">This video isn’t available right now.</p>)}
      <div className="lesson-body">
        <SafeMarkdown>{body}</SafeMarkdown>
      </div>
    </>
  );
}

type Version = { title: string; summary: string; description: string };
type Module = { id: string; title: string; lessons: (Content & { id: string; isPreview: boolean; durationMinutes: number })[] };

type QuestionSet = Awaited<ReturnType<typeof questionSets>>[number];

/** A quiz or exam with its correct answers, for the instructor and the reviewer. */
function AnswerKey({ set }: { set: QuestionSet }) {
  return (
    <div className="answer-key">
      <p>{describeRules(set)}</p>
      <ol>{set.questions.map((question) => (
        <li key={question.id}>
          <div className="lesson-body"><SafeMarkdown>{question.prompt}</SafeMarkdown></div>
          <ul>{question.options.map((option, index) => <li key={index}>{option}{index === question.correctOption && <strong> (correct)</strong>}</li>)}</ul>
          {question.explanation && <p>{question.explanation}</p>}
        </li>
      ))}</ol>
    </div>
  );
}

/** A whole version on one page, for the instructor's preview and the reviewer. */
export function VersionContent({ version, modules, sets }: { version: Version; modules: Module[]; sets: QuestionSet[] }) {
  const exam = sets.find((set) => !set.lessonId);
  return (
    <div className="version-content">
      <p>{version.summary}</p>
      <p className="preserve-lines">{version.description}</p>
      {modules.map((module) => (
        <section key={module.id}>
          <h2>{module.title}</h2>
          {module.lessons.map((lesson) => {
            const quiz = sets.find((set) => set.lessonId === lesson.id);
            return <details key={lesson.id}>
              <summary>{lesson.title}<span>{lesson.isPreview && "Preview · "}{quiz && "Quiz · "}{lesson.durationMinutes} min</span></summary>
              <div><LessonContent {...lesson} />{quiz && <><h3>Quiz</h3><AnswerKey set={quiz} /></>}</div>
            </details>;
          })}
        </section>
      ))}
      {exam && <section><h2>Final exam</h2><details><summary>{exam.questions.length} {exam.questions.length === 1 ? "question" : "questions"}</summary><div><AnswerKey set={exam} /></div></details></section>}
    </div>
  );
}
