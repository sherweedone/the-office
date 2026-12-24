import { agentsIn, leadOf, roomMeta, ROOM_IDS, type RoomId } from "@/lib/fleet/model";
import { useCampaign, useDesk } from "@/lib/fleet/store";
import { useReplies } from "@/lib/fleet/replies";
import { Pebble, Portrait } from "@/components/fleet/pebble";
import { Studio } from "@/components/fleet/studio";
import { ConversationBox } from "@/components/fleet/conversation";

export function Rooms({ grokOn }: { grokOn: boolean }) {
  const campaign = useCampaign();
  const roomId = useDesk((state) => state.roomId);
  const setRoom = useDesk((state) => state.setRoom);
  const unreadByAgent = useReplies((state) => state.unreadByAgent);
  const room = (ROOM_IDS as readonly string[]).includes(roomId) ? roomId : "hq";
  const meta = roomMeta(room as RoomId);
  const lead = leadOf(room as RoomId);
  const pack = campaign.packs.find((item) => item.room === room);
  const crew = agentsIn(room as RoomId).filter((agent) => !agent.lead);
  const leadUnread = unreadByAgent[lead.id] ?? 0;

  return (
    <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <div className="flex gap-2 overflow-x-auto lg:flex-col lg:overflow-visible">
        {ROOM_IDS.map((id) => {
          const item = roomMeta(id);
          const active = id === room;
          const unread = agentsIn(id).reduce((sum, agent) => sum + (unreadByAgent[agent.id] ?? 0), 0);
          return (
            <button
              key={id}
              type="button"
              onClick={() => setRoom(id)}
              className={`relative flex shrink-0 items-center gap-2 rounded-full px-2 py-1 text-left transition ${
                active ? "bg-apricot text-ink" : "bg-ink-2 text-paper hover:bg-ink-2/80"
              }`}
            >
              <Portrait room={id} alt="" className="h-10 w-10 rounded-full object-cover" />
              <span className="pr-2">
                <span className="block text-sm font-medium">{leadOf(id).name}</span>
                <span className={`block text-xs ${active ? "text-ink/80" : "text-fog"}`}>{item.dept}</span>
              </span>
              {unread > 0 ? (
                <span className="ml-auto mr-1 inline-flex h-5 min-w-5 items-center gap-1 rounded-full bg-apricot px-1.5 text-[11px] font-semibold text-ink">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink" />
                  {unread}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="grid gap-3 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <div className="studio-sky relative h-72 overflow-hidden rounded-3xl border border-line-dark lg:col-span-2 lg:h-80">
          <Studio onlyRoom={room as RoomId} lines={pack?.lines ?? {}} />
        </div>
        <article
          className="relative rounded-3xl p-4 text-ink"
          style={{ background: `color-mix(in srgb, var(--room-${room}) 22%, var(--color-paper))` }}
        >
          <Portrait room={room as RoomId} alt={lead.name} className="h-24 w-24 rounded-full object-cover" />
          {leadUnread > 0 ? (
            <span className="absolute top-4 right-4 inline-flex h-6 min-w-6 items-center gap-1 rounded-full bg-apricot px-2 text-xs font-semibold text-ink">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink" />
              {leadUnread}
            </span>
          ) : null}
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
        <ConversationBox room={room as RoomId} />
        <div className="grid content-start gap-3 sm:grid-cols-2 lg:col-span-2">
          {crew.map((agent) => {
            const unread = unreadByAgent[agent.id] ?? 0;
            return (
              <article key={agent.id} className="relative rounded-3xl bg-paper p-4 text-ink">
                {unread > 0 ? (
                  <span className="absolute top-3 right-3 inline-flex h-6 min-w-6 items-center gap-1 rounded-full bg-apricot px-2 text-xs font-semibold text-ink">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink" />
                    {unread}
                  </span>
                ) : null}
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
            );
          })}
        </div>
      </div>
    </div>
  );
}
