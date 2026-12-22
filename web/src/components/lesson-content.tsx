import { ChevronRight } from "lucide-react";
import Markdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import type { questionSets } from "@/assessments/state";
import { describeRules } from "@/assessments/labels";
import { formatDuration } from "@/catalog/filters";
import { videoEmbedUrl } from "@/learning/video";
import { CodeBlock } from "./code-block";
import { TableScroll } from "./table-scroll";

/** Raw HTML shows as text, unsafe links are dropped, and images aren't loaded. */
export function SafeMarkdown({ children }: { children: string }) {
  return (
    <Markdown disallowedElements={["img"]} remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]} components={{
      h1: ({ children }) => <h2>{children}</h2>,
      // Unsafe addresses arrive here empty.
      a: ({ href, children }) => !href ? <>{children}</> : <a href={href} rel="noopener noreferrer nofollow" target="_blank">{children}</a>,
      pre: ({ node, children }) => {
        const code = node?.children[0];
        const names = code?.type === "element" ? code.properties.className : undefined;
        const language = Array.isArray(names) ? names.map(String).find((name) => name.startsWith("language-"))?.slice(9) : undefined;
        return <CodeBlock language={language}>{children}</CodeBlock>;
      },
      table: ({ children }) => <TableScroll label="Table"><table>{children}</table></TableScroll>,
      // Drops the inline alignment styles, which the security policy blocks.
      th: ({ children }) => <th scope="col">{children}</th>,
      td: ({ children }) => <td>{children}</td>,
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
              <summary><ChevronRight size={16} aria-hidden />{lesson.title}<span>{lesson.isPreview && "Preview · "}{quiz && "Quiz · "}{formatDuration(lesson.durationMinutes)}</span></summary>
              <div><LessonContent {...lesson} />{quiz && <><h3>Quiz</h3><AnswerKey set={quiz} /></>}</div>
            </details>;
          })}
        </section>
      ))}
      {exam && <section><h2>Final exam</h2><details><summary><ChevronRight size={16} aria-hidden />{`${exam.questions.length} ${exam.questions.length === 1 ? "question" : "questions"}`}</summary><div><AnswerKey set={exam} /></div></details></section>}
    </div>
  );
}
