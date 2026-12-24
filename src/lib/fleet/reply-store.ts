import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { AGENTS, agentById, leadOf, type RoomId } from "@/lib/fleet/model";
import { isRoom } from "@/lib/fleet/hq";

export type HqReply = {
  id: string;
  agentId: string;
  agentName: string;
  room: RoomId;
  message: string;
  at: string;
  read: boolean;
};

export type SentMessage = {
  id: string;
  agentId: string;
  room: RoomId;
  targetType: "hq" | "department" | "agent";
  targetName: string;
  message: string;
  at: string;
};

export type ReplyState = {
  ok: true;
  replies: HqReply[];
  sent: SentMessage[];
  unreadByAgent: Record<string, number>;
  totalUnread: number;
};

type DiskState = { replies: HqReply[]; sent: SentMessage[] };

const PRIMARY_FILE = join(process.cwd(), ".the-office-replies.json");
const TMP_FILE = join("/tmp", ".the-office-replies.json");
let activeFile = PRIMARY_FILE;
const bag = globalThis as typeof globalThis & { __officeReplies?: DiskState; __officeRepliesLoaded?: boolean };

function load(): DiskState {
  if (bag.__officeRepliesLoaded && bag.__officeReplies) return bag.__officeReplies;
  bag.__officeRepliesLoaded = true;
  try {
    let raw = "";
    try {
      raw = readFileSync(PRIMARY_FILE, "utf8");
      activeFile = PRIMARY_FILE;
    } catch {
      raw = readFileSync(TMP_FILE, "utf8");
      activeFile = TMP_FILE;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      bag.__officeReplies = { replies: parsed.filter(isReply), sent: [] };
    } else if (parsed && typeof parsed === "object") {
      const row = parsed as { replies?: unknown; sent?: unknown };
      bag.__officeReplies = {
        replies: Array.isArray(row.replies) ? row.replies.filter(isReply) : [],
        sent: Array.isArray(row.sent) ? row.sent.filter(isSent) : [],
      };
    } else {
      bag.__officeReplies = { replies: [], sent: [] };
    }
  } catch {
    bag.__officeReplies = { replies: [], sent: [] };
  }
  return bag.__officeReplies;
}

function isReply(value: unknown): value is HqReply {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === "string" && typeof row.agentId === "string" && typeof row.message === "string";
}

function isSent(value: unknown): value is SentMessage {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === "string" && typeof row.message === "string";
}

function persist(state: DiskState) {
  bag.__officeReplies = state;
  try {
    mkdirSync(dirname(activeFile), { recursive: true });
    writeFileSync(activeFile, JSON.stringify(state, null, 2));
  } catch {
    try {
      activeFile = TMP_FILE;
      writeFileSync(TMP_FILE, JSON.stringify(state, null, 2));
    } catch {
      /* memory remains the source of truth if the disk is read-only */
    }
  }
}

function snapshot(): ReplyState {
  const disk = load();
  const replies = disk.replies;
  const unreadByAgent: Record<string, number> = {};
  let totalUnread = 0;
  for (const reply of replies) {
    if (reply.read) continue;
    unreadByAgent[reply.agentId] = (unreadByAgent[reply.agentId] ?? 0) + 1;
    totalUnread += 1;
  }
  return { ok: true, replies: replies.slice(-80), sent: disk.sent.slice(-80), unreadByAgent, totalUnread };
}

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function resolveAgent(input: { agentId?: unknown; agentName?: unknown; room?: unknown }) {
  const id = clean(input.agentId, 80);
  if (id) {
    const byId = agentById(id);
    if (byId) return byId;
  }
  const name = clean(input.agentName, 80).toLowerCase();
  if (name) {
    const byName = AGENTS.find((agent) => agent.name.toLowerCase() === name || agent.id.toLowerCase() === name);
    if (byName) return byName;
  }
  const room = clean(input.room, 40);
  if (room && isRoom(room)) return leadOf(room);
  return leadOf("hq");
}

export function readReplies(): ReplyState {
  return snapshot();
}

export function addReply(input: {
  agentId?: unknown;
  agentName?: unknown;
  room?: unknown;
  message?: unknown;
}): ReplyState | { ok: false; error: string } {
  const message = clean(input.message, 2000);
  if (!message) return { ok: false, error: "Escribe un mensaje antes de enviar." };
  const agent = resolveAgent(input);
  const disk = load();
  const replies = disk.replies;
  replies.push({
    id: `reply-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    agentId: agent.id,
    agentName: agent.name,
    room: agent.room,
    message,
    at: new Date().toISOString(),
    read: false,
  });
  if (replies.length > 200) replies.splice(0, replies.length - 200);
  persist(disk);
  return snapshot();
}

export function recordSent(input: {
  agentId: string;
  room: string;
  targetType: "hq" | "department" | "agent";
  targetName: string;
  message: string;
}) {
  const disk = load();
  const room = isRoom(input.room) ? input.room : "hq";
  disk.sent.push({
    id: `sent-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    agentId: input.agentId,
    room,
    targetType: input.targetType,
    targetName: input.targetName,
    message: input.message.slice(0, 2000),
    at: new Date().toISOString(),
  });
  if (disk.sent.length > 200) disk.sent.splice(0, disk.sent.length - 200);
  persist(disk);
}

export function markRepliesRead(agentId?: unknown): ReplyState {
  const id = clean(agentId, 80);
  const disk = load();
  const replies = disk.replies;
  let changed = false;
  for (const reply of replies) {
    if (reply.read) continue;
    if (id && reply.agentId !== id) continue;
    reply.read = true;
    changed = true;
  }
  if (changed) persist(disk);
  return snapshot();
}
