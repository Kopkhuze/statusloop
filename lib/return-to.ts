// Where to send someone after they log in. Only same-site paths are
// allowed, so a crafted link can't send them to another site.
export function safeReturnTo(value: string | null | undefined): string {
  // "//host" and "/\host" are treated by browsers as links to another site.
  if (!value || !value.startsWith("/") || ["/", "\\"].includes(value[1])) {
    return "/";
  }
  return value;
}

export function loginUrl(returnTo: string): string {
  const path = safeReturnTo(returnTo);
  return path === "/" ? "/login" : `/login?next=${encodeURIComponent(path)}`;
}
