import { describe, it, expect, vi } from "vitest";
// Mock Prisma: membership table with one user in ws-a only.
vi.mock("@/lib/platform/db", () => ({
  prisma: {
    membership: {
      findUnique: vi.fn(async ({ where }: { where: { userId_workspaceId: { userId: string; workspaceId: string } } }) =>
        where.userId_workspaceId.userId === "user-1" && where.userId_workspaceId.workspaceId === "ws-a"
          ? { id: "m1", role: "MEMBER", userId: "user-1", workspaceId: "ws-a" } : null),
      findMany: vi.fn(async ({ where }: { where: { userId: string } }) => where.userId === "user-1" ? [{ id: "m1" }] : []),
    },
    workspace: { delete: vi.fn(async () => ({})) },
  },
}));
import { requireMembership, hasRole, slugify, deleteWorkspace } from "@/lib/workspaces/service";
describe("workspace isolation", () => {
  it("member can access own workspace", async () => {
    await expect(requireMembership("user-1", "ws-a")).resolves.toMatchObject({ role: "MEMBER" });
  });
  it("non-member is forbidden from another workspace", async () => {
    await expect(requireMembership("user-1", "ws-b")).rejects.toThrow("FORBIDDEN");
    await expect(requireMembership("user-2", "ws-a")).rejects.toThrow("FORBIDDEN");
  });
  it("member cannot delete workspace (OWNER only)", async () => {
    await expect(deleteWorkspace("user-1", "ws-a")).rejects.toThrow("FORBIDDEN");
  });
  it("role ranking", () => {
    expect(hasRole("OWNER", "ADMIN")).toBe(true);
    expect(hasRole("MEMBER", "ADMIN")).toBe(false);
    expect(hasRole(null, "MEMBER")).toBe(false);
  });
  it("slugify", () => { expect(slugify("My Business!")).toBe("my-business"); });
});
