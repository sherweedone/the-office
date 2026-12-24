export type GrokBotCard = {
  id: string;
  name: string;
  title: string;
  color: string;
  kind: "bot" | "grupo";
  lastLine: string;
};

export type GrokTurn = {
  role: "tu" | "bot";
  text: string;
};

const COLORS = ["#e36a2f", "#d84b73", "#6d5bd0", "#3c9a78", "#3a92d0", "#e0a15a", "#3a4fd0", "#e892a8"];

const HOSTS =
  /^https:\/\/(?:[a-z0-9-]+\.)*(?:cursorvm\.com|cursor\.sh)(?::\d{2,5})?$/i;

export function gatewayOrigin(input: string, allowLoopback = false): string | null {
  const raw = input.trim();
  if (!raw || raw.length > 200 || /[\s@]/.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.username || url.password || url.search || url.hash) return null;
  const origin = url.origin;
  if (allowLoopback && url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1")) {
    return origin;
  }
  if (HOSTS.test(origin) && url.protocol === "https:") return origin;
  return null;
}

function textOf(value: unknown, max = 280): string {
  if (typeof value === "string") return value.replace(/\s+/g, " ").trim().slice(0, max);
  if (!value || typeof value !== "object") return "";
  const row = value as { text?: unknown; content?: unknown };
  return textOf(row.text ?? row.content, max);
}

function listFrom(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];
  const row = payload as { agents?: unknown; agent?: unknown; entries?: unknown; messages?: unknown; items?: unknown };
  for (const key of [row.agents, row.entries, row.messages, row.items] as const) {
    if (Array.isArray(key)) return key;
  }
  return row.agent ? [row.agent] : [];
}

export function readBots(payload: unknown): GrokBotCard[] {
  const cards: GrokBotCard[] = [];
  for (const item of listFrom(payload)) {
    if (!item || typeof item !== "object") continue;
    const row = item as {
      id?: unknown;
      name?: unknown;
      title?: unknown;
      description?: unknown;
      avatarColor?: unknown;
      avatar_color?: unknown;
      hidden_from_sidebar?: unknown;
      hiddenFromSidebar?: unknown;
      isGroup?: unknown;
      is_group?: unknown;
      member_ids?: unknown;
      members?: unknown;
    };
    if (row.hidden_from_sidebar === true || row.hiddenFromSidebar === true) continue;
    const id = textOf(row.id, 80);
    if (!id) continue;
    const name = textOf(row.name, 48) || textOf(row.title, 48) || "Bot";
    const title = textOf(row.description, 120) || textOf(row.title, 80) || "Sin oficio";
    const colorRaw = textOf(row.avatarColor ?? row.avatar_color, 16);
    const color = /^#[0-9a-f]{6}$/i.test(colorRaw) ? colorRaw : COLORS[cards.length % COLORS.length];
    const grouped = row.isGroup === true || row.is_group === true || Array.isArray(row.member_ids) || Array.isArray(row.members);
    cards.push({ id, name, title, color, kind: grouped ? "grupo" : "bot", lastLine: "" });
    if (cards.length >= 24) break;
  }
  return cards;
}

export function readTurns(payload: unknown): GrokTurn[] {
  const turns: GrokTurn[] = [];
  for (const item of listFrom(payload)) {
    if (!item || typeof item !== "object") continue;
    const row = item as { role?: unknown; text?: unknown; content?: unknown; kind?: unknown; type?: unknown };
    const kind = textOf(row.kind ?? row.type, 40);
    if (kind && kind !== "message" && kind !== "send-message") continue;
    const text = textOf(row.text ?? row.content, 500);
    if (!text) continue;
    const role = textOf(row.role, 20).toLowerCase();
    turns.push({ role: role === "user" || role === "human" || role === "tu" ? "tu" : "bot", text });
    if (turns.length >= 40) break;
  }
  return turns.slice(-12);
}
