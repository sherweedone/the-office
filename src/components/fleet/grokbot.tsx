import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { syncApply, syncStatus } from "@/lib/fleet/grokbot.functions";
import type { SyncSnapshot } from "@/lib/fleet/sync-store";
import { useDesk } from "@/lib/fleet/store";

const SAMPLE = `{
  "agents": [
    { "id": "nova", "task": "Coordina el sprint de lanzamiento", "status": "espera" },
    { "id": "kira", "task": "Ajusta iluminación del estudio 3D", "status": "trabajando" }
  ],
  "approvals": [
    {
      "id": "demo-release",
      "room": "design",
      "agentName": "Diseño",
      "title": "Estudio arquitectónico 3D",
      "body": "Mesas de roble, divisores de vidrio y placas minimalistas listas.",
      "verdict": "later"
    }
  ]
}`;

function applyLocal(snapshot: SyncSnapshot) {
  useDesk.getState().setSync(snapshot.tasks, snapshot.approvals, snapshot.at || snapshot.source);
  for (const approval of snapshot.approvals) {
    if (approval.verdict) useDesk.getState().decide(approval.id, approval.verdict);
  }
}

export function GrokBotButton() {
  const [open, setOpen] = useState(false);
  const [json, setJson] = useState(SAMPLE);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const stamp = useDesk((state) => state.syncStamp);
  const closeToken = useDesk((state) => state.closeOverlaysToken);

  useEffect(() => {
    if (closeToken > 0) setOpen(false);
  }, [closeToken]);

  useEffect(() => {
    let stop = false;
    const pull = () => {
      syncStatus()
        .then((snapshot) => {
          if (!stop) applyLocal(snapshot);
        })
        .catch(() => undefined);
    };
    pull();
    const timer = window.setInterval(pull, 5000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function send() {
    setBusy(true);
    setNotice("");
    try {
      const payload = JSON.parse(json) as unknown;
      const snapshot = await syncApply({ data: { payload } });
      applyLocal(snapshot);
      setNotice(snapshot.source === "sync" ? "Sincronizado en vivo." : "Respaldo local activo.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Ese JSON no se pudo aplicar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-10 items-center gap-2 rounded-full bg-ink-2 px-3 text-sm text-paper transition hover:bg-ink-2/80"
      >
        <span className={`h-2 w-2 rounded-full ${stamp && stamp !== "local" ? "bg-moss" : "bg-apricot"}`} />
        Sincronizar
      </button>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/75 p-3 backdrop-blur-xs sm:items-center"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="sync-title"
            className="flex max-h-[85dvh] w-full max-w-xl flex-col gap-3 overflow-y-auto rounded-3xl border border-line-dark bg-ink-2 p-5 text-paper shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="sync-title" className="font-display text-2xl leading-none">
                  Sincronización segura
                </h2>
                <p className="mt-1 text-xs text-fog">Estados, tareas y aprobaciones vía JSON o POST /api/status-sync.</p>
              </div>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => setOpen(false)}
                className="grid h-10 w-10 place-items-center rounded-full bg-ink text-fog hover:text-paper"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <label className="text-sm text-fog">
              JSON en vivo
              <textarea
                value={json}
                onChange={(event) => setJson(event.target.value)}
                rows={12}
                spellCheck={false}
                className="mt-1 w-full resize-none rounded-2xl border border-line-dark bg-ink p-3 font-mono text-xs text-paper"
              />
            </label>
            <button
              type="button"
              onClick={() => void send()}
              disabled={busy}
              className="h-11 rounded-full bg-apricot text-sm font-medium text-ink disabled:opacity-60"
            >
              {busy ? "Aplicando…" : "Aplicar al equipo"}
            </button>
            <p className="text-xs leading-snug text-fog">
              Cualquier bot o automatización puede empujar estados a POST /api/status-sync. Estado: {stamp || "local"}.
            </p>
            {notice ? <p className="text-sm text-apricot">{notice}</p> : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
