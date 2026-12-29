// Where to send someone after they log in. Only same-site paths are
// allowed, so a crafted link can't send them to another site.
export function safeReturnTo(value: string | null | undefined): string {
  // "//host" and "/\host" are treated by browsers as links to another site.
  if (!value || !value.startsWith("/") || ["/", "\\"].includes(value[1])) {
    return "/";
  }
  return value;
}

// `page`, with a ?next= pointing back at `returnTo` (left out for home).
export function withNext(page: string, returnTo: string): string {
  const path = safeReturnTo(returnTo);
  return path === "/" ? page : `${page}?next=${encodeURIComponent(path)}`;
}

export const loginUrl = (returnTo: string) => withNext("/login", returnTo);

export const continueUrl = (returnTo: string) =>
  withNext("/onboarding/continue", returnTo);
