import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { Select } from "@/components/form";
import { AuditTable } from "@/components/ops";
import { PermissionChecks } from "@/components/permission-checks";
import { permissions } from "@/db/schema";
import { isId } from "@/forms/fields";
import { requireStaff } from "@/staff/access";
import { changeGrantsAction, changeRoleAction, resetAuthenticatorAction } from "@/staff/actions";
import { formatTime, permissionLabels, roleLabels } from "@/staff/labels";
import { getPerson, listAudit } from "@/staff/people";

export const metadata: Metadata = { title: "Person" };

export default async function Person({ params }: { params: Promise<{ personId: string }> }) {
  const staff = await requireStaff("people_view");
  const { personId } = await params;
  const person = isId(personId) ? await getPerson(personId) : null;
  if (!person) notFound();
  const values = { personId };
  const canChange = staff.superuser && person.id !== staff.id && person.emailVerified;
  return (
    <div className="shell workspace-page form-page">
      <Link href="/ops/people" className="text-link"><ArrowLeft size={17} aria-hidden /> People</Link>
      <div>
        <h1>{person.name}</h1>
        <p className="status-line">{person.email} · {roleLabels[person.role]}{!person.emailVerified && " · Email not verified"}{person.disabledAt && " · Disabled"}</p>
        <p className="status-line">Joined {formatTime(person.createdAt)}</p>
      </div>
      {canChange ? (
        <>
          <section className="workspace-section">
            <h2>Role</h2>
            <ActionForm action={changeRoleAction} values={values} submit="Save role" buttonClass="secondary-button" confirm={`Change the role of ${person.email}?`}>
              <Select label="Role" name="role" defaultValue={person.role} options={Object.entries(roleLabels)} />
            </ActionForm>
          </section>
          <section className="workspace-section">
            <h2>Staff permissions</h2>
            {person.role === "admin" ? <p>Superusers have every permission.</p> : (
              <ActionForm action={changeGrantsAction} values={values} submit="Save permissions" buttonClass="secondary-button">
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
      {staff.permissions.has("audit_view") && <section className="workspace-section"><h2>Recent history</h2><AuditTable items={(await listAudit(1, personId)).items} /></section>}
    </div>
  );
}
