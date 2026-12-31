import { headers } from "next/headers";
import { auth } from "./server";
export async function sessionUserId(){ const s=await auth.api.getSession({headers:await headers()}); return s?.user.id; }
export function parseProvider(v:string){ const p=v.toUpperCase(); return p==="GOOGLE"||p==="ZOHO"?p:null; }
