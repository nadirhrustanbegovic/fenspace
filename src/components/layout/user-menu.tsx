"use client";

import { ChevronDown, LogOut, ShieldCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { AnimalAvatar } from "@/components/brand/animal-avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { AvatarAnimal } from "@/domain/avatars";
import { signOutAction } from "@/features/auth/actions";

export interface UserMenuProps {
  displayName: string;
  email: string;
  roleLabel: string;
  animal: AvatarAnimal;
  showAdmin: boolean;
  /** Open reports, for moderators and admins; null for students. */
  openReports: number | null;
}

export function UserMenu({
  displayName,
  email,
  roleLabel,
  animal,
  showAdmin,
  openReports,
}: UserMenuProps) {
  const reports = openReports ?? 0;
  const reportsLabel = reports === 1 ? "1 open report" : `${reports} open reports`;
  return (
    <>
      {/* The menu renders in a portal, so the logout button submits this form by id. */}
      <form id="sign-out-form" action={signOutAction} className="hidden" />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            className="h-10 gap-2 px-1.5 sm:px-2"
            aria-label={`Account menu for ${displayName}${reports ? `, ${reportsLabel}` : ""}`}
          >
            <span className="relative">
              <AnimalAvatar animal={animal} size="md" />
              {reports ? (
                <span
                  className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-destructive ring-2 ring-background"
                  aria-hidden
                />
              ) : null}
            </span>
            <span className="hidden max-w-40 truncate text-sm font-medium sm:inline">
              {displayName}
            </span>
            <ChevronDown className="hidden size-4 text-muted-foreground sm:block" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="flex flex-col gap-0.5 font-normal">
            <span className="truncate font-medium text-foreground">{displayName}</span>
            <span className="truncate text-xs text-muted-foreground">{email}</span>
            <span className="text-xs text-muted-foreground">{roleLabel}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/profile">
              <UserRound aria-hidden />
              Profile
            </Link>
          </DropdownMenuItem>
          {showAdmin ? (
            <DropdownMenuItem asChild>
              <Link href="/admin">
                <ShieldCheck aria-hidden />
                Admin &amp; moderation
                {reports ? (
                  <span
                    className="ml-auto rounded-full bg-destructive/10 px-1.5 text-xs font-medium text-destructive tabular-nums"
                    aria-label={reportsLabel}
                  >
                    {reports}
                  </span>
                ) : null}
              </Link>
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <button type="submit" form="sign-out-form" className="w-full">
              <LogOut aria-hidden />
              Log out
            </button>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
