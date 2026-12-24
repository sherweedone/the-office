import { useMemo } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  CAMPAIGNS,
  campaignById,
  verdictKey,
  type Campaign,
  type Draft,
  type Review,
  type RoomId,
  type Verdict,
} from "@/lib/fleet/model";
import { resetStudioCamera } from "@/lib/fleet/zoom";

export type ViewId = "mission" | "rooms" | "results" | "approve" | "brief";

type Override = Draft & { source: "grok" | "local" };

export type HqOrder = {
  id: number;
  room: RoomId;
  line: string;
  agentId: string;
  targetType: "hq" | "department" | "agent";
};

type DeskState = {
  hydrated: boolean;
  campaignId: string;
  goals: Record<string, string>;
  view: ViewId;
  roomId: RoomId;
  selectedAgentId: string | null;
  closeOverlaysToken: number;
  running: boolean;
  pulse: RoomId | null;
  banner: string;
  focusReview: string | null;
  overrides: Record<string, Override>;
  verdicts: Record<string, Verdict>;
  notes: Record<string, string>;
  syncTasks: Record<string, string>;
  syncReviews: Review[];
  syncStamp: string;
  hqOrder: HqOrder | null;
  hqCompose: { token: number; type: "hq" | "department" | "agent"; id: string } | null;
  setHydrated: () => void;
  setView: (view: ViewId) => void;
  setRoom: (roomId: RoomId) => void;
  setSelectedAgent: (id: string | null) => void;
  goHome: () => void;
  setCampaign: (campaignId: string) => void;
  setGoal: (goal: string) => void;
  setPulse: (pulse: RoomId | null) => void;
  setRunning: (running: boolean) => void;
  setBanner: (banner: string) => void;
  setFocusReview: (id: string | null) => void;
  decide: (reviewId: string, verdict: Verdict, note?: string) => void;
  applyDraft: (draft: Draft, source: "grok" | "local") => void;
  setSync: (tasks: Record<string, string>, reviews: Review[], stamp: string) => void;
  setHqOrder: (order: HqOrder) => void;
  setHqCompose: (compose: { token: number; type: "hq" | "department" | "agent"; id: string }) => void;
};

export const useDesk = create<DeskState>()(
  persist(
    (set, get) => ({
      hydrated: false,
      campaignId: CAMPAIGNS[0].id,
      goals: {},
      view: "mission",
      roomId: "hq",
      selectedAgentId: null,
      closeOverlaysToken: 0,
      running: false,
      pulse: null,
      banner: "",
      focusReview: null,
      overrides: {},
      verdicts: {},
      notes: {},
      syncTasks: {},
      syncReviews: [],
      syncStamp: "",
      hqOrder: null,
      hqCompose: null,
      setHydrated: () => set({ hydrated: true }),
      setView: (view) => set({ view }),
      setRoom: (roomId) => set({ roomId, view: "rooms" }),
      setSelectedAgent: (selectedAgentId) => set({ selectedAgentId }),
      goHome: () => {
        set((state) => ({
          view: "mission",
          selectedAgentId: null,
          focusReview: null,
          closeOverlaysToken: state.closeOverlaysToken + 1,
        }));
        resetStudioCamera();
      },
      setCampaign: (campaignId) =>
        set({
          campaignId,
          roomId: "hq",
          focusReview: null,
          banner: "",
        }),
      setGoal: (goal) => {
        const { campaignId, goals } = get();
        set({ goals: { ...goals, [campaignId]: goal } });
      },
      setPulse: (pulse) => set({ pulse }),
      setRunning: (running) => set({ running, pulse: running ? get().pulse : null }),
      setBanner: (banner) => set({ banner }),
      setFocusReview: (focusReview) => set({ focusReview, view: "approve" }),
      decide: (reviewId, verdict, note) => {
        const { campaignId, verdicts, notes } = get();
        const key = verdictKey(campaignId, reviewId);
        set({
          verdicts: { ...verdicts, [key]: verdict },
          notes: note ? { ...notes, [key]: note } : notes,
        });
      },
      applyDraft: (draft, source) => {
        const { campaignId, overrides, verdicts, notes } = get();
        const prefix = `${campaignId}:`;
        const nextVerdicts: Record<string, Verdict> = {};
        const nextNotes: Record<string, string> = {};
        for (const [key, value] of Object.entries(verdicts)) {
          if (!key.startsWith(prefix)) nextVerdicts[key] = value;
        }
        for (const [key, value] of Object.entries(notes)) {
          if (!key.startsWith(prefix)) nextNotes[key] = value;
        }
        set({
          overrides: { ...overrides, [campaignId]: { ...draft, source } },
          verdicts: nextVerdicts,
          notes: nextNotes,
          running: false,
          pulse: null,
          focusReview: draft.reviews[0]?.id ?? null,
          banner:
            source === "grok"
              ? "Grok escribió el brief del equipo. Nada sale hasta tu aprobación."
              : "El equipo armó el brief en local. Nada sale hasta tu aprobación.",
        });
      },
      setSync: (syncTasks, syncReviews, syncStamp) => set({ syncTasks, syncReviews, syncStamp }),
      setHqOrder: (hqOrder) => set({ hqOrder }),
      setHqCompose: (hqCompose) => set({ hqCompose }),
    }),
    {
      name: "the-office-desk-v1",
      partialize: (state) => ({
        campaignId: state.campaignId,
        goals: state.goals,
        view: state.view,
        roomId: state.roomId,
        overrides: state.overrides,
        verdicts: state.verdicts,
        notes: state.notes,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated();
      },
    },
  ),
);

export function useCampaign(): Campaign {
  const campaignId = useDesk((state) => state.campaignId);
  const goal = useDesk((state) => state.goals[campaignId]);
  const override = useDesk((state) => state.overrides[campaignId]);
  const syncReviews = useDesk((state) => state.syncReviews);
  return useMemo(() => {
    const base = campaignById(campaignId);
    const nextGoal = goal ?? base.goal;
    const merged = override
      ? { ...base, ...override, id: base.id, client: base.client, menu: base.menu, goal: nextGoal }
      : { ...base, goal: nextGoal };
    const extra = syncReviews.filter((review) => !merged.reviews.some((item) => item.id === review.id));
    if (!extra.length) return merged;
    return { ...merged, reviews: [...merged.reviews, ...extra] };
  }, [campaignId, goal, override, syncReviews]);
}
