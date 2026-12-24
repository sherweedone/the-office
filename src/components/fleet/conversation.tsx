import { useEffect, useMemo, useRef, useState } from "react";
import { Mic, Send, Volume2, VolumeX } from "lucide-react";
import { agentsIn, leadOf, roomMeta, type RoomId } from "@/lib/fleet/model";
import { previewPathPrefix } from "@/lib/preview-path-prefix";
import { markRoomRead, refreshReplies, requestReplyRefresh, useReplies } from "@/lib/fleet/replies";
import { useDesk } from "@/lib/fleet/store";

type SpeechRec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

function recognitionCtor(): (new () => SpeechRec) | null {
  if (typeof window === "undefined") return null;
  const w = window as typeof window & {
    SpeechRecognition?: new () => SpeechRec;
    webkitSpeechRecognition?: new () => SpeechRec;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function formatAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("es-ES", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

function speak(text: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "es-ES";
  const voices = window.speechSynthesis.getVoices();
  const spanish = voices.filter((voice) => voice.lang.toLowerCase().startsWith("es"));
  const female = spanish.find((voice) => /female|mujer|paulina|monica|mónica|helena|sabina|laura/i.test(voice.name));
  utterance.voice = female ?? spanish[0] ?? null;
  window.speechSynthesis.speak(utterance);
}

function channelUrl(): string {
  const prefix = previewPathPrefix(window.location.hostname, window.location.pathname) ?? "";
  return `${prefix}/api/message-hq`;
}

export function ConversationBox({ room }: { room: RoomId }) {
  const replies = useReplies((s) => s.replies);
  const sent = useReplies((s) => s.sent);
  const unreadByAgent = useReplies((s) => s.unreadByAgent);
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const recRef = useRef<SpeechRec | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const spoken = useRef(new Set<string>());
  const primed = useRef(false);
  const lead = leadOf(room);
  const crew = agentsIn(room);
  const micSupported = typeof window !== "undefined" && Boolean(recognitionCtor());

  const thread = useMemo(() => {
    const outgoing = sent
      .filter((item) => item.room === room || item.agentId === lead.id || crew.some((agent) => agent.id === item.agentId))
      .map((item) => ({
        id: item.id,
        kind: "sent" as const,
        name: "Tú",
        text: item.message,
        at: item.at,
        to: item.targetName,
      }));
    const incoming = replies
      .filter((item) => item.room === room)
      .map((item) => ({
        id: item.id,
        kind: "reply" as const,
        name: item.agentName,
        text: item.message,
        at: item.at,
        to: "",
      }));
    return [...outgoing, ...incoming].sort((a, b) => a.at.localeCompare(b.at));
  }, [sent, replies, room, lead.id, crew]);

  useEffect(() => {
    const ids = crew.map((agent) => agent.id);
    if (ids.some((id) => (unreadByAgent[id] ?? 0) > 0)) void markRoomRead(room, ids);
  }, [room, unreadByAgent, crew]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [thread.length, room]);

  useEffect(() => {
    const incoming = replies.filter((item) => item.room === room);
    if (!primed.current) {
      for (const item of incoming) spoken.current.add(item.id);
      primed.current = true;
      return;
    }
    if (!autoSpeak) return;
    const fresh = incoming.filter((item) => !spoken.current.has(item.id));
    for (const item of fresh) spoken.current.add(item.id);
    const last = fresh[fresh.length - 1];
    if (last) speak(`${last.agentName}. ${last.message}`);
  }, [replies, room, autoSpeak]);

  async function send() {
    const text = draft.trim();
    if (!text) return;
    setBusy(true);
    setNotice("");
    try {
      const res = await fetch(channelUrl(), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          message: text,
          targetType: "department",
          targetId: room,
          room,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; agentId?: string };
      if (!res.ok || !data.ok) {
        setNotice(data.error || "No se pudo enviar.");
        return;
      }
      setDraft("");
      setNotice("Enviado.");
      useDesk.getState().setHqOrder({
        id: Date.now(),
        room,
        line: text,
        agentId: data.agentId || lead.id,
        targetType: "department",
      });
      requestReplyRefresh();
      void refreshReplies();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "No se pudo enviar.");
    } finally {
      setBusy(false);
    }
  }

  function toggleMic() {
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setNotice("Este navegador no admite dictado por voz.");
      return;
    }
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    const rec = new Ctor();
    rec.lang = "es-ES";
    rec.continuous = false;
    rec.interimResults = true;
    rec.onresult = (event) => {
      const parts: string[] = [];
      for (let i = 0; i < event.results.length; i++) {
        const piece = event.results[i]?.[0]?.transcript;
        if (piece) parts.push(piece);
      }
      if (parts.length) setDraft(parts.join(" ").trim());
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
      setNotice("No pude iniciar el micrófono.");
    }
  }

  return (
    <section className="flex min-h-[28rem] flex-col overflow-hidden rounded-3xl border border-white/10 bg-ink-2 text-paper shadow-xl">
      <header className="flex items-start justify-between gap-3 border-b border-line-dark px-4 py-3">
        <div>
          <h3 className="font-display text-2xl leading-none">Conversación</h3>
          <p className="mt-1 text-xs text-fog">
            {roomMeta(room).dept} · {lead.name}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAutoSpeak((value) => !value)}
          className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs ${
            autoSpeak ? "bg-apricot text-ink" : "bg-ink text-fog"
          }`}
          aria-pressed={autoSpeak}
        >
          {autoSpeak ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          {autoSpeak ? "Audio activo" : "Leer en voz alta"}
        </button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-4 py-3">
        {thread.length === 0 ? (
          <p className="m-auto text-center text-sm text-fog">Todavía no hay mensajes en esta sala.</p>
        ) : null}
        {thread.map((item) => (
          <article
            key={item.id}
            className={`max-w-[88%] rounded-2xl px-3 py-2 text-sm ${
              item.kind === "sent" ? "ml-auto bg-apricot text-ink" : "mr-auto border border-white/10 bg-ink text-paper"
            }`}
          >
            <div className={`flex items-center justify-between gap-3 text-[11px] ${item.kind === "sent" ? "text-ink/70" : "text-fog"}`}>
              <span>{item.kind === "sent" ? `Tú → ${item.to}` : item.name}</span>
              <span>{formatAt(item.at)}</span>
            </div>
            <p className="mt-1 leading-snug">{item.text}</p>
            {item.kind === "reply" ? (
              <button
                type="button"
                onClick={() => speak(`${item.name}. ${item.text}`)}
                className="mt-2 inline-flex h-7 items-center gap-1 rounded-full bg-white/10 px-2 text-[11px] text-paper"
              >
                <Volume2 className="h-3 w-3" />
                Escuchar
              </button>
            ) : null}
          </article>
        ))}
        <div ref={endRef} />
      </div>
      <form
        className="flex items-end gap-2 border-t border-line-dark p-3"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={2}
          placeholder={`Escribe a ${roomMeta(room).dept}…`}
          className="min-h-[3.2rem] flex-1 resize-none rounded-2xl border border-line-dark bg-ink px-3 py-2 text-sm text-paper placeholder:text-fog/60"
        />
        <button
          type="button"
          onClick={toggleMic}
          aria-label={listening ? "Detener dictado" : "Dictar por voz"}
          title={micSupported ? "Dictar por voz" : "Dictado no disponible"}
          className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${
            listening ? "animate-pulse bg-apricot text-ink" : "bg-ink text-paper"
          }`}
        >
          <Mic className="h-4 w-4" />
        </button>
        <button
          type="submit"
          disabled={busy || !draft.trim()}
          className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-apricot px-4 text-sm font-medium text-ink disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          Enviar
        </button>
      </form>
      {notice ? <p className="px-4 pb-3 text-xs text-apricot">{notice}</p> : null}
    </section>
  );
}
