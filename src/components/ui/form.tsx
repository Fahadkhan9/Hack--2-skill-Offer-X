"use client";

import { createContext, startTransition, useActionState, useContext, useId, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/lib/action-state";
import { buttonClass } from "./styles";

/**
 * Accessible form toolkit built on React 19 form actions:
 * - works without JavaScript (progressive enhancement),
 * - field errors are linked with aria-describedby and aria-invalid,
 * - the form-level result is announced through a live region.
 */

const FieldErrorsContext = createContext<Record<string, string[]> | undefined>(undefined);

type Action = (state: ActionState, formData: FormData) => Promise<ActionState>;

export function ActionForm({
  action,
  children,
  className = "space-y-4",
  successMessage,
  ...rest
}: {
  action: Action;
  children: ReactNode;
  className?: string;
  successMessage?: string;
} & Omit<ComponentProps<"form">, "action" | "children">) {
  const [state, formAction] = useActionState(action, null);
  // With JavaScript we dispatch manually so React does not reset the user's input after a
  // failed submission; without JavaScript the native `action` still submits the form.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    startTransition(() => formAction(formData));
  };
  return (
    <form action={formAction} onSubmit={onSubmit} className={className} noValidate {...rest}>
      <FormMessage state={state} successMessage={successMessage} />
      <FieldErrorsContext value={state?.ok ? undefined : state?.fieldErrors}>{children}</FieldErrorsContext>
    </form>
  );
}

export function FormMessage({ state, successMessage }: { state: ActionState; successMessage?: string }) {
  const message = state?.message ?? (state?.ok ? successMessage : undefined);
  return (
    <div aria-live="polite" role={state && !state.ok ? "alert" : "status"}>
      {message && (
        <p
          className={`rounded-md border px-3 py-2 text-sm ${
            state?.ok ? "border-green-300 bg-green-50 text-green-900" : "border-red-300 bg-red-50 text-red-900"
          }`}
        >
          {message}
        </p>
      )}
    </div>
  );
}

const controlClass =
  "mt-1 block w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-slate-900 shadow-sm placeholder:text-slate-500 aria-[invalid=true]:border-red-600";

interface FieldProps {
  name: string;
  label: string;
  hint?: string;
  required?: boolean;
}

function useField(name: string, hint?: string) {
  const id = useId();
  const errors = useContext(FieldErrorsContext)?.[name];
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = errors?.length ? `${id}-error` : undefined;
  return {
    id,
    errors,
    hintId,
    errorId,
    describedBy: [hintId, errorId].filter(Boolean).join(" ") || undefined,
  };
}

function FieldShell({
  id,
  label,
  required,
  hint,
  hintId,
  errors,
  errorId,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  hintId?: string;
  errors?: string[];
  errorId?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-800">
        {label}
        {required && (
          <span className="text-red-700" aria-hidden="true">
            {" "}
            *
          </span>
        )}
      </label>
      {children}
      {hint && (
        <p id={hintId} className="mt-1 text-sm text-slate-600">
          {hint}
        </p>
      )}
      {errors?.length ? (
        <p id={errorId} className="mt-1 text-sm font-medium text-red-700">
          {errors.join(" ")}
        </p>
      ) : null}
    </div>
  );
}

export function TextField({ name, label, hint, required, ...input }: FieldProps & Omit<ComponentProps<"input">, "name">) {
  const field = useField(name, hint);
  return (
    <FieldShell {...field} label={label} hint={hint} required={required}>
      <input
        id={field.id}
        name={name}
        required={required}
        aria-required={required}
        aria-invalid={Boolean(field.errors?.length)}
        aria-describedby={field.describedBy}
        className={controlClass}
        {...input}
      />
    </FieldShell>
  );
}

export function TextAreaField({ name, label, hint, required, ...input }: FieldProps & Omit<ComponentProps<"textarea">, "name">) {
  const field = useField(name, hint);
  return (
    <FieldShell {...field} label={label} hint={hint} required={required}>
      <textarea
        id={field.id}
        name={name}
        required={required}
        aria-required={required}
        aria-invalid={Boolean(field.errors?.length)}
        aria-describedby={field.describedBy}
        rows={4}
        className={controlClass}
        {...input}
      />
    </FieldShell>
  );
}

export function SelectField({
  name,
  label,
  hint,
  required,
  options,
  placeholder,
  ...select
}: FieldProps & { options: { value: string; label: string }[]; placeholder?: string } & Omit<ComponentProps<"select">, "name">) {
  const field = useField(name, hint);
  return (
    <FieldShell {...field} label={label} hint={hint} required={required}>
      <select
        id={field.id}
        name={name}
        required={required}
        aria-required={required}
        aria-invalid={Boolean(field.errors?.length)}
        aria-describedby={field.describedBy}
        className={controlClass}
        {...select}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

/** Group of checkboxes rendered as a fieldset with a legend (screen readers announce the group). */
export function CheckboxGroup({
  name,
  legend,
  options,
  defaultValues = [],
}: {
  name: string;
  legend: string;
  options: { value: string; label: string; description?: string }[];
  defaultValues?: string[];
}) {
  const errors = useContext(FieldErrorsContext)?.[name];
  const errorId = useId();
  return (
    <fieldset aria-describedby={errors?.length ? errorId : undefined}>
      <legend className="text-sm font-medium text-slate-800">{legend}</legend>
      <div className="mt-2 space-y-2">
        {options.map((o) => (
          <label key={o.value} className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              name={name}
              value={o.value}
              defaultChecked={defaultValues.includes(o.value)}
              className="mt-0.5 size-4 accent-brand-700"
            />
            <span>
              <span className="font-medium">{o.label}</span>
              {o.description && <span className="block text-slate-600">{o.description}</span>}
            </span>
          </label>
        ))}
      </div>
      {errors?.length ? (
        <p id={errorId} className="mt-1 text-sm font-medium text-red-700">
          {errors.join(" ")}
        </p>
      ) : null}
    </fieldset>
  );
}

export function SubmitButton({
  children,
  pendingText = "Working…",
  variant = "primary",
  ...rest
}: { children: ReactNode; pendingText?: string; variant?: "primary" | "secondary" | "danger" } & ComponentProps<"button">) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-disabled={pending} className={buttonClass(variant)} {...rest}>
      {pending ? pendingText : children}
    </button>
  );
}
