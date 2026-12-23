"use client";

import { useEffect, useId, useRef, useState } from "react";

type Question = { message: string; action: string; answer: (yes: boolean) => void };

let show: ((question: Question) => void) | undefined;

/** Asks before something that's hard to undo. `action` names the button that goes ahead. */
export const ask = (message: string, action: string) => new Promise<boolean>((answer) => show ? show({ message, action, answer }) : answer(window.confirm(message)));

/** The one box that `ask` opens. The site's frame holds it. */
export function ConfirmDialog() {
  const [question, setQuestion] = useState<Question>();
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    show = setQuestion;
    return () => { show = undefined; };
  }, []);
  useEffect(() => {
    if (!question || !dialog.current) return;
    dialog.current.returnValue = ""; // Escape would otherwise repeat the last answer.
    dialog.current.showModal();
  }, [question]);
  return (
    <dialog ref={dialog} role="alertdialog" className="confirm" aria-labelledby={id} onClose={(event) => {
      question?.answer(event.currentTarget.returnValue === "yes");
      setQuestion(undefined);
    }}>
      <form method="dialog">
        <p id={id}>{question?.message}</p>
        <div className="button-row">
          <button value="no" className="secondary-button" autoFocus>Cancel</button>
          <button value="yes" className="primary-button">{question?.action}</button>
        </div>
      </form>
    </dialog>
  );
}
