import { startTransition, type FormEvent } from "react";

/**
 * React 19 clears every field of a <form action={…}> once the action finishes, even when the
 * server said "please fix the highlighted fields", so people lost what they had typed. Submitting
 * from onSubmit inside a transition keeps the fields; `action` stays on the form so it still works
 * before JavaScript loads.
 */
export function keepFieldsOnSubmit(run: (form: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(e.currentTarget, submitter instanceof HTMLElement ? submitter : null);
    startTransition(() => run(data));
  };
}
