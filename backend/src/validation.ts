// Input checks for accounts. Every value from the browser is checked here, on the server,
// even when the form already checked it (W5 48). Each check returns an error message for
// the student, or null when the value is fine.

export type FieldErrors = Record<string, string>;

export const DISPLAY_NAME_MIN_LENGTH = 2;
export const DISPLAY_NAME_MAX_LENGTH = 40;

/** Letters (any alphabet, including č ć đ š ž), digits, spaces and . ' ’ _ - ; starts with a letter or digit. */
const DISPLAY_NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'’_-]*$/u;

/** Something@something.something, with no spaces and exactly one @. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Turns a JSON request body into an object, even when it is missing or not an object. */
export function bodyOf(body: unknown): Record<string, unknown> {
  if (typeof body === "object" && body !== null) {
    return body as Record<string, unknown>;
  }
  return {};
}

export function normalizeEmail(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().toLowerCase() : "";
}

/**
 * Only plain addresses on an allowed domain (exact match, D-05). "+tag" addresses are refused
 * because they reach the same mailbox and would let one student create many accounts.
 */
export function checkStudentEmail(email: string, allowedDomains: string[]): string | null {
  if (email === "") {
    return "Enter your IUS student email.";
  }
  if (email.length > 254) {
    return "That email address is too long.";
  }
  if (!EMAIL_PATTERN.test(email)) {
    return "Enter a valid email address.";
  }
  const parts = email.split("@");
  if (parts[0].indexOf("+") !== -1) {
    return 'Use your plain student address, without a "+" tag.';
  }
  if (allowedDomains.indexOf(parts[1]) === -1) {
    const hint = allowedDomains.map((domain) => `@${domain}`).join(" or ");
    return `Use your IUS student email ending in ${hint}.`;
  }
  return null;
}

/** Trims the name and turns runs of spaces into one space. */
export function cleanDisplayName(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";
}

export function checkDisplayName(name: string): string | null {
  if (name === "") {
    return "Enter a display name.";
  }
  if (name.length < DISPLAY_NAME_MIN_LENGTH) {
    return `Use at least ${DISPLAY_NAME_MIN_LENGTH} characters.`;
  }
  if (name.length > DISPLAY_NAME_MAX_LENGTH) {
    return `Use at most ${DISPLAY_NAME_MAX_LENGTH} characters.`;
  }
  if (!DISPLAY_NAME_PATTERN.test(name)) {
    return "Use letters, numbers, spaces and . ' - _ only.";
  }
  return null;
}

/** A positive whole number from a form value ("12" or 12), or null. */
export function toId(value: unknown): number | null {
  const id = typeof value === "string" ? Number(value.trim()) : value;
  if (typeof id === "number" && Number.isInteger(id) && id > 0) {
    return id;
  }
  return null;
}

export type RegistrationValues = {
  displayName: string;
  email: string;
  programId: number;
  yearOfStudy: number | null;
};

/**
 * The study program and the optional year, from the registration or profile form. Whether the
 * program exists is checked against the database.
 */
export function checkStudyDetails(input: Record<string, unknown>): {
  programId: number | null;
  yearOfStudy: number | null;
  errors: FieldErrors;
} {
  const errors: FieldErrors = {};
  const programId = toId(input.programId);
  if (programId === null) {
    errors.programId = "Choose your study program.";
  }
  // Optional: empty means "prefer not to say". 5 means "fifth year or later".
  let yearOfStudy: number | null = null;
  if (input.yearOfStudy !== undefined && input.yearOfStudy !== null && input.yearOfStudy !== "") {
    const year = toId(input.yearOfStudy);
    if (year === null || year > 5) {
      errors.yearOfStudy = "Choose a year from the list.";
    } else {
      yearOfStudy = year;
    }
  }
  return { programId: programId, yearOfStudy: yearOfStudy, errors: errors };
}

/** Checks the registration form. Whether the program exists is checked against the database. */
export function checkRegistration(
  input: Record<string, unknown>,
  allowedDomains: string[],
): { values: RegistrationValues | null; errors: FieldErrors } {
  const errors: FieldErrors = {};

  const displayName = cleanDisplayName(input.displayName);
  const nameError = checkDisplayName(displayName);
  if (nameError) {
    errors.displayName = nameError;
  }

  const email = normalizeEmail(input.email);
  const emailError = checkStudentEmail(email, allowedDomains);
  if (emailError) {
    errors.email = emailError;
  }

  const study = checkStudyDetails(input);
  const programId = study.programId;
  const yearOfStudy = study.yearOfStudy;
  if (study.errors.programId) {
    errors.programId = study.errors.programId;
  }
  if (study.errors.yearOfStudy) {
    errors.yearOfStudy = study.errors.yearOfStudy;
  }

  if (input.acceptGuidelines !== true) {
    errors.acceptGuidelines = "Please accept the community guidelines to continue.";
  }

  if (Object.keys(errors).length > 0 || programId === null) {
    return { values: null, errors: errors };
  }
  return {
    values: {
      displayName: displayName,
      email: email,
      programId: programId,
      yearOfStudy: yearOfStudy,
    },
    errors: errors,
  };
}

export const DEFAULT_AFTER_SIGN_IN = "/dashboard";

const AUTH_PATHS = ["/login", "/register", "/verify", "/check-email"];

/** Control characters and backslashes, which browsers can treat as part of another address. */
const UNSAFE_CHARACTERS = /[\u0000-\u001f\u007f\\]/;

/**
 * Turns an untrusted "go here after signing in" value into a path on this site, or the
 * fallback. Refuses other sites ("https://...", "//evil.example"), unsafe characters and the
 * sign-in pages themselves (which would loop).
 */
export function safeRedirectPath(input: unknown, fallback: string = DEFAULT_AFTER_SIGN_IN): string {
  if (typeof input !== "string" || input === "" || input.length > 512) {
    return fallback;
  }
  if (input.charAt(0) !== "/" || input.charAt(1) === "/" || UNSAFE_CHARACTERS.test(input)) {
    return fallback;
  }
  const path = input.split("?")[0].split("#")[0];
  const isAuthPage = AUTH_PATHS.some((page) => path === page || path.startsWith(`${page}/`));
  return isAuthPage ? fallback : input;
}

// ---------- Text from forms (notes, questions, answers, replies) ----------

/** Control characters; the second pattern allows tabs and line breaks. */
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;
const CONTROL_CHARACTERS_EXCEPT_LINES = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export type TextRule = {
  /** 0 means the text is optional. */
  min: number;
  max: number;
  /** Line breaks are kept in multi-line text; one-line text has its spaces collapsed. */
  multiline: boolean;
  /** Shown when a required text is empty. */
  empty: string;
  /** Shown when the text is too short; defaults to "Use at least N characters." */
  tooShort?: string;
  /** What the text is, for "The title contains characters that aren't allowed." */
  what: string;
};

/** A form value as trimmed text ("" when it isn't text). */
export function cleanText(raw: unknown, multiline: boolean): string {
  if (typeof raw !== "string") {
    return "";
  }
  return multiline ? raw.trim() : raw.trim().replace(/\s+/g, " ");
}

/** The problem with a cleaned text, or null when it is fine. */
export function checkText(text: string, rule: TextRule): string | null {
  if (text === "") {
    return rule.min > 0 ? rule.empty : null;
  }
  if (text.length < rule.min) {
    return rule.tooShort ?? `Use at least ${rule.min} characters.`;
  }
  if (text.length > rule.max) {
    return `Use at most ${rule.max} characters.`;
  }
  const pattern = rule.multiline ? CONTROL_CHARACTERS_EXCEPT_LINES : CONTROL_CHARACTERS;
  if (pattern.test(text)) {
    return `The ${rule.what} contains characters that aren't allowed.`;
  }
  return null;
}

/**
 * An optional ID from a form, such as "Semester (optional)": missing, null or "" means none.
 * valid is false when something was sent that isn't an ID.
 */
export function optionalId(value: unknown): { id: number | null; valid: boolean } {
  if (value === undefined || value === null || value === "") {
    return { id: null, valid: true };
  }
  const id = toId(value);
  return { id: id, valid: id !== null };
}
