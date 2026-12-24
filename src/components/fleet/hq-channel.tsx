import { useEffect, useState } from "react";
import { ExternalLink, MessageSquare, Send, X } from "lucide-react";
import { AGENTS, ROOM_IDS, leadOf, roomMeta, type RoomId } from "@/lib/fleet/model";
import { DEFAULT_OFFICE_WEBHOOK, HQ_AGENT_CHAT_URL } from "@/lib/fleet/hq";
import { previewPathPrefix } from "@/lib/preview-path-prefix";
import { useDesk } from "@/lib/fleet/store";
import { markAgentRead, requestReplyRefresh, useReplies } from "@/lib/fleet/replies";

function channelUrl(): string {
  const prefix = previewPathPrefix(window.location.hostname, window.location.pathname) ?? "";
  return `${prefix}/api/message-hq`;
}

async function readBody(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { ok: false, error: `El canal respondió ${res.status} y no devolvió JSON` };
  }
}

type Note = {
  id: string;
  message: string;
  room: string;
  targetType?: "hq" | "department" | "agent";
  targetName?: string;
  status: "enviado" | "entregado";
  at: string;
};

type PublicState = {
  webhookUrl: string;
  secretReady: boolean;
  fromEnv: boolean;
  notes: Note[];
  reach?: string;
};

const EMPTY: PublicState = { webhookUrl: DEFAULT_OFFICE_WEBHOOK, secretReady: false, fromEnv: false, notes: [] };

export function HqChannelButton() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<PublicState>(EMPTY);
  const [kind, setKind] = useState<"hq" | "department" | "agent">("hq");
  const [targetId, setTargetId] = useState("hq");
  const [message, setMessage] = useState("");
  const [secret, setSecret] = useState("");
  const [webhookUrl, setWebhookUrl] = useState(DEFAULT_OFFICE_WEBHOOK);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const setView = useDesk((s) => s.setView);
  const setHqOrder = useDesk((s) => s.setHqOrder);
  const compose = useDesk((s) => s.hqCompose);
  const closeToken = useDesk((s) => s.closeOverlaysToken);
  const hqLead = leadOf("hq");
  const replies = useReplies((s) => s.replies);
  const sentReplies = useReplies((s) => s.sent);
  const totalUnread = useReplies((s) => s.totalUnread);
  const unreadByAgent = useReplies((s) => s.unreadByAgent);

  useEffect(() => {
    if (closeToken > 0) setOpen(false);
  }, [closeToken]);

  useEffect(() => {
    if (!compose) return;
    setOpen(true);
    setKind(compose.type === "hq" ? "hq" : compose.type);
    setTargetId(compose.id);
  }, [compose]);

  const focusedAgentId =
    kind === "agent" ? targetId : kind === "department" ? leadOf((ROOM_IDS as readonly string[]).includes(targetId) ? (targetId as RoomId) : "hq").id : hqLead.id;

  useEffect(() => {
    if (!open) return;
    if (kind === "department") {
      const room = (ROOM_IDS as readonly string[]).includes(targetId) ? (targetId as RoomId) : "hq";
      for (const agent of AGENTS.filter((item) => item.room === room)) {
        if ((unreadByAgent[agent.id] ?? 0) > 0) void markAgentRead(agent.id);
      }
      return;
    }
    if ((unreadByAgent[focusedAgentId] ?? 0) > 0) void markAgentRead(focusedAgentId);
  }, [open, kind, targetId, focusedAgentId, unreadByAgent]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    fetch(channelUrl())
      .then(readBody)
      .then((data) => {
        const next = data as PublicState;
        setState(next);
        if (next.webhookUrl) setWebhookUrl(next.webhookUrl);
      })
      .catch((error: unknown) =>
        setNotice(error instanceof Error ? `No pude leer el canal: ${error.message}` : "No pude leer el canal"),
      );
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function saveKey() {
    setBusy(true);
    setNotice("");
    try {
      const res = await fetch(channelUrl(), {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(secret.trim() ? { "x-office-webhook-key": secret.trim() } : {}),
        },
        body: JSON.stringify({ secret, webhookUrl }),
      });
      const data = (await readBody(res)) as PublicState & { error?: string };
      if (!res.ok) {
        setNotice(data.error || "No se pudo guardar la configuración");
        return;
      }
      setState(data);
      setSecret("");
      setNotice(data.webhookUrl ? "Canal guardado y listo." : "URL limpiada.");
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    const text = message.trim();
    if (!text) return;
    setBusy(true);
    setNotice("");
    try {
      const res = await fetch(channelUrl(), {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(secret.trim() ? { "x-office-webhook-key": secret.trim() } : {}),
        },
        body: JSON.stringify({
          message: text,
          targetType: kind,
          targetId: kind === "hq" ? hqLead.id : targetId,
          room: kind === "department" ? targetId : "hq",
        }),
      });
      const data = (await readBody(res)) as PublicState & {
        ok?: boolean;
        error?: string;
        agentId?: string;
        room?: RoomId;
        targetType?: "hq" | "department" | "agent";
      };
      setState((prev) => ({ ...prev, ...data }));
      if (!res.ok || !data.ok) {
        setNotice(data.error || "El webhook no respondió.");
        return;
      }
      setMessage("");
      setNotice("Mensaje entregado al webhook.");
      setView("mission");
      setHqOrder({
        id: Date.now(),
        room: (data.room as RoomId) || "hq",
        line: text,
        agentId: data.agentId || hqLead.id,
        targetType: data.targetType || kind,
      });
      requestReplyRefresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative inline-flex h-10 items-center gap-2 rounded-full bg-apricot px-3.5 text-sm font-medium text-ink shadow-sm transition hover:brightness-105"
      >
        <MessageSquare className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Hablar con Dirección</span>
        <span className="sm:hidden">Dirección</span>
        {totalUnread > 0 ? (
          <span className="absolute -top-1 -right-1 inline-flex h-5 min-w-5 items-center justify-center gap-0.5 rounded-full bg-ink px-1 text-[10px] font-semibold text-apricot">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-apricot" />
            {totalUnread}
          </span>
        ) : null}
      </button>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/75 p-3 backdrop-blur-xs sm:items-center"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="hq-channel-title"
            className="flex max-h-[88dvh] w-full max-w-xl flex-col gap-3.5 overflow-y-auto rounded-3xl border border-line-dark bg-ink-2 p-5 text-paper shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="hq-channel-title" className="font-display text-2xl leading-none">
                  Hablar con Dirección
                </h2>
                <p className="mt-1 text-xs text-fog">
                  Envía órdenes a {hqLead.name}, a una sala completa o a cualquier agente vía webhook.
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => setOpen(false)}
                className="grid h-10 w-10 place-items-center rounded-full bg-ink text-fog transition hover:text-paper"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex gap-1 rounded-full bg-ink p-1">
              {(
                [
                  { id: "hq", label: "Dirección" },
                  { id: "department", label: "Sala" },
                  { id: "agent", label: "Agente" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setKind(tab.id);
                    if (tab.id === "department") setTargetId(ROOM_IDS[0]);
                    if (tab.id === "agent") setTargetId(AGENTS[0].id);
                  }}
                  className={`h-9 flex-1 rounded-full text-xs font-medium transition ${
                    kind === tab.id ? "bg-apricot text-ink" : "text-fog hover:text-paper"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {kind === "department" ? (
              <label className="text-xs text-fog">
                Departamento
                <select
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  className="mt-1 h-11 w-full rounded-2xl border border-line-dark bg-ink px-3 text-sm text-paper"
                >
                  {ROOM_IDS.map((id) => (
                    <option key={id} value={id}>
                      {roomMeta(id).dept}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            {kind === "agent" ? (
              <label className="text-xs text-fog">
                Agente
                <select
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  className="mt-1 h-11 w-full rounded-2xl border border-line-dark bg-ink px-3 text-sm text-paper"
                >
                  {AGENTS.map((agent) => (
                    <option key={agent.id} value={agent.id}>
                      {agent.name} · {agent.role}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            <label className="text-xs text-fog">
              Instrucción
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={4}
                placeholder="Ej. Revisen el sprint de hoy y preparen las entregas para las 5 PM…"
                className="mt-1 w-full resize-y rounded-2xl border border-line-dark bg-ink p-3 text-sm text-paper placeholder:text-fog/50"
              />
            </label>

            <button
              type="button"
              onClick={() => void send()}
              disabled={busy || !message.trim()}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-apricot px-5 text-sm font-medium text-ink disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {busy ? "Enviando…" : "Enviar orden"}
            </button>

            <details className="rounded-2xl border border-line-dark bg-ink/70 p-3 text-xs">
              <summary className="cursor-pointer font-medium text-paper">
                Configuración del webhook {state.webhookUrl ? "· Conectado" : "· Pendiente"}
              </summary>
              <div className="mt-3 flex flex-col gap-2.5">
                <label className="text-fog">
                  URL del webhook (HTTPS)
                  <input
                    type="url"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://api2.cursor.sh/automations/webhook/<tu-webhook-id>"
                    className="mt-1 h-10 w-full rounded-xl border border-line-dark bg-ink-2 px-3 text-xs text-paper placeholder:text-fog/50"
                  />
                </label>
                <label className="text-fog">
                  Clave / Bearer secret (opcional)
                  <input
                    type="password"
                    value={secret}
                    onChange={(e) => setSecret(e.target.value)}
                    placeholder={state.secretReady ? "•••••••• (configurada)" : "Pega tu clave webhook"}
                    className="mt-1 h-10 w-full rounded-xl border border-line-dark bg-ink-2 px-3 text-xs text-paper placeholder:text-fog/50"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => void saveKey()}
                  disabled={busy}
                  className="h-9 self-start rounded-full border border-line-dark bg-ink-2 px-4 text-xs font-medium text-paper hover:bg-ink"
                >
                  Guardar canal
                </button>
                {state.reach ? <p className="text-[11px] text-fog">{state.reach}</p> : null}
              </div>
            </details>

            {notice ? <p className="text-xs text-apricot">{notice}</p> : null}

            <div className="border-t border-line-dark pt-3">
              <p className="text-xs font-medium text-fog">Conversación</p>
              <ul className="mt-2 flex max-h-56 flex-col gap-2 overflow-y-auto">
                {[
                  ...sentReplies.map((note) => ({
                    id: note.id,
                    kind: "sent" as const,
                    name: note.targetName,
                    text: note.message,
                    at: note.at,
                    agentId: note.agentId,
                    room: note.room,
                  })),
                  ...replies.map((note) => ({
                    id: note.id,
                    kind: "reply" as const,
                    name: note.agentName,
                    text: note.message,
                    at: note.at,
                    agentId: note.agentId,
                    room: note.room,
                  })),
                ]
                  .filter((item) => {
                    if (kind === "agent") return item.agentId === targetId;
                    if (kind === "department") return item.room === targetId;
                    return item.agentId === hqLead.id || item.room === "hq";
                  })
                  .sort((a, b) => a.at.localeCompare(b.at))
                  .map((item) => (
                    <li
                      key={item.id}
                      className={`max-w-[90%] rounded-2xl px-3 py-2 text-xs ${
                        item.kind === "sent" ? "ml-auto bg-apricot text-ink" : "mr-auto border border-white/10 bg-ink text-paper"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 opacity-80">
                        <span>{item.kind === "sent" ? `Tú → ${item.name}` : item.name}</span>
                        <span>{new Date(item.at).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</span>
                      </div>
                      <p className="mt-1">{item.text}</p>
                    </li>
                  ))}
              </ul>
            </div>

            {HQ_AGENT_CHAT_URL ? (
              <a
                href={HQ_AGENT_CHAT_URL}
                className="inline-flex items-center gap-1.5 self-start text-xs text-fog underline underline-offset-4 hover:text-paper"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                Abrir chat directo del agente
              </a>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
