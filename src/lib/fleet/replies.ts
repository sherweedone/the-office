import { create } from "zustand";
import { previewPathPrefix } from "@/lib/preview-path-prefix";
import type { RoomId } from "@/lib/fleet/model";

export type HqReply = {
  id: string;
  agentId: string;
  agentName: string;
  room: RoomId;
  message: string;
  at: string;
  read: boolean;
};

export type SentMessage = {
  id: string;
  agentId: string;
  room: RoomId;
  targetType: "hq" | "department" | "agent";
  targetName: string;
  message: string;
  at: string;
};

type ReplyStore = {
  replies: HqReply[];
  sent: SentMessage[];
  unreadByAgent: Record<string, number>;
  totalUnread: number;
  pulse: number;
  pulseAgents: string[];
  primed: boolean;
  knownIds: string[];
};

export const useReplies = create<ReplyStore>(() => ({
  replies: [],
  sent: [],
  unreadByAgent: {},
  totalUnread: 0,
  pulse: 0,
  pulseAgents: [],
  primed: false,
  knownIds: [],
}));

function replyUrl(): string {
  const prefix = typeof window === "undefined" ? "" : previewPathPrefix(window.location.hostname, window.location.pathname) ?? "";
  return `${prefix}/api/hq-reply`;
}

function chime() {
  try {
    const AudioCtx = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const tones = [
      { freq: 659.25, at: 0 },
      { freq: 880, at: 0.12 },
    ];
    for (const tone of tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = tone.freq;
      gain.gain.setValueAtTime(0.0001, now + tone.at);
      gain.gain.exponentialRampToValueAtTime(0.045, now + tone.at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + tone.at + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + tone.at);
      osc.stop(now + tone.at + 0.32);
    }
    window.setTimeout(() => void ctx.close().catch(() => undefined), 700);
  } catch {
    /* autoplay restrictions: stay silent */
  }
}

function applyState(data: {
  replies?: HqReply[];
  sent?: SentMessage[];
  unreadByAgent?: Record<string, number>;
  totalUnread?: number;
}) {
  const replies = Array.isArray(data.replies) ? data.replies : [];
  const prev = useReplies.getState();
  const unreadIds = replies.filter((reply) => !reply.read).map((reply) => reply.id);
  const fresh = prev.primed ? unreadIds.filter((id) => !prev.knownIds.includes(id)) : [];
  const pulseAgents = fresh
    .map((id) => replies.find((reply) => reply.id === id)?.agentId)
    .filter((id): id is string => Boolean(id));
  useReplies.setState({
    replies,
    sent: Array.isArray(data.sent) ? data.sent : prev.sent,
    unreadByAgent: data.unreadByAgent ?? {},
    totalUnread: data.totalUnread ?? 0,
    primed: true,
    knownIds: Array.from(new Set([...prev.knownIds, ...replies.map((reply) => reply.id)])),
    pulse: fresh.length ? prev.pulse + 1 : prev.pulse,
    pulseAgents: fresh.length ? Array.from(new Set(pulseAgents)) : prev.pulseAgents,
  });
  if (fresh.length) chime();
}

export async function refreshReplies() {
  try {
    const res = await fetch(replyUrl());
    const data = (await res.json()) as {
      replies?: HqReply[];
      sent?: SentMessage[];
      unreadByAgent?: Record<string, number>;
      totalUnread?: number;
    };
    applyState(data);
  } catch {
    /* keep last known inbox */
  }
}

export async function markAgentRead(agentId?: string) {
  try {
    const res = await fetch(replyUrl(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "markRead", agentId }),
    });
    const data = (await res.json()) as {
      replies?: HqReply[];
      sent?: SentMessage[];
      unreadByAgent?: Record<string, number>;
      totalUnread?: number;
    };
    applyState(data);
  } catch {
    /* ignore */
  }
}

export async function markRoomRead(room: RoomId, agentIds: string[]) {
  for (const id of agentIds) {
    if ((useReplies.getState().unreadByAgent[id] ?? 0) > 0) await markAgentRead(id);
  }
  void room;
}

export function startReplyPolling() {
  void refreshReplies();
  const timer = window.setInterval(() => void refreshReplies(), 4000);
  const onRefresh = () => void refreshReplies();
  window.addEventListener("office-replies-refresh", onRefresh);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("office-replies-refresh", onRefresh);
  };
}

export function requestReplyRefresh() {
  window.dispatchEvent(new Event("office-replies-refresh"));
}
