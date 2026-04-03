export const USER_ROLES = ["student", "worker", "admin"] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const DEFAULT_USER_ROLE: UserRole = "student";

export function isUserRole(value: string): value is UserRole {
  return USER_ROLES.includes(value as UserRole);
}
