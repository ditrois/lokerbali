"use client";

import { useActionState } from "react";
import { initialActionState, type FormAction } from "@/lib/action-state";

export function ActionForm({
  action,
  children,
  label = "Simpan",
  className = "",
  destructive = false,
}: {
  action: FormAction;
  children?: React.ReactNode;
  label?: string;
  className?: string;
  destructive?: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    action,
    initialActionState,
  );
  return (
    <form action={formAction} className={`action-form ${className}`}>
      {children}
      {state.message && (
        <div
          role={state.ok ? "status" : "alert"}
          className={`rounded-xl p-4 ${state.ok ? "bg-green-50 text-green-900" : "bg-red-50 text-red-900"}`}
        >
          <p>{state.message}</p>
          {state.fields && (
            <ul className="mt-2 list-disc pl-5">
              {Object.entries(state.fields).map(([field, errors]) => (
                <li key={field}>{errors.join(" ")}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <button
        disabled={pending}
        className={`pill w-fit px-6 py-3 font-bold text-white disabled:opacity-60 ${destructive ? "bg-red-800" : "bg-[var(--green)]"}`}
        type="submit"
      >
        {pending ? "Memproses…" : label}
      </button>
    </form>
  );
}
