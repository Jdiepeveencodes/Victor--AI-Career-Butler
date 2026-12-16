const EMAIL =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

export function normalizeEmail(value: string): string | undefined {
  const email = value.trim().toLowerCase();
  if (email.length < 3 || email.length > 254) return undefined;
  if (email.includes(":") || !EMAIL.test(email)) return undefined;
  return email;
}

/** Email addresses allowed to sign in. An old id:token entry is ignored. */
export function allowedEmails(): string[] {
  const raw = process.env.VICTOR_USERS ?? "";
  const emails: string[] = [];
  for (const part of raw.split(/[,\n]/)) {
    const email = normalizeEmail(part);
    if (email !== undefined && !emails.includes(email)) emails.push(email);
  }
  return emails;
}

export function registeredIds(): string[] {
  return allowedEmails();
}
