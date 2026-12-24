import { useState } from "react";
import { ROOM_IDS, leadOf, roomMeta, verdictKey, type RoomId } from "@/lib/fleet/model";
import { useCampaign, useDesk } from "@/lib/fleet/store";
import { Portrait } from "@/components/fleet/pebble";

export function Results() {
  const campaign = useCampaign();
  const campaignId = useDesk((state) => state.campaignId);
  const verdicts = useDesk((state) => state.verdicts);
  const notes = useDesk((state) => state.notes);
  const [room, setRoom] = useState<RoomId | "all">("all");

  const approved = campaign.reviews.filter((item) => verdicts[verdictKey(campaignId, item.id)] === "yes");
  const returned = campaign.reviews.filter((item) => verdicts[verdictKey(campaignId, item.id)] === "back");
  const packs = campaign.packs.filter((pack) => room === "all" || pack.room === room);

  return (
    <section>
      <header className="mb-4">
        <h2 className="font-display text-4xl text-paper">Hechos</h2>
        <p className="text-fog">Lo que cada sala ya puede mostrar, y lo que marcaste con un sí.</p>
      </header>
      <div className="mb-4 flex gap-2 overflow-x-auto">
        <Filter label="Todas" active={room === "all"} onClick={() => setRoom("all")} />
        {ROOM_IDS.map((id) => (
          <Filter key={id} label={roomMeta(id).dept} active={room === id} onClick={() => setRoom(id)} />
        ))}
      </div>
      {approved.length > 0 ? (
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {approved
            .filter((item) => room === "all" || item.room === room)
            .map((item) => (
              <article key={item.id} className="overflow-hidden rounded-3xl bg-paper text-ink">
                {item.image ? <img src={item.image} alt="" className="aspect-square w-full object-cover" /> : null}
                <div className="p-4">
                  <p className="text-xs font-medium text-moss">Con tu sí</p>
                  <h3 className="font-display text-2xl">{item.title}</h3>
                  <p className="text-sm text-mute">{item.body}</p>
                </div>
              </article>
            ))}
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {packs.map((pack) => (
          <article key={pack.room} className="flex gap-3 rounded-3xl bg-paper p-4 text-ink">
            <Portrait room={pack.room} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" />
            <div>
              <h3 className="font-medium">
                {leadOf(pack.room).name} · {roomMeta(pack.room).dept}
              </h3>
              <p className="text-sm text-mute">
                {pack.count} piezas. {pack.strongest}
              </p>
            </div>
          </article>
        ))}
      </div>
      {returned.length > 0 ? (
        <div className="mt-4 rounded-3xl bg-paper p-4 text-ink">
          <h3 className="font-display text-2xl">Devuelto</h3>
          <ul className="mt-2">
            {returned
              .filter((item) => room === "all" || item.room === room)
              .map((item) => (
                <li key={item.id} className="border-t border-line py-3 text-sm">
                  <p className="font-medium">
                    {item.agentName}: {item.title}
                  </p>
                  <p className="text-mute">{notes[verdictKey(campaignId, item.id)]}</p>
                </li>
              ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function Filter({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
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
