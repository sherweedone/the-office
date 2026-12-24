import { ROOM_IDS, type RoomId } from "@/lib/fleet/model";

export const DEFAULT_OFFICE_WEBHOOK = "";

export const HQ_AGENT_CHAT_URL =
  (typeof import.meta !== "undefined" && (import.meta.env?.VITE_GROKBOT_AGENT_URL as string | undefined)?.trim()) || "";

export function isRoom(value: string): value is RoomId {
  return (ROOM_IDS as readonly string[]).includes(value);
}

export function officeWebhook(input: string | undefined): string | null {
  const raw = (input?.trim() || process.env.OFFICE_WEBHOOK_URL?.trim() || DEFAULT_OFFICE_WEBHOOK).slice(0, 300);
  if (!raw || /\s/.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.hash) return null;
  return url.origin + url.pathname + url.search;
}
