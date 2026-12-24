import { createServerFn } from "@tanstack/react-start";
import { AGENTS, ROOM_IDS, leadOf, roomMeta, type Draft, type RoomId } from "@/lib/fleet/model";

const KNOWN_ROOMS = new Set<string>(ROOM_IDS);

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function parseDraft(raw: unknown): Draft | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Record<string, unknown>;
  const promise = clean(data.promise, 180);
  if (!promise) return null;

  const days = Array.isArray(data.days)
    ? data.days
        .slice(0, 5)
        .map((item, idx) => {
          const row = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
          return {
            label: clean(row.label, 24) || `Día ${idx + 1}`,
            line: clean(row.line, 180),
          };
        })
        .filter((d) => d.line)
    : [];

  const packs = Array.isArray(data.packs)
    ? data.packs
        .map((item) => {
          const row = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
          const roomRaw = clean(row.room, 32);
          if (!KNOWN_ROOMS.has(roomRaw)) return null;
          const room = roomRaw as RoomId;
          const strongest = clean(row.strongest, 200);
          if (!strongest) return null;
          const needsYes = clean(row.needsYes, 160) || undefined;
          const rawLines = row.lines && typeof row.lines === "object" ? (row.lines as Record<string, unknown>) : {};
          const lines: Record<string, string> = {};
          for (const [k, v] of Object.entries(rawLines)) {
            const text = clean(v, 160);
            if (text) lines[k] = text;
          }
          return {
            room,
            count: Math.max(1, Number(row.count) || 2),
            strongest,
            needsYes,
            lines,
          };
        })
        .filter((p): p is NonNullable<typeof p> => p !== null)
    : [];

  const reviews = Array.isArray(data.reviews)
    ? data.reviews
        .slice(0, 6)
        .map((item, idx) => {
          const row = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
          const roomRaw = clean(row.room, 32);
          const room: RoomId = KNOWN_ROOMS.has(roomRaw) ? (roomRaw as RoomId) : "hq";
          const title = clean(row.title, 100);
          const body = clean(row.body, 280);
          if (!title || !body) return null;
          return {
            id: clean(row.id, 48) || `grok-rev-${Date.now()}-${idx}`,
            room,
            agentName: clean(row.agentName, 48) || leadOf(room).name,
            title,
            body,
          };
        })
        .filter((r): r is NonNullable<typeof r> => r !== null)
    : [];

  const handovers = Array.isArray(data.handovers)
    ? data.handovers
        .slice(0, 6)
        .map((item, idx) => {
          const row = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
          const from = clean(row.from, 48);
          const to = clean(row.to, 48);
          const note = clean(row.note, 180);
          if (!from || !to || !note) return null;
          return { id: `ho-${Date.now()}-${idx}`, from, to, note };
        })
        .filter((h): h is NonNullable<typeof h> => h !== null)
    : [];

  if (!packs.length || !reviews.length) return null;
  return { promise, days, packs, reviews, handovers, proofs: [] };
}

export const grokStatus = createServerFn({ method: "GET" }).handler(async () => ({
  enabled: Boolean(process.env.XAI_API_KEY?.trim()),
}));

export const draftFleet = createServerFn({ method: "POST" })
  .validator((input: { goal: string; client: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true; draft: Draft } | { ok: false }> => {
    const apiKey = process.env.XAI_API_KEY?.trim();
    if (!apiKey) return { ok: false };

    const roomsSummary = ROOM_IDS.map((id) => `${id} (${roomMeta(id).dept}): ${AGENTS.filter((a) => a.room === id).map((a) => a.name).join(", ")}`).join("; ");

    try {
      const response = await fetch("https://api.x.ai/v1/chat/completions", {
        method: "POST",
        signal: AbortSignal.timeout(25000),
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: process.env.XAI_MODEL?.trim() || "grok-3-mini",
          temperature: 0.4,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content: `Eres el coordinador de The Office (La Oficina), un estudio virtual de agentes IA. Responde solo JSON válido con las claves: promise (string), days ([{label, line}]), packs ([{room, count, strongest, needsYes?, lines: Record<agentId, string>}]), reviews ([{id, room, agentName, title, body}]), handovers ([{from, to, note}]). Salas disponibles: ${roomsSummary}.`,
            },
            {
              role: "user",
              content: `Proyecto: ${data.client}. Objetivo: ${data.goal}`,
            },
          ],
        }),
      });
      if (!response.ok) return { ok: false };
      const body = (await response.json()) as { choices?: { message?: { content?: string } }[] };
      const content = body.choices?.[0]?.message?.content;
      if (!content) return { ok: false };
      const draft = parseDraft(JSON.parse(content));
      if (!draft) return { ok: false };
      return { ok: true, draft };
    } catch {
      return { ok: false };
    }
  });
