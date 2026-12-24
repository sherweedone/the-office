import { agentsIn, leadOf, roomMeta, ROOM_IDS, type RoomId } from "@/lib/fleet/model";
import { useCampaign, useDesk } from "@/lib/fleet/store";
import { Pebble, Portrait } from "@/components/fleet/pebble";
import { Studio } from "@/components/fleet/studio";

export function Rooms({ grokOn }: { grokOn: boolean }) {
  const campaign = useCampaign();
  const roomId = useDesk((state) => state.roomId);
  const setRoom = useDesk((state) => state.setRoom);
  const room = (ROOM_IDS as readonly string[]).includes(roomId) ? roomId : "hq";
  const meta = roomMeta(room as RoomId);
  const lead = leadOf(room as RoomId);
  const pack = campaign.packs.find((item) => item.room === room);
  const crew = agentsIn(room as RoomId).filter((agent) => !agent.lead);

  return (
    <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <div className="flex gap-2 overflow-x-auto lg:flex-col lg:overflow-visible">
        {ROOM_IDS.map((id) => {
          const item = roomMeta(id);
          const active = id === room;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setRoom(id)}
              className={`flex shrink-0 items-center gap-2 rounded-full px-2 py-1 text-left transition ${
                active ? "bg-apricot text-ink" : "bg-ink-2 text-paper hover:bg-ink-2/80"
              }`}
            >
              <Portrait room={id} alt="" className="h-10 w-10 rounded-full object-cover" />
              <span className="pr-2">
                <span className="block text-sm font-medium">{leadOf(id).name}</span>
                <span className={`block text-xs ${active ? "text-ink/80" : "text-fog"}`}>{item.dept}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-3 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <div className="studio-sky relative h-72 overflow-hidden rounded-3xl border border-line-dark lg:col-span-2 lg:h-80">
          <Studio onlyRoom={room as RoomId} lines={pack?.lines ?? {}} />
        </div>
        <article
          className="rounded-3xl p-4 text-ink"
          style={{ background: `color-mix(in srgb, var(--room-${room}) 22%, var(--color-paper))` }}
        >
          <Portrait room={room as RoomId} alt={lead.name} className="h-24 w-24 rounded-full object-cover" />
          <p className="mt-4 inline-flex rounded-full bg-ink px-2.5 py-1 text-xs text-paper">
            {grokOn ? "Agente Grok" : "Agente del estudio"}
          </p>
          <h2 className="mt-3 font-display text-4xl">{lead.name}</h2>
          <p className="text-sm text-mute">{meta.dept}</p>
          <ul className="mt-4 flex flex-col gap-2 text-sm">
            <li>La pieza fuerte: {pack?.strongest}</li>
            {pack?.needsYes ? <li>Hace falta un sí: {pack.needsYes}</li> : null}
            <li>{lead.note}</li>
          </ul>
        </article>
        <div className="grid content-start gap-3 sm:grid-cols-2">
          {crew.map((agent) => (
            <article key={agent.id} className="rounded-3xl bg-paper p-4 text-ink">
              <div className="flex items-center gap-3">
                <Pebble room={agent.room} className="h-11 w-11 shrink-0" />
                <div>
                  <h3 className="font-medium">{agent.role}</h3>
                  <p className="text-sm text-mute">
                    {agent.name} · {agent.note}
                  </p>
                </div>
              </div>
              <p className="mt-3 text-sm">{pack?.lines[agent.id] ?? agent.note}</p>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
