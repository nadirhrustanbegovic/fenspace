// Who wrote something (D-40): the display name and the public profile ID. Pages link names to
// /people/<profile ID>, a random ID, so the account number and the email never leave the server.

import { findAccountById } from "./accounts.ts";
import type { Db } from "./database.ts";

export type Person = {
  name: string;
  /** The public profile ID; null when the account is suspended or gone (no profile to open). */
  profileId: string | null;
};

const FORMER_STUDENT: Person = { name: "Former student", profileId: null };

/** Looks up each student once: pages list many posts by the same few people. */
export function peopleLookup(db: Db): (studentId: number) => Person {
  const people: Record<number, Person> = {};
  return function (studentId: number): Person {
    if (!(studentId in people)) {
      const account = findAccountById(db, studentId);
      people[studentId] =
        account === null
          ? FORMER_STUDENT
          : {
              name: account.displayName,
              profileId: account.status === "active" ? account.publicId : null,
            };
    }
    return people[studentId];
  };
}
