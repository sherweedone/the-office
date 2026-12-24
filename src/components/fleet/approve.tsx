import { useState } from "react";
import { isClosed, leadOf, roomMeta, verdictKey } from "@/lib/fleet/model";
import { useCampaign, useDesk } from "@/lib/fleet/store";
import { Portrait } from "@/components/fleet/pebble";

export function Approve() {
  const campaign = useCampaign();
  const campaignId = useDesk((state) => state.campaignId);
  const verdicts = useDesk((state) => state.verdicts);
  const focusReview = useDesk((state) => state.focusReview);
  const decide = useDesk((state) => state.decide);
  const [note, setNote] = useState("");

  const open = campaign.reviews.filter((item) => !isClosed(verdicts[verdictKey(campaignId, item.id)]));
  const preferred = open.find((item) => item.id === focusReview) ?? open[0];

  if (!preferred) {
    return (
      <section className="rounded-3xl bg-paper px-6 py-16 text-center text-ink">
        <h2 className="font-display text-4xl">No hay aprobaciones pendientes</h2>
        <p className="mt-2 text-mute">La cola está limpia. Lo aprobado queda registrado en Proyectos.</p>
      </section>
    );
  }

  const later = verdicts[verdictKey(campaignId, preferred.id)] === "later";

  return (
    <section>
      <header className="mb-4">
        <h2 className="font-display text-4xl text-paper">Aprobaciones pendientes</h2>
        <p className="mt-1 max-w-2xl text-fog">
          Aquí llegan las piezas que tus agentes prepararon y necesitan tu visto bueno antes de publicarse o enviarse.
        </p>
      </header>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_22rem]">
        <div className="rounded-3xl bg-paper p-3">
          {preferred.image ? (
            <img src={preferred.image} alt="" className="aspect-square w-full rounded-2xl object-cover" />
          ) : (
            <blockquote className="flex aspect-square items-center rounded-2xl bg-paper-2 p-8 font-display text-3xl text-ink">
              {preferred.body}
            </blockquote>
          )}
        </div>
        <div className="rounded-3xl bg-paper p-4 text-ink">
          <Portrait room={preferred.room} alt="" className="h-16 w-16 rounded-full object-cover" />
          <h3 className="mt-3 font-display text-3xl">{preferred.title}</h3>
          <p className="mt-1 text-sm text-mute">
            {leadOf(preferred.room).name} · {roomMeta(preferred.room).dept}
          </p>
          <p className="mt-3">{preferred.body}</p>
          <p className="mt-3 text-sm text-mute tabular-nums">
            {open.length} en espera{later ? " · marcada para después" : ""}
          </p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => {
                decide(preferred.id, "yes");
                setNote("");
              }}
              className="inline-flex h-12 flex-1 items-center justify-center rounded-full bg-moss px-4 font-medium text-paper"
            >
              Sí, úsalo
            </button>
            <button
              type="button"
              onClick={() => decide(preferred.id, "later")}
              className="inline-flex h-12 items-center justify-center rounded-full border border-line px-4 font-medium"
            >
              Después
            </button>
          </div>
          <label className="mt-4 block text-sm text-mute">
            O di qué cambiar
            <textarea
              suppressHydrationWarning
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={3}
              className="mt-1 w-full resize-none rounded-2xl border border-line bg-paper-2 p-3 text-ink"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              decide(preferred.id, "back", note.trim() || "Devuelto sin nota.");
              setNote("");
            }}
            className="mt-3 inline-flex h-12 items-center justify-center rounded-full border border-line px-4 font-medium"
          >
            Devuélvelo
          </button>
          {open.length > 1 ? (
            <div className="mt-4 flex gap-2 overflow-x-auto">
              {open.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => useDesk.getState().setFocusReview(item.id)}
                  className={`h-12 shrink-0 rounded-full px-3 text-sm ${item.id === preferred.id ? "bg-ink text-paper" : "bg-paper-2"}`}
                >
                  {leadOf(item.room).name}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
