"use client";
import { useState, useTransition } from "react";
import { markFiledAction } from "./actions";

export function FiledButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);
  return (
    <button
      className="btn ghost"
      type="button"
      disabled={pending || done}
      onClick={() => start(async () => setDone((await markFiledAction(id)).ok))}
    >
      {done ? "Filed in Socrates ✓" : "Mark filed in Socrates"}
    </button>
  );
}
