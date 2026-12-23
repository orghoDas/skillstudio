import type { Metadata } from "next";
import { ChevronRight } from "lucide-react";
import { plural } from "@/articles/text";
import { listTopics } from "@/articles/topics";
import { ActionForm } from "@/components/action-form";
import { MoveButtons } from "@/components/move-buttons";
import { OpsNav } from "@/components/ops";
import { requireStaff } from "@/staff/access";
import { addTopicAction, moveTopicAction, renameTopicAction, setTopicActiveAction } from "@/staff/actions";

export const metadata: Metadata = { title: "Topics" };

export default async function Topics() {
  const staff = await requireStaff("topics_manage");
  const topics = await listTopics();
  return (
    <div className="shell workspace-page form-page">
      <OpsNav permissions={staff.permissions} />
      <h1>Topics</h1>
      <p>Readers see topics in this order, once a topic has an article. A retired topic keeps its articles, but authors can’t choose it.</p>
      <ol className="topic-rows">{topics.map((topic, index) => (
        <li key={topic.id}>
          <strong>{topic.name}</strong>
          <span>{!topic.active && "Retired · "}{plural(topic.articles, "article")}</span>
          <MoveButtons action={moveTopicAction} values={{ topicId: topic.id }} name={topic.name} first={index === 0} last={index === topics.length - 1} />
          <details>
            <summary><ChevronRight size={15} aria-hidden /> Edit<span className="visually-hidden"> {topic.name}</span></summary>
            <div className="topic-edit">
              <ActionForm stays key={topic.name} action={renameTopicAction} values={{ topicId: topic.id }} className="add-row" submit="Rename" label={`Rename ${topic.name}`} buttonClass="secondary-button">
                <input name="name" aria-label={`Name of ${topic.name}`} defaultValue={topic.name} maxLength={80} required />
              </ActionForm>
              <ActionForm stays action={setTopicActiveAction} values={{ topicId: topic.id, active: String(!topic.active) }} className="inline-form" submit={topic.active ? "Retire" : "Bring back"} label={`${topic.active ? "Retire" : "Bring back"} ${topic.name}`} buttonClass="secondary-button" />
            </div>
          </details>
        </li>
      ))}</ol>
      <section className="workspace-section" aria-labelledby="add-topic">
        <h2 id="add-topic">Add a topic</h2>
        <ActionForm action={addTopicAction} className="add-row" submit="Add topic" clearOnSuccess>
          <input name="name" aria-label="New topic" placeholder="Name" maxLength={80} required />
        </ActionForm>
      </section>
    </div>
  );
}
