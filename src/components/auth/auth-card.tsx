import type * as React from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export function AuthCard({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <Card className="gap-6 py-6 shadow-sm">
      <CardHeader className="gap-1.5 px-6">
        <h1 className="text-xl font-semibold tracking-tight text-brand-navy">{title}</h1>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </CardHeader>
      <CardContent className="px-6">{children}</CardContent>
      {footer ? (
        <div className="border-t px-6 pt-5 text-sm text-muted-foreground">{footer}</div>
      ) : null}
    </Card>
  );
}
