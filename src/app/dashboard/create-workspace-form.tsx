"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Aricon, iconPlus, iconCheck } from "@aricons/react";
export function CreateWorkspaceForm() {
  const router = useRouter(); const [error, setError] = useState("");
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const name = String(new FormData(e.currentTarget).get("name") ?? "");
    const res = await fetch("/api/workspaces", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) });
    if (!res.ok) { setError("Could not create workspace"); return; }
    e.currentTarget.reset(); router.refresh();
  }
  return (
    <form onSubmit={onSubmit} className="mt-8 flex gap-2">
      <input name="name" required maxLength={80} autoComplete="organization" aria-label="Workspace name" placeholder="Workspace name (e.g. My Business)" className="flex-1 rounded-lg border px-3 py-2" />
      <button className="flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-white"><Aricon icon={iconPlus} size={16} morph={{ states: { hover: iconCheck } }} />Create workspace</button>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </form>
  );
}
