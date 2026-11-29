export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

function splitEmail(email: string): { local: string; domain: string } | null {
  const normalized = normalizeEmail(email);
  const at = normalized.indexOf("@");
  if (at <= 0 || at !== normalized.lastIndexOf("@") || at === normalized.length - 1) return null;
  return { local: normalized.slice(0, at), domain: normalized.slice(at + 1) };
}

/**
 * True when the domain matches one of the allowed domains exactly. Subdomains and
 * look-alikes (`x.student.ius.edu.ba`, `student.ius.edu.ba.example.com`) are rejected.
 * Assumes the address already passed syntax validation.
 */
export function isAllowedEmailDomain(email: string, allowedDomains: readonly string[]): boolean {
  const parts = splitEmail(email);
  if (!parts) return false;
  return allowedDomains.some((allowed) => normalizeEmail(allowed) === parts.domain);
}

/**
 * "+tag" addresses deliver to the same mailbox, so allowing them would let one
 * student create many accounts (and votes). Student addresses never need a tag.
 */
export function hasPlusTag(email: string): boolean {
  return splitEmail(email)?.local.includes("+") ?? false;
}

export function isEligibleStudentEmail(email: string, allowedDomains: readonly string[]): boolean {
  return !hasPlusTag(email) && isAllowedEmailDomain(email, allowedDomains);
}
