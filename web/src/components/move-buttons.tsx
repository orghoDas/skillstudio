import { ArrowDown, ArrowUp } from "lucide-react";
import type { ActionState } from "@/forms/fields";
import { ActionForm } from "./action-form";

export function MoveButtons({ action, values, name, first, last }: {
  action: (state: ActionState, form: FormData) => Promise<ActionState>; values: Record<string, string>; name: string; first: boolean; last: boolean;
}) {
  return (
    <>
      <ActionForm stays action={action} className="inline-form" buttonClass="icon-button" disabled={first} label={`Move ${name} up`} submit={<ArrowUp size={16} aria-hidden />} values={{ ...values, direction: "up" }} />
      <ActionForm stays action={action} className="inline-form" buttonClass="icon-button" disabled={last} label={`Move ${name} down`} submit={<ArrowDown size={16} aria-hidden />} values={{ ...values, direction: "down" }} />
    </>
  );
}
