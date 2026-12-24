import type { ReactNode } from "react";
import { isClosed, leadOf, verdictKey } from "@/lib/fleet/model";
import { useCampaign, useDesk } from "@/lib/fleet/store";
import { Portrait } from "@/components/fleet/pebble";

export function Brief() {
  const campaign = useCampaign();
  const campaignId = useDesk((state) => state.campaignId);
  const verdicts = useDesk((state) => state.verdicts);
  const setRoom = useDesk((state) => state.setRoom);
  const setFocusReview = useDesk((state) => state.setFocusReview);

  const waiting = campaign.packs.filter((pack) => {
    if (!pack.needsYes) return false;
    const related = campaign.reviews.filter((item) => item.room === pack.room);
    if (related.length === 0) return true;
    return related.some((item) => !isClosed(verdicts[verdictKey(campaignId, item.id)]));
  });

  return (
    <section>
      <header className="mb-5 max-w-xl">
        <h2 className="font-display text-4xl text-paper">
          Una mesa, <span className="italic text-apricot">un brief</span>
        </h2>
        <p className="mt-1 text-fog">Promesa: {campaign.promise}</p>
      </header>
      <div className="grid gap-3 lg:grid-cols-3">
        <Column title="Hecho">
          {campaign.packs.map((pack) => (
            <button key={pack.room} type="button" onClick={() => setRoom(pack.room)} className="flex w-full gap-3 border-t border-line py-3 text-left">
              <Portrait room={pack.room} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
              <span>
                <span className="block font-medium">{leadOf(pack.room).name}</span>
                <span className="block text-sm text-mute">
                  {pack.count} piezas. La fuerte: {pack.strongest}
                </span>
              </span>
            </button>
          ))}
        </Column>
        <Column title="Espera tu sí">
          {waiting.length === 0 ? <p className="text-sm text-mute">No queda nada esperando.</p> : null}
          {waiting.map((pack) => {
            const review = campaign.reviews.find(
              (item) => item.room === pack.room && !isClosed(verdicts[verdictKey(campaignId, item.id)]),
            );
            return (
              <button
                key={pack.room}
                type="button"
                onClick={() => (review ? setFocusReview(review.id) : setRoom(pack.room))}
                className="flex w-full gap-3 border-t border-line py-3 text-left"
              >
                <Portrait room={pack.room} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
                <span>
                  <span className="block font-medium">{leadOf(pack.room).name}</span>
                  <span className="block text-sm text-mute">{pack.needsYes}</span>
                </span>
              </button>
            );
          })}
        </Column>
        <Column title="Lo que sigue">
          {campaign.days.map((day) => (
            <div key={day.label} className="flex gap-3 border-t border-line py-3">
              <Portrait room="hq" alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
              <span>
                <span className="block font-medium">{day.label}</span>
                <span className="block text-sm text-mute">{day.line}</span>
              </span>
            </div>
          ))}
        </Column>
      </div>
    </section>
  );
}

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-3xl bg-paper p-4 text-ink">
      <h3 className="font-display text-2xl">{title}</h3>
      <div className="mt-2">{children}</div>
    </section>
  );
}
