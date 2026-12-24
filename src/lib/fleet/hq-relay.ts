import { AGENTS, agentById, leadOf, roomMeta } from "@/lib/fleet/model";
import { isRoom, officeWebhook } from "@/lib/fleet/hq";
import { recordSent } from "@/lib/fleet/reply-store";

export type HqTarget = "hq" | "department" | "agent";

export type HqNote = {
  id: string;
  message: string;
  room: string;
  targetType: HqTarget;
  targetName: string;
  status: "enviado" | "entregado";
  at: string;
};

type Seat = {
  secret: string;
  webhook: string;
  notes: HqNote[];
};

const bag = globalThis as typeof globalThis & { __officeHqRelay?: Seat };

function office(): Seat {
  bag.__officeHqRelay ??= { secret: "", webhook: "", notes: [] };
  return bag.__officeHqRelay;
}

export function rememberSecret(value: string | undefined): string {
  const secret = value?.trim() ?? "";
  if (!secret) return "";
  if (secret.length < 4 || secret.length > 500 || /\s/.test(secret)) return "";
  if (!process.env.OFFICE_WEBHOOK_SECRET?.trim()) office().secret = secret;
  return secret;
}

export function saveHq(input: { secret?: string; webhookUrl?: string }): { ok: true } | { ok: false; error: string } {
  const seat = office();
  if (typeof input.webhookUrl === "string") {
    const trimmed = input.webhookUrl.trim();
    if (!trimmed) {
      seat.webhook = "";
    } else {
      const checked = officeWebhook(trimmed);
      if (!checked) return { ok: false, error: "La URL del webhook debe comenzar con https://" };
      seat.webhook = checked;
    }
  }
  if (typeof input.secret === "string" && input.secret.trim()) {
    const saved = rememberSecret(input.secret);
    if (!saved) return { ok: false, error: "La clave del webhook no tiene un formato válido" };
  }
  return { ok: true };
}

export function hqPublic() {
  const seat = office();
  const envUrl = process.env.OFFICE_WEBHOOK_URL?.trim() || "";
  const envSecret = process.env.OFFICE_WEBHOOK_SECRET?.trim() || "";
  const webhookUrl = seat.webhook || envUrl;
  return {
    webhookUrl,
    secretReady: Boolean(envSecret || seat.secret),
    fromEnv: Boolean(envSecret),
    notes: seat.notes.slice(-20),
  };
}

export async function webhookReach(): Promise<string> {
  const url = officeWebhook(office().webhook);
  if (!url) return "Configura tu URL de webhook para activar envíos reales.";
  return "Webhook configurado y listo para recibir envíos.";
}

function resolveTarget(input: { targetType?: string; targetId?: string; room?: string }) {
  const hqLead = leadOf("hq");
  const kind: HqTarget =
    input.targetType === "department" || input.targetType === "agent" ? input.targetType : "hq";

  if (kind === "department") {
    const room = input.targetId && isRoom(input.targetId) ? input.targetId : input.room && isRoom(input.room) ? input.room : "hq";
    const lead = leadOf(room);
    return { targetType: "department" as const, room, agentId: lead.id, targetName: roomMeta(room).dept };
  }

  if (kind === "agent") {
    const found = (input.targetId ? agentById(input.targetId) : undefined) ?? AGENTS[0];
    return { targetType: "agent" as const, room: found.room, agentId: found.id, targetName: found.name };
  }

  const room = input.room && isRoom(input.room) ? input.room : "hq";
  return { targetType: "hq" as const, room, agentId: hqLead.id, targetName: hqLead.name };
}

export async function deliverHq(input: {
  message: string;
  room?: string;
  targetType?: string;
  targetId?: string;
  secret?: string;
}): Promise<
  | { ok: true; note: HqNote; agentId: string; room: string; targetType: HqTarget }
  | { ok: false; error: string }
> {
  const text = input.message.replace(/\s+/g, " ").trim();
  if (!text) return { ok: false, error: "Escribe un mensaje antes de enviar." };
  if (text.length > 2000) return { ok: false, error: "El mensaje supera los 2000 caracteres." };

  const seat = office();
  const url = officeWebhook(seat.webhook);
  if (!url) {
    return { ok: false, error: "Falta configurar la URL del webhook en este panel o en OFFICE_WEBHOOK_URL." };
  }

  const secret = process.env.OFFICE_WEBHOOK_SECRET?.trim() || input.secret?.trim() || seat.secret;
  const target = resolveTarget(input);
  recordSent({
    agentId: target.agentId,
    room: target.room,
    targetType: target.targetType,
    targetName: target.targetName,
    message: text,
  });

  const payload = {
    source: "the-office",
    message: text,
    room: target.room,
    targetType: target.targetType,
    targetId: target.agentId,
    targetName: target.targetName,
    sentAt: new Date().toISOString(),
  };

  try {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (secret) {
      headers["authorization"] = `Bearer ${secret}`;
      headers["x-webhook-secret"] = secret;
    }
    const response = await fetch(url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers,
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const detail = (await response.text()).replace(/\s+/g, " ").slice(0, 140);
      return { ok: false, error: `El webhook respondió ${response.status}${detail ? `: ${detail}` : ""}` };
    }
    const note: HqNote = {
      id: `note-${Date.now()}`,
      message: text,
      room: target.room,
      targetType: target.targetType,
      targetName: target.targetName,
      status: "entregado",
      at: new Date().toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }),
    };
    seat.notes.push(note);
    if (seat.notes.length > 30) seat.notes.splice(0, seat.notes.length - 30);
    return { ok: true, note, agentId: target.agentId, room: target.room, targetType: target.targetType };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? `No pude contactar el webhook: ${error.message}` : "No pude contactar el webhook",
    };
  }
}
