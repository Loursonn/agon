/** Prénom affiché d'un athlète. */
export const firstName = (p: { first_name?: string | null; full_name?: string | null } | undefined): string =>
  p?.first_name?.trim() || p?.full_name?.trim().split(" ")[0] || "ton athlète";
