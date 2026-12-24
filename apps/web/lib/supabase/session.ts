/** The signed-in person. A connected AI's token names one too, but it carries `client_id`: it is no session of the app. */
export function sessionUserId(claims: { sub: string; client_id?: unknown } | undefined): string | null {
  return claims && !claims.client_id ? claims.sub : null;
}
