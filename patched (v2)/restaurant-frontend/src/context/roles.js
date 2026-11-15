// Where each role lands after logging in.
export const ROLE_HOME = {
  customer: "/menu",
  staff: "/staff/orders",
  admin: "/admin",
};

export function homePathForRole(role) {
  return ROLE_HOME[role] || "/menu";
}
