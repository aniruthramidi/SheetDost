import { prisma } from "../platform/db";
export type Role = "OWNER" | "ADMIN" | "MEMBER";
const RANK: Record<Role, number> = { MEMBER: 1, ADMIN: 2, OWNER: 3 };
export function hasRole(actual: Role | null | undefined, required: Role): boolean {
  return !!actual && RANK[actual] >= RANK[required];
}
// Every workspace-scoped query goes through membership first; no query by
// workspaceId alone. Throws if user is not a member (isolation boundary).
export async function requireMembership(userId: string, workspaceId: string, required: Role = "MEMBER") {
  const m = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId, workspaceId } },
  });
  if (!m || !hasRole(m.role as Role, required)) throw new Error("FORBIDDEN");
  return m;
}
export async function listUserWorkspaces(userId: string) {
  return prisma.membership.findMany({
    where: { userId }, include: { workspace: true }, orderBy: { createdAt: "asc" },
  });
}
export function slugify(name: string): string {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "workspace";
}
export async function createWorkspace(userId: string, name: string) {
  const base = slugify(name);
  const slug = `${base}-${Math.random().toString(36).slice(2, 7)}`;
  return prisma.workspace.create({
    data: { name, slug, memberships: { create: { userId, role: "OWNER" } } },
  });
}
export async function deleteWorkspace(userId: string, workspaceId: string) {
  await requireMembership(userId, workspaceId, "OWNER");
  // Cascades remove memberships, connections (encrypted tokens), syncs, runs, links.
  return prisma.workspace.delete({ where: { id: workspaceId } });
}
