import { useState } from "react";
import { ROOM_IDS, agentsIn, isClosed, leadOf, roomMeta, verdictKey, type RoomId } from "@/lib/fleet/model";
import { tasksFor, useProjects } from "@/lib/fleet/projects";
import { useCampaign, useDesk } from "@/lib/fleet/store";
import { Portrait } from "@/components/fleet/pebble";

export function Brief() {
  const campaign = useCampaign();
  const campaignId = useDesk((state) => state.campaignId);
  const verdicts = useDesk((state) => state.verdicts);
  const setRoom = useDesk((state) => state.setRoom);
  const tasks = useProjects((state) => state.tasks);
  const [filter, setFilter] = useState<RoomId | "all">("all");
  const rooms = ROOM_IDS.filter((id) => filter === "all" || id === filter);

  return (
    <section>
      <header className="mb-5 max-w-2xl">
        <h2 className="font-display text-4xl text-paper">
          Brief <span className="italic text-apricot">por proyecto</span>
        </h2>
        <p className="mt-1 text-fog">Promesa: {campaign.promise}</p>
      </header>
      <div className="mb-4 flex gap-2 overflow-x-auto">
        <Pill label="Todos" active={filter === "all"} onClick={() => setFilter("all")} />
        {ROOM_IDS.map((id) => (
          <Pill key={id} label={roomMeta(id).dept} active={filter === id} onClick={() => setFilter(id)} />
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {rooms.map((id) => {
          const pack = campaign.packs.find((item) => item.room === id);
          const roomTasks = tasksFor(id, tasks);
          const running = roomTasks.filter((task) => task.status === "en-marcha");
          const done = roomTasks.filter((task) => task.status === "hecho");
          const pending = campaign.reviews.filter(
            (item) => item.room === id && !isClosed(verdicts[verdictKey(campaignId, item.id)]),
          );
          const next = pending[0]?.title || running[0]?.title || pack?.needsYes || "Sin siguiente paso pendiente.";
          const lead = leadOf(id);
          return (
            <button
              key={id}
              type="button"
              onClick={() => setRoom(id)}
              className="rounded-3xl bg-paper p-4 text-left text-ink"
            >
              <div className="flex items-center gap-3">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: roomMeta(id).color }} />
                <Portrait room={id} alt="" className="h-11 w-11 rounded-full object-cover" />
                <div>
                  <h3 className="font-display text-2xl leading-none">{roomMeta(id).dept}</h3>
                  <p className="mt-1 text-sm text-mute">
                    {lead.name} · {agentsIn(id).length} integrantes
                  </p>
                </div>
              </div>
              <dl className="mt-4 grid gap-2 text-sm">
                <div>
                  <dt className="text-xs font-medium text-mute">En marcha / Hecho</dt>
                  <dd>
                    {running.length} en marcha · {done.length} hecho
                    {running[0] ? ` · ${running[0].title}` : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-mute">Pendiente de aprobación</dt>
                  <dd>{pending.length ? `${pending.length} · ${pending[0].title}` : "Nada pendiente."}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-mute">Siguiente paso</dt>
                  <dd>{next}</dd>
                </div>
              </dl>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function Pill({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-10 shrink-0 rounded-full px-3 text-sm ${active ? "bg-apricot text-ink" : "bg-ink-2 text-paper"}`}
    >
      {label}
    </button>
  );
}
