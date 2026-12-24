import { AGENTS, ROOM_IDS, type Review, type RoomId, type Verdict } from "@/lib/fleet/model";

export type SyncApproval = Review & { verdict?: Verdict };

export type SyncSnapshot = {
  source: "local" | "sync";
  at: string;
  tasks: Record<string, string>;
  approvals: SyncApproval[];
};

const KNOWN_AGENTS = new Set(AGENTS.map((agent) => agent.id));
const KNOWN_ROOMS = new Set<string>(ROOM_IDS);

const globalBag = globalThis as typeof globalThis & { __theOfficeSync?: SyncSnapshot };

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function asVerdict(value: unknown): Verdict | undefined {
  return value === "yes" || value === "change" || value === "later" ? value : undefined;
}

export function readSync(): SyncSnapshot {
  globalBag.__theOfficeSync ??= { source: "local", at: "", tasks: {}, approvals: [] };
  return globalBag.__theOfficeSync;
}

export function applySync(payload: unknown): SyncSnapshot {
  const row = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  const tasks: Record<string, string> = {};
  if (Array.isArray(row.agents)) {
    for (const entry of row.agents) {
      if (!entry || typeof entry !== "object") continue;
      const item = entry as Record<string, unknown>;
      const id = text(item.id, 60);
      const task = text(item.task ?? item.note, 160);
      const status = text(item.status, 32);
      if (!id || !KNOWN_AGENTS.has(id)) continue;
      tasks[id] = [status, task].filter(Boolean).join(" · ");
    }
  }
  const approvals: SyncApproval[] = [];
  if (Array.isArray(row.approvals)) {
    for (const entry of row.approvals) {
      if (!entry || typeof entry !== "object") continue;
      const item = entry as Record<string, unknown>;
      const id = text(item.id, 60);
      const roomRaw = text(item.room, 32);
      const room: RoomId = KNOWN_ROOMS.has(roomRaw) ? (roomRaw as RoomId) : "hq";
      const title = text(item.title, 90);
      const body = text(item.body, 280);
      const agentName = text(item.agentName, 48) || "Agente";
      if (!id || !title || !body) continue;
      approvals.push({ id, room, agentName, title, body, verdict: asVerdict(item.verdict) });
      if (approvals.length >= 20) break;
    }
  }
  const next: SyncSnapshot = {
    source: Object.keys(tasks).length || approvals.length ? "sync" : "local",
    at: new Date().toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }),
    tasks,
    approvals,
  };
  globalBag.__theOfficeSync = next;
  return next;
}
