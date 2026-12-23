export type AppRole = "SUPER_ADMIN" | "ADMIN" | "MEMBER";

/** Roles allowed to manage workspace settings, sender accounts and worker actions. */
export const ADMIN_ROLES: AppRole[] = ["SUPER_ADMIN", "ADMIN"];
export function isAdminRole(role: string | null | undefined): boolean {
  return role === "SUPER_ADMIN" || role === "ADMIN";
}

export function isSuperAdminRole(role: string | null | undefined): boolean {
  return role === "SUPER_ADMIN";
}

export function roleLabel(role: string | null | undefined): string {
  if (role === "SUPER_ADMIN") return "Super admin";
  if (role === "ADMIN") return "Administrator";
  return "Member";
}
