import { createClient } from "@supabase/supabase-js";
import type { Visit } from "../types";
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const base = location.origin + location.pathname;
export const invite = (token: string) => base + "#/join/" + token;
const match = location.hash.match(/^#\/join\/([a-f0-9]{64})$/);
window.addEventListener("hashchange", () => {
  if (/^#\/join\/[a-f0-9]{64}$/.test(location.hash)) location.reload();
});
if (match) {
  sessionStorage.removeItem("guest");
  history.replaceState(null, "", base + "#/join");
}
export const client =
  url && key ? createClient(url, key, { auth: { flowType: "pkce" } }) : null;
export function database() {
  if (!client)
    throw Error(
      "Connect Supabase in .env.local to continue. See README for setup.",
    );
  return client;
}
async function call<T>(name: string, args: object): Promise<T> {
  const { data, error } = await database().rpc(name, args);
  if (error || data?.error) throw Error(error?.message || data.error);
  return data;
}
export const redrawAll = (
  eid: string,
  expected_version: string,
  confirmation: string,
) =>
  call<import("../types").Invite[]>("redraw_all", {
    eid,
    expected_version,
    confirmation,
  });
export const organize = <T>(op: string, eid?: string, d: object = {}) =>
  call<T>("organize", { op, eid: eid || null, d });
let pending = match?.[1];
export async function visit(op = "read", d: object = {}) {
  if (pending) {
    const { session } = await call<{ session: string }>("visit", {
      op: "exchange",
      credential: pending,
    });
    sessionStorage.setItem("guest", session);
    pending = undefined;
  }
  const credential = sessionStorage.getItem("guest");
  if (!credential)
    throw Error("Open the link your organizer shared or paste it here.");
  return call<Visit>("visit", { op, credential, d });
}
export const message = (x: unknown) =>
  x instanceof Error ? x.message : "Something went wrong. Try again.";
export function fields(form: HTMLFormElement) {
  return Object.fromEntries(
    Array.from(new FormData(form), ([k, v]) => [k, String(v).trim()]),
  );
}
export const date = (s: string) =>
  new Date(s + "T00:00:00").toLocaleDateString("en-GB", {
    dateStyle: "medium",
  });

export const copyInvite = (pid: string) => call<string>("copy_invite", { pid });
export async function organizerRecipient(pid: string) {
  const name = await call<string | null>("organizer_recipient", { pid });
  if (!name) throw Error("No current assignment. Refresh the event.");
  return name;
}

export const organizerWishlist = (pid: string) =>
  call<Record<string, string | null> | null>("organizer_wishlist", { pid });
