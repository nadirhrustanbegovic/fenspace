"use client";

import type * as React from "react";
import { useId } from "react";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";

type SelectFieldProps = Omit<React.ComponentProps<"select">, "id" | "name" | "size"> & {
  name: string;
  label: string;
  description?: React.ReactNode;
  error?: string;
};

/** Native <select> (best on mobile) with label, description and error wiring. */
export function SelectField({
  name,
  label,
  description,
  error,
  children,
  ...selectProps
}: SelectFieldProps) {
  const id = `${name}-${useId()}`;
  const descriptionId = description ? `${id}-description` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [descriptionId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NativeSelect
        id={id}
        name={name}
        size="lg"
        className="w-full"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...selectProps}
      >
        {children}
      </NativeSelect>
      {description ? <FieldDescription id={descriptionId}>{description}</FieldDescription> : null}
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </Field>
  );
}
