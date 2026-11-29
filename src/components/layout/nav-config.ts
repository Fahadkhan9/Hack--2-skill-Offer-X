import type { Role } from "@/generated/prisma/enums";

export interface NavItem {
  href: string;
  label: string;
}

const shared: NavItem[] = [
  { href: "/insights", label: "Transparency dashboard" },
  { href: "/reports", label: "Fraud reports" },
  { href: "/appeals", label: "Blacklist & appeals" },
  { href: "/notifications", label: "Notifications" },
];

/** Navigation per role – each role only sees the areas it is authorized for. */
export const NAV_BY_ROLE: Record<Role, NavItem[]> = {
  CANDIDATE: [
    { href: "/candidate", label: "My offers" },
    { href: "/candidate/offers/new", label: "Upload offer letter" },
    { href: "/candidate/consent", label: "Sharing & consent" },
    ...shared,
  ],
  HR: [
    { href: "/hr", label: "Organization offers" },
    { href: "/hr/offers/new", label: "Issue an offer" },
    { href: "/review", label: "Verification queue" },
    { href: "/hr/lookup", label: "Candidate offer check" },
    { href: "/hr/organization", label: "Organization" },
    ...shared,
  ],
  COMPANY_ADMIN: [
    { href: "/hr", label: "Organization offers" },
    { href: "/hr/offers/new", label: "Issue an offer" },
    { href: "/review", label: "Verification queue" },
    { href: "/hr/lookup", label: "Candidate offer check" },
    { href: "/hr/organization", label: "Organization & team" },
    ...shared,
  ],
  COORDINATOR: [{ href: "/coordinator", label: "Placement dashboard" }, ...shared],
  ADMIN: [
    { href: "/admin", label: "Admin overview" },
    { href: "/admin/organizations", label: "Organization verification" },
    { href: "/review", label: "Offer verification queue" },
    { href: "/admin/reports", label: "Fraud investigations" },
    { href: "/admin/appeals", label: "Appeals" },
    { href: "/admin/blacklist", label: "Blacklist register" },
    { href: "/admin/audit", label: "Audit trail" },
    { href: "/insights", label: "Transparency dashboard" },
    { href: "/notifications", label: "Notifications" },
  ],
};

export const ROLE_LABEL: Record<Role, string> = {
  CANDIDATE: "Candidate",
  HR: "HR professional",
  COMPANY_ADMIN: "Company admin",
  COORDINATOR: "Placement coordinator",
  ADMIN: "Platform admin",
};
