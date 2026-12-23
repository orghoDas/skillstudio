import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ArrowLeft } from "lucide-react";
import { getAuthorForStaff } from "@/articles/moderation";
import { plural, statusLabels } from "@/articles/text";
import { ActionForm } from "@/components/action-form";
import { Select, TextArea } from "@/components/form";
import { AuditTable, OpsNav } from "@/components/ops";
import { PermissionChecks } from "@/components/permission-checks";
import { AuthorDetails, AuthorTrustForm } from "@/components/staff-article";
import { permissions } from "@/db/schema";
import { isId } from "@/forms/fields";
import { requireStaff } from "@/staff/access";
import { changeGrantsAction, changeRoleAction, resetAuthenticatorAction, setDeactivatedAction, signOutEverywhereAction } from "@/staff/actions";
import { formatTime, permissionLabels, roleLabels } from "@/staff/labels";
import { getPerson, listAudit } from "@/staff/people";

type Props = { params: Promise<{ personId: string }> };

const load = cache(async (personId: string) => {
  const staff = await requireStaff("people_view");
  return { staff, person: isId(personId) && await getPerson(personId) || notFound() };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await load((await params).personId)).person.name };
}

export default async function Person({ params }: Props) {
  const { personId } = await params;
  const { staff, person } = await load(personId);
  const values = { personId };
  const author = await getAuthorForStaff(personId);
  const moderates = staff.permissions.has("articles_moderate");
  const canChange = staff.superuser && person.id !== staff.id && person.emailVerified;
  const isStaff = person.role === "admin" || person.grants.length > 0;
  const canSupport = staff.permissions.has("people_manage") && person.id !== staff.id && (staff.superuser || !isStaff);
  const inactive = Boolean(person.disabledAt);
  return (
    <div className="shell workspace-page form-page">
      <OpsNav permissions={staff.permissions} />
      <Link href="/ops/people" className="text-link"><ArrowLeft size={17} aria-hidden /> People</Link>
      <div>
        <h1>{person.name}</h1>
        <p className="status-line">{person.email} · {roleLabels[person.role]}{!person.emailVerified && " · Email not verified"}{person.disabledAt && " · Deactivated"}</p>
        <p className="status-line">Joined {formatTime(person.createdAt)}</p>
      </div>
      {canChange ? (
        <>
          <section className="workspace-section">
            <h2>Role</h2>
            <ActionForm guard action={changeRoleAction} values={values} submit="Save role" buttonClass="secondary-button" confirm={`Change the role of ${person.email}?`}>
              <Select label="Role" name="role" defaultValue={person.role} options={Object.entries(roleLabels)} />
            </ActionForm>
          </section>
          <section className="workspace-section">
            <h2>Staff permissions</h2>
            {person.role === "admin" ? <p>Superusers have every permission.</p> : (
              <ActionForm guard action={changeGrantsAction} values={values} submit="Save permissions" buttonClass="secondary-button" confirm={`Change what ${person.email} can do in Operations?`}>
                <PermissionChecks options={permissions.map((permission) => [permission, permissionLabels[permission]])} granted={person.grants} />
              </ActionForm>
            )}
          </section>
          {person.authenticatorAt && (
            <section className="workspace-section">
              <h2>Authenticator</h2>
              <p>Set up {formatTime(person.authenticatorAt)}.</p>
              <ActionForm action={resetAuthenticatorAction} values={values} submit="Reset authenticator" buttonClass="danger-button" confirm={`Reset the authenticator for ${person.email}? Confirm it’s really them first. They’ll set up a new one next time.`} />
            </section>
          )}
        </>
      ) : <p className="notice">{person.id === staff.id ? "You can’t change your own access." : staff.superuser ? "This person must verify their email before you can change their access." : "Only a superuser can change access."}</p>}
      {author && (
        <section className="workspace-section">
          <h2>Author</h2>
          <AuthorDetails author={author.profile} />
          {author.articles.length > 0 && <ul className="row-list">{author.articles.map((article) => (
            <li key={article.id}>{moderates ? <Link href={`/ops/articles/${article.id}`}>{article.title}</Link> : <strong>{article.title}</strong>}<span>{statusLabels[article.status]}</span></li>
          ))}</ul>}
          {!author.articles.length && <p>Nothing published.</p>}
          {author.drafts > 0 && <p>{plural(author.drafts, "draft")} not published yet.</p>}
          {moderates && (person.id !== staff.id || staff.superuser) && <AuthorTrustForm author={author.profile} />}
        </section>
      )}
      {canSupport && (
        <section className="workspace-section">
          <h2>Account support</h2>
          {!inactive && <ActionForm action={signOutEverywhereAction} values={values} submit="Sign out everywhere" buttonClass="secondary-button" confirm={`Sign ${person.email} out on every device?`} />}
          <ActionForm guard key={String(inactive)} action={setDeactivatedAction} values={{ ...values, change: inactive ? "reactivate" : "deactivate" }}
            submit={inactive ? "Reactivate account" : "Deactivate account"} buttonClass={inactive ? "secondary-button" : "danger-button"}
            confirm={inactive ? `Let ${person.email} sign in again?` : `Deactivate ${person.email}? They’re signed out now and can’t sign in. Their articles stay up until someone removes them.`}>
            <TextArea label="Reason" name="reason" rows={2} maxLength={500} hint="Kept in the audit history." required />
          </ActionForm>
        </section>
      )}
      {staff.permissions.has("audit_view") && <section className="workspace-section"><h2>Recent history</h2><AuditTable items={(await listAudit(1, { targetId: personId })).items} /></section>}
    </div>
  );
}
