"use client";

import type * as React from "react";
import { useId } from "react";
import { Field, FieldContent, FieldError, FieldLabel } from "@/components/ui/field";

type CheckboxFieldProps = {
  name: string;
  children: React.ReactNode;
  error?: string;
  defaultChecked?: boolean;
};

/** Native checkbox (works without JavaScript) with an accessible label and error. */
export function CheckboxField({ name, children, error, defaultChecked }: CheckboxFieldProps) {
  const id = `${name}-${useId()}`;
  const errorId = error ? `${id}-error` : undefined;

  return (
    <Field orientation="horizontal" data-invalid={error ? true : undefined}>
      <input
        type="checkbox"
        id={id}
        name={name}
        defaultChecked={defaultChecked}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        className="mt-0.5 size-4 shrink-0 accent-primary"
      />
      <FieldContent>
        <FieldLabel htmlFor={id} className="leading-snug font-normal">
          {children}
        </FieldLabel>
        {error ? <FieldError id={errorId}>{error}</FieldError> : null}
      </FieldContent>
    </Field>
  );
}
