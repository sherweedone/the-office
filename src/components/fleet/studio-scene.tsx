import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { Mic, Send, Volume2, X } from "lucide-react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { AGENTS, ROOMS, roomMeta, type Agent, type RoomId } from "@/lib/fleet/model";
import { bindStudioReset, bindStudioZoom } from "@/lib/fleet/zoom";
import type { StudioProps } from "@/components/fleet/studio";
import { markAgentRead, refreshReplies, requestReplyRefresh, useReplies } from "@/lib/fleet/replies";
import { previewPathPrefix } from "@/lib/preview-path-prefix";
import { useDesk } from "@/lib/fleet/store";
import type { HqOrder } from "@/lib/fleet/store";

const ROOM_HEX: Record<RoomId, string> = Object.fromEntries(
  ROOMS.map((r) => [r.id, r.color]),
) as Record<RoomId, string>;

const STATIONS: Record<RoomId, { x: number; z: number; fx: number; fz: number }> = {
  hq: { x: -6.4, z: -3.55, fx: 0, fz: 1 },
  growth: { x: -2.15, z: -3.55, fx: 0, fz: 1 },
  product: { x: 2.15, z: -3.55, fx: 0, fz: 1 },
  design: { x: 6.4, z: -3.55, fx: 0, fz: 1 },
  content: { x: -6.4, z: 2.45, fx: 0, fz: 1 },
  sales: { x: -2.15, z: 2.45, fx: 0, fz: 1 },
  ops: { x: 2.15, z: 2.45, fx: 0, fz: 1 },
  research: { x: 6.4, z: 2.45, fx: 0, fz: 1 },
};

const STEEL = "#1b1f27";
const OAK_TRIM = "#b58652";
const WALL_WARM = "#ece6dc";
const PAPER = "#fffaf3";
const INK_HEX = "#141820";

const GEO = {
  body: new THREE.SphereGeometry(0.32, 28, 22),
  belly: new THREE.SphereGeometry(0.185, 20, 14),
  eye: new THREE.CapsuleGeometry(0.046, 0.066, 6, 10),
  shine: new THREE.SphereGeometry(0.017, 10, 10),
  blush: new THREE.SphereGeometry(0.042, 10, 10),
  limb: new THREE.CapsuleGeometry(0.058, 0.15, 6, 10),
  smile: new THREE.TorusGeometry(0.046, 0.01, 6, 14, Math.PI),
  mouth: new THREE.SphereGeometry(0.025, 10, 10),
  shadow: new THREE.CircleGeometry(0.32, 24),
  beret: new THREE.SphereGeometry(0.135, 16, 12),
  brim: new THREE.TorusGeometry(0.125, 0.022, 8, 16),
  glass: new THREE.TorusGeometry(0.052, 0.0085, 6, 16),
  pin: new THREE.SphereGeometry(0.048, 12, 10),
  ring: new THREE.TorusGeometry(0.36, 0.018, 8, 28),
};

const INK = new THREE.MeshStandardMaterial({ color: INK_HEX, roughness: 0.35, metalness: 0.08 });
const WHITE = new THREE.MeshBasicMaterial({ color: PAPER });
const BLUSH = new THREE.MeshBasicMaterial({ color: "#e8899a", transparent: true, opacity: 0.42 });
const SHADOW = new THREE.MeshBasicMaterial({ color: "#12100d", transparent: true, opacity: 0.24 });
const SELECT_RING = new THREE.MeshBasicMaterial({ color: "#e36a2f", transparent: true, opacity: 0.9 });

const materials = new Map<string, THREE.MeshStandardMaterial>();

function mat(color: string, roughness = 0.46, metalness = 0.05) {
  const key = `${color}:${roughness}:${metalness}`;
  let material = materials.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    materials.set(key, material);
  }
  return material;
}

function hash(value: string) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mix(hex: string, toward: number, amount: number) {
  const n = Number.parseInt(hex.slice(1), 16);
  const ch = (bit: number) => {
    const channel = (n >> bit) & 255;
    return Math.max(0, Math.min(255, Math.round(channel + (toward - channel) * amount)));
  };
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}

function vary(hex: string, seed: number) {
  const shift = (seed % 19) - 9;
  const n = Number.parseInt(hex.slice(1), 16);
  const ch = (bit: number, delta: number) => Math.max(0, Math.min(255, ((n >> bit) & 255) + delta));
  return `#${((ch(16, shift) << 16) | (ch(8, Math.round(shift * 0.5)) << 8) | ch(0, -Math.round(shift * 0.4)))
    .toString(16)
    .padStart(6, "0")}`;
}

type Rig = {
  root: THREE.Group;
  body: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
};

type SimAgent = {
  id: string;
  name: string;
  room: RoomId;
  lead: boolean;
  note: string;
  color: string;
  belly: string;
  limb: string;
  scale: number;
  accessory: number;
  mouth: number;
  x: number;
  z: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  homeYaw: number;
  phase: number;
  moving: boolean;
  say: string;
  action: string;
  hopUntil: number;
  rig?: Rig;
};

type Handoff = {
  from: string;
  to: string;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  phase: "walk" | "ask" | "pass" | "back";
  t: number;
  ask: string;
  give: string;
  color: string;
};

function unit(x: number, z: number) {
  const length = Math.hypot(x, z) || 1;
  return { x: x / length, z: z / length };
}

/**
 * Clean personal space around each architectural desk (gap >= 0.96 so figures never clip).
 */
function homeSlot(agent: Agent, index: number, count: number) {
  const station = STATIONS[agent.room];
  const forward = unit(station.fx, station.fz);
  const side = { x: -forward.z, z: forward.x };
  const slot = index - (count - 1) / 2;
  const gap = count >= 4 ? 0.88 : 0.98;
  const x = station.x + forward.x * 1.12 + side.x * slot * gap;
  const z = station.z + forward.z * 1.18 + side.z * slot * gap;
  return { x, z, yaw: Math.atan2(-forward.x, -forward.z) };
}

function makeSim(onlyRoom?: RoomId): SimAgent[] {
  const source = onlyRoom ? AGENTS.filter((agent) => agent.room === onlyRoom) : AGENTS;
  const grouped = new Map<RoomId, Agent[]>();
  for (const agent of source) {
    const crew = grouped.get(agent.room) ?? [];
    crew.push(agent);
    grouped.set(agent.room, crew);
  }
  const list: SimAgent[] = [];
  for (const crew of grouped.values()) {
    crew.forEach((agent, index) => {
      const home = homeSlot(agent, index, crew.length);
      const seed = hash(agent.id);
      const color = vary(ROOM_HEX[agent.room], seed);
      list.push({
        id: agent.id,
        name: agent.name,
        room: agent.room,
        lead: Boolean(agent.lead),
        note: agent.note,
        color,
        belly: mix(color, 255, 0.3),
        limb: mix(color, 0, 0.2),
        scale: (agent.lead ? 1.1 : 0.98) * (0.97 + (seed % 7) / 90),
        accessory: agent.lead ? 0 : seed % 5,
        mouth: seed % 3,
        x: home.x,
        z: home.z,
        yaw: home.yaw,
        homeX: home.x,
        homeZ: home.z,
        homeYaw: home.yaw,
        phase: (seed % 100) / 17,
        moving: false,
        say: "",
        action: `${agent.name} está en su mesa.`,
        hopUntil: 0,
      });
    });
  }
  return list;
}

function turnToward(agent: SimAgent, tx: number, tz: number, dt: number) {
  const yaw = Math.atan2(tx - agent.x, tz - agent.z);
  let delta = yaw - agent.yaw;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  const max = dt * 4.4;
  agent.yaw += Math.abs(delta) < max ? delta : Math.sign(delta) * max;
}

function faceYaw(agent: SimAgent, yaw: number, dt: number) {
  let delta = yaw - agent.yaw;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  const max = dt * 4.4;
  agent.yaw += Math.abs(delta) < max ? delta : Math.sign(delta) * max;
}

function walkTo(agent: SimAgent, tx: number, tz: number, dt: number) {
  const dx = tx - agent.x;
  const dz = tz - agent.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05) {
    agent.x = tx;
    agent.z = tz;
    agent.moving = false;
    return true;
  }
  const step = Math.min(dist, 1.15 * dt);
  agent.x += (dx / dist) * step;
  agent.z += (dz / dist) * step;
  turnToward(agent, tx, tz, dt);
  agent.moving = true;
  return false;
}

function script(from: SimAgent) {
  const piece = roomMeta(from.room).dept;
  return {
    ask: `¿Me recibes esta entrega de ${piece}?`,
    give: `Va la carpeta lista. La dejo contigo.`,
  };
}

/**
 * Generous conversational distance (1.56 units between centers) so agents never overlap when meeting.
 */
function meetSpots(from: SimAgent, to: SimAgent) {
  if (from.room === to.room) {
    const midX = (from.homeX + to.homeX) / 2;
    const midZ = Math.max(from.homeZ, to.homeZ) + 0.55;
    const dx = to.homeX - from.homeX;
    const dz = to.homeZ - from.homeZ;
    const len = Math.hypot(dx, dz) || 1;
    const ux = len > 0.05 ? dx / len : 1;
    const uz = len > 0.05 ? dz / len : 0;
    const gap = 0.78;
    return {
      ax: midX - ux * gap,
      az: midZ - uz * gap,
      bx: midX + ux * gap,
      bz: midZ + uz * gap,
    };
  }
  return { ax: -0.78, az: -0.45, bx: 0.78, bz: -0.45 };
}

function settle(agent: SimAgent, dt: number) {
  const arrived = walkTo(agent, agent.homeX, agent.homeZ, dt);
  agent.say = "";
  if (arrived) {
    faceYaw(agent, agent.homeYaw, dt);
    agent.moving = false;
    agent.action = `${agent.name} está en su mesa.`;
  } else {
    agent.action = `${agent.name} vuelve a su mesa.`;
  }
}

/**
 * Gentle minimum-separation pass so no two agents ever stack or clip into one another.
 */
function separateAgents(list: SimAgent[], dt: number) {
  const minDist = 0.92;
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.0001 && d < minDist) {
        const push = Math.min((minDist - d) * 0.5, dt * 1.4);
        const nx = dx / d;
        const nz = dz / d;
        a.x -= nx * push;
        a.z -= nz * push;
        b.x += nx * push;
        b.z += nz * push;
      }
    }
  }
}

function officeTick(
  list: SimAgent[],
  dt: number,
  live: boolean,
  pulse: RoomId | null,
  busy: Set<string>,
  handoff: { current: Handoff | null },
  clock: { wait: number; n: number; orderId: number; soloUntil: number; soloLine: string; soloId: string; soloRoom: RoomId | "" },
  order: HqOrder | null,
) {
  if (order && order.id !== clock.orderId) {
    clock.orderId = order.id;
    const hqLead = list.find((agent) => agent.room === "hq" && agent.lead) ?? list[0];
    const target =
      order.targetType === "agent"
        ? list.find((agent) => agent.id === order.agentId)
        : list.find((agent) => agent.room === order.room && agent.lead) ?? list.find((agent) => agent.room === order.room);

    if (target && hqLead && target.id !== hqLead.id) {
      const spots = meetSpots(hqLead, target);
      const short = order.line.length > 68 ? `${order.line.slice(0, 65).trim()}…` : order.line;
      handoff.current = {
        from: hqLead.id,
        to: target.id,
        ...spots,
        phase: "walk",
        t: 0,
        ask: `Nueva orden: ${short}`,
        give:
          order.targetType === "department"
            ? `Recibido para ${roomMeta(target.room).dept}.`
            : `Recibido, me pongo con ello.`,
        color: ROOM_HEX[target.room],
      };
      clock.soloUntil = 0;
    } else if (hqLead) {
      clock.soloUntil = 4.2;
      clock.soloLine = order.line.length > 72 ? `${order.line.slice(0, 69).trim()}…` : order.line;
      clock.soloId = hqLead.id;
      clock.soloRoom = order.targetType === "department" ? order.room : "";
    }
  }

  const active = live || busy.size > 0;
  if (!handoff.current && active && list.length >= 2) {
    clock.wait -= dt;
    if (clock.wait <= 0) {
      const busyList = list.filter((agent) => busy.has(agent.id));
      const pool = busyList.length ? busyList : pulse ? list.filter((agent) => agent.room === pulse) : list;
      const from = pool[clock.n % pool.length] ?? list[0];
      const peers = list.filter((agent) => agent.id !== from.id);
      const to = peers[(clock.n * 3 + 1) % peers.length];
      clock.n += 1;
      clock.wait = 1.6;
      if (from && to) {
        const spots = meetSpots(from, to);
        const lines = script(from);
        handoff.current = {
          from: from.id,
          to: to.id,
          ...spots,
          phase: "walk",
          t: 0,
          ask: lines.ask,
          give: lines.give,
          color: ROOM_HEX[from.room],
        };
      }
    }
  }

  const cur = handoff.current;
  if (cur) {
    const a = list.find((agent) => agent.id === cur.from);
    const b = list.find((agent) => agent.id === cur.to);
    if (!a || !b) {
      handoff.current = null;
    } else {
      for (const agent of list) {
        if (agent.id !== a.id && agent.id !== b.id) settle(agent, dt);
      }
      if (cur.phase === "walk") {
        const aDone = walkTo(a, cur.ax, cur.az, dt);
        const bDone = walkTo(b, cur.bx, cur.bz, dt);
        a.say = "";
        b.say = "";
        a.action = `${a.name} va a coordinar con ${b.name}.`;
        b.action = `${b.name} sale al encuentro de ${a.name}.`;
        if (aDone && bDone) {
          cur.phase = "ask";
          cur.t = 0;
        }
      } else if (cur.phase === "ask") {
        cur.t += dt;
        a.moving = false;
        b.moving = false;
        turnToward(a, b.x, b.z, dt);
        turnToward(b, a.x, a.z, dt);
        a.say = cur.ask;
        b.say = `Te escucho, ${a.name}.`;
        a.action = `${a.name} conversa con ${b.name}.`;
        b.action = `${b.name} atiende a ${a.name}.`;
        if (cur.t >= 2.2) {
          cur.phase = "pass";
          cur.t = 0;
        }
      } else if (cur.phase === "pass") {
        cur.t += dt;
        a.moving = false;
        b.moving = false;
        turnToward(a, b.x, b.z, dt);
        turnToward(b, a.x, a.z, dt);
        a.say = cur.give;
        b.say = "Recibido. Lo llevo a mi mesa.";
        a.action = `${a.name} entrega carpeta a ${b.name}.`;
        b.action = `${b.name} recibe carpeta de ${a.name}.`;
        if (cur.t >= 2.0) {
          cur.phase = "back";
          cur.t = 0;
        }
      } else {
        a.say = "";
        b.say = "";
        const aBack = walkTo(a, a.homeX, a.homeZ, dt);
        const bBack = walkTo(b, b.homeX, b.homeZ, dt);
        if (aBack) faceYaw(a, a.homeYaw, dt);
        if (bBack) faceYaw(b, b.homeYaw, dt);
        a.action = aBack ? `${a.name} está en su mesa.` : `${a.name} vuelve a su mesa.`;
        b.action = bBack ? `${b.name} está en su mesa.` : `${b.name} vuelve a su mesa.`;
        if (aBack && bBack) handoff.current = null;
      }
    }
  } else {
    for (const agent of list) settle(agent, dt);
  }

  if (clock.soloUntil > 0) {
    clock.soloUntil = Math.max(0, clock.soloUntil - dt);
    if (clock.soloRoom) {
      for (const agent of list) {
        if (agent.room !== clock.soloRoom) continue;
        agent.say = agent.lead ? `Orden recibida: ${clock.soloLine}` : "En marcha.";
        agent.action = `${agent.name} trabaja en la orden de Dirección.`;
      }
    } else {
      const target = list.find((agent) => agent.id === clock.soloId);
      if (target) {
        target.say = `Orden recibida: ${clock.soloLine}`;
        target.action = `${target.name} coordina la nueva instrucción.`;
      }
    }
  }

  separateAgents(list, dt);
}

function animateRigs(list: SimAgent[], dt: number) {
  for (const agent of list) {
    const rig = agent.rig;
    if (!rig) continue;
    agent.phase += dt * (agent.moving ? 7.2 : 1.5);
    const swing = agent.moving ? Math.sin(agent.phase) * 0.52 : 0;
    const bob = agent.moving ? Math.abs(Math.sin(agent.phase)) * 0.055 : Math.sin(agent.phase) * 0.012;
    const hopLeft = Math.max(0, agent.hopUntil - performance.now());
    const hop = hopLeft > 0 ? Math.sin((1 - hopLeft / 700) * Math.PI) * 0.16 : 0;
    const nod = hopLeft > 0 ? Math.sin((1 - hopLeft / 700) * Math.PI * 2) * 0.12 : 0;
    rig.root.position.set(agent.x, hop, agent.z);
    rig.root.rotation.y = agent.yaw;
    rig.body.rotation.x = nod;
    rig.body.position.y = 0.44 + bob;
    rig.body.scale.set(
      1 - bob * 0.16,
      1 + bob * 0.24,
      1 - bob * 0.16,
    );
    rig.leftLeg.rotation.x = swing;
    rig.rightLeg.rotation.x = -swing;
    rig.leftArm.rotation.x = -swing * 0.65;
    rig.rightArm.rotation.x = swing * 0.65;
  }
}

/**
 * Collectible designer-vinyl figure (smooth satin PBR, grounded shadow, subtle selection ring).
 */
function Creature({
  agent,
  selected,
  onSelect,
}: {
  agent: SimAgent;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const leftLeg = useRef<THREE.Mesh>(null);
  const rightLeg = useRef<THREE.Mesh>(null);
  const leftArm = useRef<THREE.Mesh>(null);
  const rightArm = useRef<THREE.Mesh>(null);

  useEffect(() => {
    if (!root.current || !body.current || !leftLeg.current || !rightLeg.current || !leftArm.current || !rightArm.current) {
      return;
    }
    agent.rig = {
      root: root.current,
      body: body.current,
      leftLeg: leftLeg.current,
      rightLeg: rightLeg.current,
      leftArm: leftArm.current,
      rightArm: rightArm.current,
    };
    return () => {
      agent.rig = undefined;
    };
  }, [agent]);

  const bodyMat = useMemo(() => mat(agent.color, 0.38, 0.08), [agent.color]);
  const bellyMat = useMemo(() => mat(agent.belly, 0.45, 0.05), [agent.belly]);
  const limbMat = useMemo(() => mat(agent.limb, 0.42, 0.06), [agent.limb]);

  return (
    <group
      ref={root}
      position={[agent.homeX, 0, agent.homeZ]}
      rotation={[0, agent.homeYaw, 0]}
      scale={agent.scale}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(agent.id);
      }}
      onPointerOver={(event) => {
        event.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "default";
      }}
    >
      <mesh geometry={GEO.shadow} material={SHADOW} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]} />
      {selected ? (
        <mesh geometry={GEO.ring} material={SELECT_RING} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} />
      ) : null}
      <group ref={body} position={[0, 0.44, 0]}>
        <mesh geometry={GEO.body} material={bodyMat} castShadow receiveShadow />
        <mesh geometry={GEO.belly} material={bellyMat} position={[0, -0.055, 0.175]} scale={[1.05, 0.9, 0.56]} />
        <mesh geometry={GEO.eye} material={INK} position={[-0.095, 0.055, 0.275]} />
        <mesh geometry={GEO.eye} material={INK} position={[0.095, 0.055, 0.275]} />
        <mesh geometry={GEO.shine} material={WHITE} position={[-0.08, 0.08, 0.32]} />
        <mesh geometry={GEO.shine} material={WHITE} position={[0.11, 0.08, 0.32]} />
        <mesh geometry={GEO.blush} material={BLUSH} position={[-0.175, -0.01, 0.24]} scale={[1.2, 0.65, 0.3]} />
        <mesh geometry={GEO.blush} material={BLUSH} position={[0.175, -0.01, 0.24]} scale={[1.2, 0.65, 0.3]} />
        {agent.mouth === 0 ? (
          <mesh geometry={GEO.smile} material={INK} position={[0, -0.045, 0.295]} rotation={[0, 0, Math.PI]} />
        ) : (
          <mesh geometry={GEO.mouth} material={INK} position={[0, -0.055, 0.298]} scale={[1.1, 0.72, 0.5]} />
        )}
        <mesh ref={leftArm} geometry={GEO.limb} material={limbMat} position={[-0.31, -0.05, 0]} rotation={[0, 0, 0.36]} castShadow />
        <mesh ref={rightArm} geometry={GEO.limb} material={limbMat} position={[0.31, -0.05, 0]} rotation={[0, 0, -0.36]} castShadow />
        {agent.lead ? (
          <group position={[0, 0.31, 0]}>
            <mesh geometry={GEO.beret} material={mat(STEEL, 0.35, 0.25)} scale={[1.18, 0.42, 1.18]} castShadow />
            <mesh geometry={GEO.brim} material={mat("#d6a554", 0.32, 0.42)} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.035, 0]} />
          </group>
        ) : agent.accessory === 1 ? (
          <group position={[0, 0.055, 0.295]}>
            <mesh geometry={GEO.glass} material={mat(STEEL, 0.3, 0.5)} position={[-0.095, 0, 0]} />
            <mesh geometry={GEO.glass} material={mat(STEEL, 0.3, 0.5)} position={[0.095, 0, 0]} />
          </group>
        ) : agent.accessory === 2 ? (
          <mesh geometry={GEO.pin} material={mat("#e6b65c", 0.3, 0.35)} position={[0.16, 0.24, 0.09]} />
        ) : null}
      </group>
      <mesh ref={leftLeg} geometry={GEO.limb} material={limbMat} position={[-0.11, 0.14, 0]} castShadow />
      <mesh ref={rightLeg} geometry={GEO.limb} material={limbMat} position={[0.11, 0.14, 0]} castShadow />
    </group>
  );
}

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Procedural Swiss/Scandinavian architectural textures (zero external asset fetches, silky 60fps).
 */
function useStudioTextures() {
  return useMemo(() => {
    // 1. Warm matte Scandinavian oak plank floor
    const floor = canvasTexture(512, 512, (ctx) => {
      ctx.fillStyle = "#d9cab5";
      ctx.fillRect(0, 0, 512, 512);
      const planks = 8;
      const h = 512 / planks;
      for (let i = 0; i < planks; i++) {
        const y = i * h;
        const shade = (i % 3) * 5 - 5;
        ctx.fillStyle = `rgb(${216 + shade}, ${198 + shade}, ${174 + shade})`;
        ctx.fillRect(0, y + 1, 512, h - 2);
        // Subtle wood grain
        ctx.strokeStyle = "rgba(130, 98, 66, 0.08)";
        ctx.lineWidth = 1;
        for (let g = 0; g < 6; g++) {
          ctx.beginPath();
          const gy = y + 8 + g * ((h - 14) / 6);
          ctx.moveTo(0, gy);
          ctx.bezierCurveTo(170, gy + (g % 2 ? 2 : -2), 340, gy - (g % 2 ? 2 : -2), 512, gy);
          ctx.stroke();
        }
        // Plank joint
        const joint = ((i * 193) % 400) + 56;
        ctx.fillStyle = "rgba(92, 68, 46, 0.16)";
        ctx.fillRect(0, y, 512, 1.5);
        ctx.fillRect(joint, y, 1.5, h);
      }
    });
    floor.wrapS = THREE.RepeatWrapping;
    floor.wrapT = THREE.RepeatWrapping;
    floor.repeat.set(7, 5);

    // 2. Warm oak desktop grain
    const oak = canvasTexture(256, 256, (ctx) => {
      ctx.fillStyle = "#c89b66";
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 42; i++) {
        ctx.fillStyle = i % 2 === 0 ? "rgba(128, 86, 46, 0.09)" : "rgba(255, 240, 215, 0.07)";
        ctx.fillRect(0, i * 6, 256, 3);
      }
    });

    // 3. Sleek dark editorial UI monitor screen
    const screen = canvasTexture(256, 160, (ctx) => {
      ctx.fillStyle = "#12161e";
      ctx.fillRect(0, 0, 256, 160);
      ctx.fillStyle = "#1d2431";
      ctx.fillRect(10, 10, 62, 140);
      ctx.fillRect(82, 10, 164, 42);
      ctx.fillStyle = "#252e3e";
      ctx.fillRect(82, 62, 78, 88);
      ctx.fillRect(168, 62, 78, 88);
      ctx.fillStyle = "#e36a2f";
      ctx.fillRect(20, 22, 34, 6);
      ctx.fillRect(94, 24, 58, 7);
      ctx.fillStyle = "#6e88a8";
      ctx.fillRect(20, 38, 40, 4);
      ctx.fillRect(20, 50, 30, 4);
      ctx.fillRect(94, 38, 96, 4);
      ctx.fillStyle = "#3c9a78";
      ctx.fillRect(94, 126, 48, 8);
    });

    // 4. Architectural daylight window sky glow
    const windowSky = canvasTexture(256, 256, (ctx) => {
      const grad = ctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, "#cfe1f2");
      grad.addColorStop(0.55, "#eef3f7");
      grad.addColorStop(1, "#f7e6cf");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
    });

    // 5. Swiss / Bauhaus framed editorial art print
    const swissArt = canvasTexture(256, 320, (ctx) => {
      ctx.fillStyle = "#f4efe6";
      ctx.fillRect(0, 0, 256, 320);
      ctx.fillStyle = "#141820";
      ctx.fillRect(28, 36, 92, 92);
      ctx.fillStyle = "#e36a2f";
      ctx.beginPath();
      ctx.arc(168, 128, 54, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1f6b56";
      ctx.fillRect(28, 168, 200, 22);
      ctx.fillStyle = "#141820";
      ctx.fillRect(28, 212, 126, 8);
      ctx.fillRect(28, 232, 84, 6);
      ctx.fillRect(28, 250, 148, 6);
    });

    return { floor, oak, screen, windowSky, swissArt };
  }, []);
}

function StudioChair({ position, rotationY = 0 }: { position: [number, number, number]; rotationY?: number }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Base star + stem */}
      <mesh position={[0, 0.05, 0]} material={mat(STEEL, 0.35, 0.6)}>
        <cylinderGeometry args={[0.2, 0.22, 0.03, 12]} />
      </mesh>
      <mesh position={[0, 0.22, 0]} material={mat(STEEL, 0.35, 0.6)}>
        <cylinderGeometry args={[0.028, 0.028, 0.34, 8]} />
      </mesh>
      {/* Seat cushion */}
      <mesh position={[0, 0.39, 0]} material={mat("#2a303b", 0.78, 0.04)} castShadow receiveShadow>
        <boxGeometry args={[0.42, 0.06, 0.4]} />
      </mesh>
      {/* Ergonomic backrest */}
      <mesh position={[0, 0.64, 0.17]} material={mat("#2a303b", 0.75, 0.04)} castShadow>
        <boxGeometry args={[0.38, 0.42, 0.055]} />
      </mesh>
    </group>
  );
}

/**
 * Architectural modern oak + matte-black steel desk with monitors, desk lamp, chairs, zone rug, and minimalist dark glassmorphic plaque.
 */
function ArchitecturalDesk({
  room,
  oak,
  screen,
  active,
  onAsk,
  onWrite,
}: {
  room: RoomId;
  oak: THREE.CanvasTexture;
  screen: THREE.CanvasTexture;
  active: boolean;
  onAsk?: (room: RoomId) => void;
  onWrite?: (room: RoomId) => void;
}) {
  const station = STATIONS[room];
  const color = ROOM_HEX[room];
  const meta = roomMeta(room);
  const rugColor = useMemo(() => mix(color, 232, 0.78), [color]);
  const chairCount = Math.min(3, AGENTS.filter((a) => a.room === room).length);

  return (
    <group position={[station.x, 0, station.z]}>
      {/* Clean woven zone rug */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0.55]} receiveShadow>
        <planeGeometry args={[3.55, 2.85]} />
        <meshStandardMaterial color={rugColor} roughness={0.94} metalness={0} />
      </mesh>
      {/* Subtle colored accent edge on rug */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, -0.85]}>
        <planeGeometry args={[3.55, 0.05]} />
        <meshStandardMaterial color={color} roughness={0.65} />
      </mesh>

      {/* Warm oak architectural tabletop */}
      <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.95, 0.065, 1.05]} />
        <meshStandardMaterial map={oak} roughness={0.56} metalness={0.02} />
      </mesh>

      {/* Matte-black slim steel legs */}
      {(
        [
          [-1.36, -0.44],
          [1.36, -0.44],
          [-1.36, 0.44],
          [1.36, 0.44],
        ] as [number, number][]
      ).map(([lx, lz], i) => (
        <mesh key={i} position={[lx, 0.36, lz]} material={mat(STEEL, 0.32, 0.65)} castShadow>
          <boxGeometry args={[0.045, 0.72, 0.045]} />
        </mesh>
      ))}
      {/* Under-desk steel crossbar */}
      <mesh position={[0, 0.58, -0.42]} material={mat(STEEL, 0.35, 0.6)}>
        <boxGeometry args={[2.72, 0.04, 0.04]} />
      </mesh>

      {/* Dual slim matte-black studio monitors */}
      {[-0.68, 0.52].map((mx, i) => (
        <group key={i} position={[mx, 0.77, -0.18]}>
          <mesh position={[0, 0.015, 0]} material={mat(STEEL, 0.3, 0.6)}>
            <boxGeometry args={[0.24, 0.018, 0.16]} />
          </mesh>
          <mesh position={[0, 0.14, -0.02]} material={mat(STEEL, 0.3, 0.6)}>
            <boxGeometry args={[0.036, 0.25, 0.03]} />
          </mesh>
          <mesh position={[0, 0.27, 0]} material={mat(STEEL, 0.28, 0.55)} castShadow>
            <boxGeometry args={[0.66, 0.4, 0.026]} />
          </mesh>
          <mesh position={[0, 0.27, 0.015]}>
            <planeGeometry args={[0.61, 0.35]} />
            <meshStandardMaterial map={screen} emissive="#2a3548" emissiveIntensity={0.45} roughness={0.22} />
          </mesh>
        </group>
      ))}

      {/* Architectural desk lamp (warm accent glow) */}
      <group position={[1.18, 0.77, -0.22]}>
        <mesh position={[0, 0.015, 0]} material={mat(STEEL, 0.3, 0.65)}>
          <cylinderGeometry args={[0.09, 0.1, 0.025, 16]} />
        </mesh>
        <mesh position={[0, 0.2, 0]} material={mat(STEEL, 0.3, 0.65)}>
          <cylinderGeometry args={[0.014, 0.014, 0.38, 8]} />
        </mesh>
        <mesh position={[-0.08, 0.37, 0.05]} rotation={[0.25, 0, 0.4]} material={mat(STEEL, 0.3, 0.65)} castShadow>
          <coneGeometry args={[0.1, 0.14, 16]} />
        </mesh>
        <mesh position={[-0.08, 0.33, 0.06]}>
          <sphereGeometry args={[0.038, 12, 10]} />
          <meshStandardMaterial color="#ffe4b5" emissive="#ffb964" emissiveIntensity={1.6} />
        </mesh>
      </group>

      {/* Notebook + coffee ceramic cup prop */}
      <mesh position={[-1.12, 0.78, 0.18]} rotation={[0, 0.14, 0]} material={mat(color, 0.6, 0.04)} castShadow>
        <boxGeometry args={[0.26, 0.02, 0.34]} />
      </mesh>
      <mesh position={[-0.84, 0.82, 0.24]} material={mat("#f4efe6", 0.35, 0.05)} castShadow>
        <cylinderGeometry args={[0.042, 0.038, 0.09, 14]} />
      </mesh>

      {/* Ergonomic studio chairs aligned behind desk */}
      {Array.from({ length: chairCount }).map((_, i) => {
        const slot = i - (chairCount - 1) / 2;
        return <StudioChair key={i} position={[slot * 0.96, 0, 1.48]} />;
      })}

      {/* Minimalist dark glassmorphic architectural table plaque (strictly zIndexRange [5, 0]) */}
      <Html position={[0, 1.42, -0.35]} center distanceFactor={11} zIndexRange={[5, 0]}>
        <div
          className="flex items-center gap-1.5"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => onAsk?.(room)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-[#141820]/82 px-2.5 py-1 text-[10px] font-medium tracking-wider text-[#f6f1e8] uppercase shadow-md backdrop-blur-md transition hover:border-white/30 hover:bg-[#141820]"
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
            <span>{meta.dept}</span>
          </button>
          {active && onWrite ? (
            <button
              type="button"
              onClick={() => onWrite(room)}
              className="whitespace-nowrap rounded-full bg-apricot px-2.5 py-1 text-[10px] font-semibold tracking-wide text-ink uppercase shadow-md transition hover:brightness-105"
            >
              Escribir
            </button>
          ) : null}
        </div>
      </Html>
    </group>
  );
}

/**
 * Lush layered indoor plant in a matte ceramic architectural planter.
 */
function StudioPlant({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.24, 0]} material={mat("#e6dfd4", 0.72, 0.02)} castShadow receiveShadow>
        <cylinderGeometry args={[0.24, 0.19, 0.48, 20]} />
      </mesh>
      <mesh position={[0, 0.46, 0]} material={mat("#3e2e20", 0.95, 0)}>
        <cylinderGeometry args={[0.21, 0.21, 0.04, 16]} />
      </mesh>
      <mesh position={[0, 0.78, 0]} material={mat("#2d5a43", 0.62, 0.02)} castShadow>
        <dodecahedronGeometry args={[0.32, 1]} />
      </mesh>
      <mesh position={[0.2, 0.66, 0.12]} material={mat("#3a7254", 0.62, 0.02)} castShadow>
        <dodecahedronGeometry args={[0.22, 1]} />
      </mesh>
      <mesh position={[-0.18, 0.92, -0.1]} material={mat("#254d38", 0.62, 0.02)} castShadow>
        <dodecahedronGeometry args={[0.23, 1]} />
      </mesh>
    </group>
  );
}

/**
 * Sleek partial frosted-glass & matte-black-steel architectural divider between department zones.
 */
function GlassDivider({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Matte-black frame */}
      <mesh position={[0, 0.04, 0]} material={mat(STEEL, 0.35, 0.6)}>
        <boxGeometry args={[0.045, 0.08, 2.3]} />
      </mesh>
      <mesh position={[0, 1.48, 0]} material={mat(STEEL, 0.35, 0.6)}>
        <boxGeometry args={[0.045, 0.045, 2.3]} />
      </mesh>
      <mesh position={[0, 0.76, -1.13]} material={mat(STEEL, 0.35, 0.6)}>
        <boxGeometry args={[0.045, 1.48, 0.045]} />
      </mesh>
      <mesh position={[0, 0.76, 1.13]} material={mat(STEEL, 0.35, 0.6)}>
        <boxGeometry args={[0.045, 1.48, 0.045]} />
      </mesh>
      {/* Frosted glass pane */}
      <mesh position={[0, 0.76, 0]}>
        <boxGeometry args={[0.016, 1.38, 2.22]} />
        <meshPhysicalMaterial
          color="#e8f1f8"
          transparent
          opacity={0.22}
          roughness={0.18}
          metalness={0.05}
        />
      </mesh>
    </group>
  );
}

/**
 * Overhead matte-black architectural linear pendant light fixture.
 */
function StudioPendant({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[-1.1, 0.75, 0]} material={mat(STEEL, 0.4, 0.6)}>
        <cylinderGeometry args={[0.008, 0.008, 1.5, 6]} />
      </mesh>
      <mesh position={[1.1, 0.75, 0]} material={mat(STEEL, 0.4, 0.6)}>
        <cylinderGeometry args={[0.008, 0.008, 1.5, 6]} />
      </mesh>
      <mesh position={[0, 0, 0]} material={mat(STEEL, 0.35, 0.65)}>
        <boxGeometry args={[2.6, 0.06, 0.08]} />
      </mesh>
      <mesh position={[0, -0.035, 0]}>
        <boxGeometry args={[2.52, 0.016, 0.055]} />
        <meshStandardMaterial color="#fff3dc" emissive="#ffd9a0" emissiveIntensity={1.5} />
      </mesh>
    </group>
  );
}

function RoomPulse({ room }: { room: RoomId }) {
  const station = STATIONS[room];
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[station.x, 0.015, station.z + 0.55]}>
      <ringGeometry args={[1.65, 1.82, 42]} />
      <meshBasicMaterial color={ROOM_HEX[room]} transparent opacity={0.48} />
    </mesh>
  );
}

function Architecture({
  onlyRoom,
  pulse,
  activeRoom,
  onAskRoom,
  onWriteRoom,
}: {
  onlyRoom?: RoomId;
  pulse?: RoomId | null;
  activeRoom: RoomId | null;
  onAskRoom?: (room: RoomId) => void;
  onWriteRoom?: (room: RoomId) => void;
}) {
  const { floor, oak, screen, windowSky, swissArt } = useStudioTextures();
  const visibleRooms = onlyRoom ? [onlyRoom] : (Object.keys(STATIONS) as RoomId[]);

  return (
    <group>
      {/* Architectural oak plank floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -0.3]} receiveShadow>
        <planeGeometry args={[24, 15]} />
        <meshStandardMaterial map={floor} roughness={0.76} metalness={0.02} />
      </mesh>

      {/* Back architectural wall */}
      <mesh position={[0, 2.8, -6.5]} receiveShadow>
        <boxGeometry args={[24, 5.6, 0.25]} />
        <meshStandardMaterial color={WALL_WARM} roughness={0.9} />
      </mesh>
      {/* Left architectural wall */}
      <mesh position={[-11.8, 2.8, -0.3]} receiveShadow>
        <boxGeometry args={[0.25, 5.6, 15]} />
        <meshStandardMaterial color="#e4ddd2" roughness={0.9} />
      </mesh>

      {/* Matte charcoal baseboards */}
      <mesh position={[0, 0.09, -6.36]} material={mat(STEEL, 0.55, 0.1)}>
        <boxGeometry args={[23.6, 0.18, 0.04]} />
      </mesh>
      <mesh position={[-11.66, 0.09, -0.3]} material={mat(STEEL, 0.55, 0.1)}>
        <boxGeometry args={[0.04, 0.18, 14.8]} />
      </mesh>

      {/* Vertical warm oak acoustic wood slats on back feature wall */}
      {Array.from({ length: 24 }).map((_, i) => (
        <mesh key={i} position={[-3.45 + i * 0.3, 2.5, -6.34]} material={mat(OAK_TRIM, 0.62, 0.02)} castShadow>
          <boxGeometry args={[0.11, 4.7, 0.06]} />
        </mesh>
      ))}

      {/* Large matte-black framed architectural windows with soft daylight glow */}
      {[-7.6, 7.6].map((wx, idx) => (
        <group key={idx} position={[wx, 2.75, -6.35]}>
          <mesh>
            <planeGeometry args={[5.2, 3.3]} />
            <meshStandardMaterial map={windowSky} emissive="#dce9f5" emissiveIntensity={0.62} roughness={0.15} />
          </mesh>
          {/* Outer black steel window frame + mullions */}
          <mesh position={[0, 1.67, 0.03]} material={mat(STEEL, 0.35, 0.6)}>
            <boxGeometry args={[5.32, 0.08, 0.07]} />
          </mesh>
          <mesh position={[0, -1.67, 0.03]} material={mat(STEEL, 0.35, 0.6)}>
            <boxGeometry args={[5.32, 0.08, 0.07]} />
          </mesh>
          {[-2.62, -0.88, 0.88, 2.62].map((mx, j) => (
            <mesh key={j} position={[mx, 0, 0.03]} material={mat(STEEL, 0.35, 0.6)}>
              <boxGeometry args={[0.07, 3.4, 0.07]} />
            </mesh>
          ))}
          <mesh position={[0, 0.25, 0.03]} material={mat(STEEL, 0.35, 0.6)}>
            <boxGeometry args={[5.24, 0.055, 0.06]} />
          </mesh>
        </group>
      ))}

      {/* Framed Swiss editorial art prints on left wall */}
      {[-2.8, 0.8].map((az, idx) => (
        <group key={idx} position={[-11.64, 2.35, az]} rotation={[0, Math.PI / 2, 0]}>
          <mesh material={mat(STEEL, 0.35, 0.5)} castShadow>
            <boxGeometry args={[1.18, 1.48, 0.04]} />
          </mesh>
          <mesh position={[0, 0, 0.024]}>
            <planeGeometry args={[1.06, 1.36]} />
            <meshStandardMaterial map={swissArt} roughness={0.65} />
          </mesh>
        </group>
      ))}

      {/* Partial frosted-glass zone dividers between columns */}
      {!onlyRoom ? (
        <>
          <GlassDivider position={[-4.28, 0, -3.2]} />
          <GlassDivider position={[0, 0, -3.2]} />
          <GlassDivider position={[4.28, 0, -3.2]} />
          <GlassDivider position={[-4.28, 0, 2.7]} />
          <GlassDivider position={[0, 0, 2.7]} />
          <GlassDivider position={[4.28, 0, 2.7]} />
        </>
      ) : null}

      {/* Suspended architectural linear pendant lights */}
      {!onlyRoom ? (
        <>
          <StudioPendant position={[-4.2, 3.7, -3.55]} />
          <StudioPendant position={[4.2, 3.7, -3.55]} />
          <StudioPendant position={[-4.2, 3.7, 2.45]} />
          <StudioPendant position={[4.2, 3.7, 2.45]} />
        </>
      ) : null}

      {/* Indoor architectural plants */}
      <StudioPlant position={[-10.4, 0, -5.2]} scale={1.15} />
      <StudioPlant position={[10.4, 0, -5.2]} scale={1.15} />
      <StudioPlant position={[-10.4, 0, 4.4]} scale={0.95} />
      <StudioPlant position={[10.4, 0, 4.4]} scale={0.95} />

      {/* Department desks */}
      {visibleRooms.map((room) => (
        <ArchitecturalDesk
          key={room}
          room={room}
          oak={oak}
          screen={screen}
          active={activeRoom === room}
          onAsk={onAskRoom}
          onWrite={onWriteRoom}
        />
      ))}
      {pulse ? <RoomPulse room={pulse} /> : null}
    </group>
  );
}

/**
 * Fixed architectural camera rig:
 * - ZERO auto-orbit / drift
 * - ZERO zoom or jump on agent click (selection never moves the camera)
 * - Moves ONLY on explicit user drag, wheel/pinch zoom, +/- buttons, room switch, or Home reset
 */
function CameraRig({ onlyRoom }: { onlyRoom?: RoomId }) {
  const { camera, gl } = useThree();
  const defaultYaw = 0.08;
  const defaultPitch = onlyRoom ? 0.36 : 0.44;
  const defaultDist = onlyRoom ? 5.6 : 12.2;
  const defaultLook = onlyRoom
    ? new THREE.Vector3(STATIONS[onlyRoom].x, 0.72, STATIONS[onlyRoom].z + 0.35)
    : new THREE.Vector3(0, 0.65, -0.35);

  const yaw = useRef(defaultYaw);
  const yawTarget = useRef(defaultYaw);
  const pitch = useRef(defaultPitch);
  const pitchTarget = useRef(defaultPitch);
  const dist = useRef(defaultDist);
  const distNow = useRef(defaultDist);
  const look = useRef(defaultLook.clone());
  const lookTarget = useRef(defaultLook.clone());
  const dragging = useRef(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef(0);

  const setDist = (next: number) => {
    dist.current = Math.min(20, Math.max(3.2, next));
  };

  const resetToDefault = () => {
    yawTarget.current = 0.08;
    pitchTarget.current = onlyRoom ? 0.36 : 0.44;
    dist.current = onlyRoom ? 5.6 : 12.2;
    if (onlyRoom) {
      lookTarget.current.set(STATIONS[onlyRoom].x, 0.72, STATIONS[onlyRoom].z + 0.35);
    } else {
      lookTarget.current.set(0, 0.65, -0.35);
    }
  };

  // Re-frame ONLY when switching between full office and single-room view
  useEffect(() => {
    resetToDefault();
  }, [onlyRoom]);

  useEffect(() => {
    const el = gl.domElement;
    let lastX = 0;
    let lastY = 0;

    const span = () => {
      const pts = [...pointers.current.values()];
      if (pts.length < 2) return 0;
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    };

    const down = (event: PointerEvent) => {
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.current.size >= 2) {
        dragging.current = false;
        pinch.current = span();
        return;
      }
      if (event.button !== 0) return;
      dragging.current = true;
      lastX = event.clientX;
      lastY = event.clientY;
    };

    const up = (event: PointerEvent) => {
      pointers.current.delete(event.pointerId);
      pinch.current = 0;
      dragging.current = pointers.current.size === 1;
      const left = pointers.current.values().next().value;
      if (left) {
        lastX = left.x;
        lastY = left.y;
      }
    };

    const move = (event: PointerEvent) => {
      if (!pointers.current.has(event.pointerId) && !dragging.current) return;
      if (pointers.current.has(event.pointerId)) {
        pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      }
      if (pointers.current.size >= 2) {
        const next = span();
        if (pinch.current > 0 && next > 0) setDist(dist.current * (pinch.current / next));
        pinch.current = next;
        return;
      }
      if (!dragging.current) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      if (Math.abs(dx) + Math.abs(dy) < 1.5) return;
      yawTarget.current -= dx * 0.0052;
      pitchTarget.current = Math.min(1.05, Math.max(0.18, pitchTarget.current + dy * 0.0036));
    };

    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const unitScale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 480 : 1;
      setDist(dist.current + event.deltaY * unitScale * 0.012);
    };

    el.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointermove", move);
    el.addEventListener("wheel", wheel, { passive: false });

    bindStudioZoom((dir) => {
      if (dir === 0) resetToDefault();
      else setDist(dist.current + dir * 1.4);
    });
    bindStudioReset(() => resetToDefault());

    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointermove", move);
      el.removeEventListener("wheel", wheel);
      bindStudioZoom(null);
      bindStudioReset(null);
    };
  }, [gl, onlyRoom]);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    const ease = 1 - Math.exp(-dt * 9);
    yaw.current += (yawTarget.current - yaw.current) * ease;
    pitch.current += (pitchTarget.current - pitch.current) * ease;
    distNow.current += (dist.current - distNow.current) * ease;
    look.current.lerp(lookTarget.current, ease);

    const cp = Math.cos(pitch.current);
    camera.position.set(
      look.current.x + Math.sin(yaw.current) * distNow.current * cp,
      look.current.y + Math.sin(pitch.current) * distNow.current,
      look.current.z + Math.cos(yaw.current) * distNow.current * cp,
    );
    camera.lookAt(look.current);
  });

  return null;
}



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

function speakReply(text: string) {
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

function stopSceneGesture(event: { stopPropagation: () => void }) {
  event.stopPropagation();
}

function InlineAgentChat({
  agentsRef,
  agentId,
  onClose,
}: {
  agentsRef: MutableRefObject<SimAgent[]>;
  agentId: string;
  onClose: () => void;
}) {
  const anchor = useRef<THREE.Group | null>(null);
  const agent = AGENTS.find((item) => item.id === agentId);
  const replies = useReplies((state) => state.replies);
  const sent = useReplies((state) => state.sent);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState("");
  const recRef = useRef<SpeechRec | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useFrame(() => {
    const sim = agentsRef.current.find((item) => item.id === agentId);
    if (sim) anchor.current?.position.set(sim.x, 1.86 * sim.scale, sim.z);
  });

  const thread = useMemo(() => {
    if (!agent) return [];
    const outgoing = sent
      .filter((item) => item.agentId === agent.id && item.targetType === "agent")
      .map((item) => ({ id: item.id, kind: "sent" as const, name: "Tú", text: item.message, at: item.at }));
    const incoming = replies
      .filter((item) => item.agentId === agent.id)
      .map((item) => ({ id: item.id, kind: "reply" as const, name: item.agentName, text: item.message, at: item.at }));
    return [...outgoing, ...incoming].sort((a, b) => a.at.localeCompare(b.at));
  }, [sent, replies, agent]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [thread.length, agentId]);

  useEffect(() => {
    setDraft("");
    setNotice("");
  }, [agentId]);

  async function send() {
    if (!agent) return;
    const text = draft.trim();
    if (!text || busy) return;
    setBusy(true);
    setNotice("");
    try {
      const prefix = previewPathPrefix(window.location.hostname, window.location.pathname) ?? "";
      const res = await fetch(`${prefix}/api/message-hq`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          targetType: "agent",
          targetId: agent.id,
          room: agent.room,
          message: text,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; agentId?: string };
      if (!res.ok || !data.ok) {
        setNotice(data.error || "No se pudo enviar.");
        return;
      }
      setDraft("");
      useDesk.getState().setHqOrder({
        id: Date.now(),
        room: agent.room,
        line: text,
        agentId: data.agentId || agent.id,
        targetType: "agent",
      });
      requestReplyRefresh();
      await refreshReplies();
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

  if (!agent) return null;

  return (
    <group ref={anchor}>
      <Html center distanceFactor={9.2} zIndexRange={[30, 10]} style={{ pointerEvents: "none" }}>
        <div
          className="w-72 rounded-2xl border border-white/15 bg-[#141820]/94 text-left text-[#f6f1e8] shadow-2xl backdrop-blur-md sm:w-80"
          style={{ pointerEvents: "auto" }}
          onPointerDown={stopSceneGesture}
          onClick={stopSceneGesture}
          onWheel={stopSceneGesture}
        >
          <header className="flex items-start justify-between gap-2 border-b border-white/10 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-apricot">{agent.name}</p>
              <p className="truncate text-[11px] text-[#f6f1e8]/65">{agent.role}</p>
            </div>
            <button
              type="button"
              aria-label="Cerrar chat"
              onClick={(event) => {
                event.stopPropagation();
                onClose();
              }}
              className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/10 text-[#f6f1e8] hover:bg-white/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </header>
          <div
            className="flex max-h-44 flex-col gap-1.5 overflow-y-auto px-3 py-2"
            onWheel={stopSceneGesture}
            onPointerDown={stopSceneGesture}
          >
            {thread.length === 0 ? (
              <p className="py-3 text-center text-[11px] text-[#f6f1e8]/55">Todavía no hay mensajes con {agent.name}.</p>
            ) : null}
            {thread.map((item) => (
              <article
                key={item.id}
                className={`max-w-[90%] rounded-2xl px-2.5 py-1.5 text-xs leading-snug ${
                  item.kind === "sent" ? "ml-auto bg-apricot text-[#141820]" : "mr-auto border border-white/10 bg-black/25 text-[#f6f1e8]"
                }`}
              >
                <p className={`text-[10px] ${item.kind === "sent" ? "text-[#141820]/70" : "text-apricot"}`}>
                  {item.kind === "sent" ? "Tú" : item.name}
                </p>
                <p className="mt-0.5">{item.text}</p>
                {item.kind === "reply" ? (
                  <button
                    type="button"
                    aria-label="Escuchar respuesta"
                    onClick={(event) => {
                      event.stopPropagation();
                      speakReply(`${item.name}. ${item.text}`);
                    }}
                    className="mt-1 inline-flex h-6 items-center gap-1 rounded-full bg-white/10 px-2 text-[10px]"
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
            className="flex items-center gap-1.5 border-t border-white/10 p-2"
            onSubmit={(event) => {
              event.preventDefault();
              event.stopPropagation();
              void send();
            }}
          >
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === "Enter") {
                  event.preventDefault();
                  void send();
                }
              }}
              onPointerDown={stopSceneGesture}
              placeholder={`Escribe a ${agent.name}…`}
              className="h-9 min-w-0 flex-1 rounded-full border border-white/10 bg-black/30 px-3 text-xs text-[#f6f1e8] outline-none placeholder:text-[#f6f1e8]/40"
            />
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                toggleMic();
              }}
              aria-label={listening ? "Detener dictado" : "Dictar por voz"}
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${
                listening ? "animate-pulse bg-apricot text-[#141820]" : "bg-white/10 text-[#f6f1e8]"
              }`}
            >
              <Mic className="h-3.5 w-3.5" />
            </button>
            <button
              type="submit"
              disabled={busy || !draft.trim()}
              aria-label="Enviar"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-apricot text-[#141820] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
          {notice ? <p className="px-3 pb-2 text-[11px] text-apricot">{notice}</p> : null}
        </div>
      </Html>
    </group>
  );
}

function ReplyBubbles({
  agentsRef,
  unreadByAgent,
  onReplyOpen,
  hiddenAgentId,
}: {
  agentsRef: MutableRefObject<SimAgent[]>;
  unreadByAgent: Record<string, number>;
  onReplyOpen?: (agentId: string) => void;
  hiddenAgentId?: string | null;
}) {
  const replies = useReplies((state) => state.replies);
  const [cards, setCards] = useState<{ id: string; name: string; text: string; unread: number }[]>([]);
  const anchors = useRef<Record<string, THREE.Group | null>>({});
  const timer = useRef(0);

  useFrame((_, raw) => {
    timer.current += raw;
    const list = agentsRef.current;
    for (const agent of list) {
      anchors.current[agent.id]?.position.set(agent.x, 1.72 * agent.scale, agent.z);
    }
    if (timer.current < 0.2) return;
    timer.current = 0;
    const next: { id: string; name: string; text: string; unread: number }[] = [];
    for (const agent of list) {
      const unread = unreadByAgent[agent.id] ?? 0;
      if (unread <= 0) continue;
      const latest = [...replies].reverse().find((reply) => reply.agentId === agent.id && !reply.read);
      if (!latest) continue;
      next.push({ id: agent.id, name: agent.name, text: latest.message, unread });
    }
    setCards((prev) => {
      if (prev.length === next.length && prev.every((item, i) => item.id === next[i].id && item.text === next[i].text && item.unread === next[i].unread)) {
        return prev;
      }
      return next;
    });
  });

  return (
    <>
      {agentsRef.current.map((agent) => (
        <group
          key={agent.id}
          ref={(node) => {
            anchors.current[agent.id] = node;
          }}
        >
          {agent.id !== hiddenAgentId && cards.find((card) => card.id === agent.id) ? (
            <Html center distanceFactor={9.2} zIndexRange={[10, 0]} style={{ pointerEvents: "none" }}>
              <button
                type="button"
                className="relative w-48 rounded-2xl border border-white/15 bg-[#141820]/92 px-3 py-2.5 text-left text-[#f6f1e8] shadow-xl backdrop-blur-md"
                style={{ pointerEvents: "auto" }}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  onReplyOpen?.(agent.id);
                }}
              >
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-apricot" />
                  <span className="text-[11px] font-semibold text-apricot">{agent.name}</span>
                </span>
                <span className="mt-1 line-clamp-3 block text-xs leading-snug text-[#f6f1e8]/90">
                  {cards.find((card) => card.id === agent.id)?.text}
                </span>
                <span className="absolute left-1/2 top-full h-0 w-0 -translate-x-1/2 border-x-[7px] border-t-[8px] border-x-transparent border-t-[#141820]/92" />
              </button>
            </Html>
          ) : null}
        </group>
      ))}
    </>
  );
}

function Speech({
  agentsRef,
  selectedId,
  onOpenRoom,
  onWrite,
  onOpenChat,
  hiddenAgentId,
}: {
  agentsRef: MutableRefObject<SimAgent[]>;
  selectedId: string | null;
  onOpenRoom?: (room: RoomId) => void;
  onWrite?: (target: { type: "agent" | "department"; id: string }) => void;
  onOpenChat?: (agentId: string) => void;
  hiddenAgentId?: string | null;
}) {
  const [cards, setCards] = useState<{ id: string; name: string; room: RoomId; text: string }[]>([]);
  const anchors = useRef<(THREE.Group | null)[]>([null, null]);
  const timer = useRef(0);

  useFrame((_, raw) => {
    timer.current += raw;
    const list = agentsRef.current;
    const talking = list.filter((agent) => agent.say);
    const selected = selectedId ? list.find((agent) => agent.id === selectedId) : undefined;
    const shown = (talking.length ? talking : selected ? [selected] : []).slice(0, 2);
    shown.forEach((agent, index) => {
      anchors.current[index]?.position.set(agent.x, 1.38 * agent.scale, agent.z);
    });
    if (timer.current < 0.2) return;
    timer.current = 0;
    const next = shown.map((agent) => ({
      id: agent.id,
      name: agent.name,
      room: agent.room,
      text: agent.say || agent.action,
    }));
    setCards((prev) => {
      if (prev.length === next.length && prev.every((item, i) => item.id === next[i].id && item.text === next[i].text)) {
        return prev;
      }
      return next;
    });
  });

  return (
    <>
      {[0, 1].map((index) => (
        <group
          key={index}
          ref={(node) => {
            anchors.current[index] = node;
          }}
        >
          {cards[index] && cards[index].id !== hiddenAgentId ? (
            <Html center distanceFactor={9.5} zIndexRange={[10, 0]} style={{ pointerEvents: "none" }}>
              <div
                className="w-48 rounded-2xl border border-white/15 bg-[#141820]/90 p-3 text-left text-[#f6f1e8] shadow-xl backdrop-blur-md"
                style={{ pointerEvents: "auto" }}
                onPointerDown={(event) => event.stopPropagation()}
              >
                <p className="text-[11px] font-semibold text-apricot">{cards[index].name}</p>
                <p className="mt-1 text-xs leading-snug text-[#f6f1e8]/90">{cards[index].text}</p>
                {onWrite && cards[index].id === selectedId ? (
                  <button
                    type="button"
                    className="mt-2.5 h-8 rounded-full bg-apricot px-3 text-xs font-medium text-ink transition hover:brightness-105"
                    onClick={(event) => {
                      event.stopPropagation();
                      if (onOpenChat) onOpenChat(cards[index].id);
                      else onWrite?.({ type: "agent", id: cards[index].id });
                    }}
                  >
                    Escribirle
                  </button>
                ) : onOpenRoom && cards[index].id === selectedId ? (
                  <button
                    type="button"
                    className="mt-2.5 h-8 rounded-full bg-apricot px-3 text-xs font-medium text-ink transition hover:brightness-105"
                    onClick={() => onOpenRoom(cards[index].room)}
                  >
                    Ver sala
                  </button>
                ) : null}
              </div>
            </Html>
          ) : null}
        </group>
      ))}
    </>
  );
}

function Folder({
  agentsRef,
  handoff,
}: {
  agentsRef: MutableRefObject<SimAgent[]>;
  handoff: MutableRefObject<Handoff | null>;
}) {
  const ref = useRef<THREE.Group>(null);
  const coverRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(() => {
    const node = ref.current;
    const cur = handoff.current;
    if (!node || !cur) {
      if (node) node.visible = false;
      return;
    }
    const list = agentsRef.current;
    const a = list.find((agent) => agent.id === cur.from);
    const b = list.find((agent) => agent.id === cur.to);
    if (!a || !b) {
      node.visible = false;
      return;
    }
    node.visible = true;
    if (coverRef.current) coverRef.current.color.set(cur.color);
    if (cur.phase === "walk" || cur.phase === "ask") {
      node.position.set(a.x + Math.sin(a.yaw) * 0.34, 0.54, a.z + Math.cos(a.yaw) * 0.34);
      node.rotation.set(0.18, a.yaw, 0);
    } else if (cur.phase === "pass") {
      const p = Math.min(1, cur.t / 1.35);
      const lift = Math.sin(p * Math.PI) * 0.24;
      node.position.set(a.x + (b.x - a.x) * p, 0.58 + lift, a.z + (b.z - a.z) * p);
      node.rotation.set(0.1, Math.atan2(b.x - a.x, b.z - a.z), 0);
    } else {
      node.position.set(b.x + Math.sin(b.yaw) * 0.34, 0.54, b.z + Math.cos(b.yaw) * 0.34);
      node.rotation.set(0.18, b.yaw, 0);
    }
  });

  return (
    <group ref={ref} visible={false}>
      <mesh castShadow>
        <boxGeometry args={[0.24, 0.036, 0.18]} />
        <meshStandardMaterial ref={coverRef} color="#e36a2f" roughness={0.48} />
      </mesh>
      <mesh position={[0, 0.022, 0]}>
        <boxGeometry args={[0.2, 0.012, 0.14]} />
        <meshStandardMaterial color={PAPER} roughness={0.8} />
      </mesh>
    </group>
  );
}

function World({
  running,
  pulse,
  lines,
  onlyRoom,
  selectedId,
  onSelect,
  onActivity,
  onOpenRoom,
  busyIds,
  order,
  onWrite,
  replyPulse = 0,
  replyAgents = [],
  unreadByAgent = {},
  onReplyOpen,
}: {
  running: boolean;
  pulse?: RoomId | null;
  lines?: Record<string, string>;
  onlyRoom?: RoomId;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onActivity?: (items: { id: string; action: string }[]) => void;
  onOpenRoom?: (room: RoomId) => void;
  busyIds: string[];
  order: HqOrder | null;
  onWrite?: (target: { type: "agent" | "department"; id: string }) => void;
  replyPulse?: number;
  replyAgents?: string[];
  unreadByAgent?: Record<string, number>;
  onReplyOpen?: (agentId: string) => void;
}) {
  const agents = useMemo(() => makeSim(onlyRoom), [onlyRoom]);
  const agentsRef = useRef<SimAgent[]>(agents);
  const handoff = useRef<Handoff | null>(null);
  const clock = useRef({
    wait: 0.4,
    n: 0,
    orderId: 0,
    soloUntil: 0,
    soloLine: "",
    soloId: "",
    soloRoom: "" as RoomId | "",
  });
  const report = useRef(0);
  const [activeRoom, setActiveRoom] = useState<RoomId | null>(null);
  const [chatAgentId, setChatAgentId] = useState<string | null>(null);

  useEffect(() => {
    agentsRef.current = agents;
    handoff.current = null;
  }, [agents]);

  useEffect(() => {
    if (!lines) return;
    for (const agent of agentsRef.current) {
      if (lines[agent.id]) agent.note = lines[agent.id];
    }
  }, [lines]);

  const busy = useMemo(() => new Set(busyIds), [busyIds]);

  useEffect(() => {
    if (!replyPulse || replyAgents.length === 0) return;
    const until = performance.now() + 700;
    for (const agent of agentsRef.current) {
      if (replyAgents.includes(agent.id)) agent.hopUntil = until;
    }
  }, [replyPulse, replyAgents]);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    officeTick(agentsRef.current, dt, running, pulse ?? null, busy, handoff, clock.current, order);
    animateRigs(agentsRef.current, dt);
    if (onActivity) {
      report.current += dt;
      if (report.current >= 0.4) {
        report.current = 0;
        onActivity(agentsRef.current.map((agent) => ({ id: agent.id, action: agent.action })));
      }
    }
  });

  return (
    <>
      <color attach="background" args={["#171b22"]} />
      <fog attach="fog" args={["#171b22", 22, 46]} />

      {/* Architectural lighting rig: warm key + cool sky hemisphere fill + soft warm overhead accents */}
      <hemisphereLight args={["#d4e4f7", "#3d3328", 0.85]} />
      <ambientLight intensity={0.28} color="#f7efe4" />
      <directionalLight
        position={[9, 14, 9]}
        intensity={1.55}
        color="#fff2df"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.0003}
        shadow-camera-near={1}
        shadow-camera-far={38}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
      />
      <directionalLight position={[-10, 7, -6]} intensity={0.45} color="#bcd4f0" />
      <pointLight position={[-4.2, 3.2, -3.4]} intensity={1.8} distance={9} decay={2} color="#ffe0b5" />
      <pointLight position={[4.2, 3.2, -3.4]} intensity={1.8} distance={9} decay={2} color="#ffe0b5" />
      <pointLight position={[-4.2, 3.2, 2.4]} intensity={1.6} distance={9} decay={2} color="#ffe0b5" />
      <pointLight position={[4.2, 3.2, 2.4]} intensity={1.6} distance={9} decay={2} color="#ffe0b5" />

      <Architecture
        onlyRoom={onlyRoom}
        pulse={pulse}
        activeRoom={activeRoom}
        onAskRoom={(room) => setActiveRoom((prev) => (prev === room ? null : room))}
        onWriteRoom={
          onWrite
            ? (room) => {
                setActiveRoom(null);
                onWrite({ type: "department", id: room });
              }
            : undefined
        }
      />
      {agents.map((agent) => (
        <Creature
          key={agent.id}
          agent={agent}
          selected={agent.id === selectedId}
          onSelect={(id) => onSelect(id === selectedId ? null : id)}
        />
      ))}
      <Folder agentsRef={agentsRef} handoff={handoff} />
      <Speech
        agentsRef={agentsRef}
        selectedId={selectedId}
        onOpenRoom={onOpenRoom}
        onWrite={onWrite}
        hiddenAgentId={chatAgentId}
        onOpenChat={(agentId) => {
          setChatAgentId(agentId);
          onSelect(agentId);
        }}
      />
      <ReplyBubbles
        agentsRef={agentsRef}
        unreadByAgent={unreadByAgent}
        hiddenAgentId={chatAgentId}
        onReplyOpen={(agentId) => {
          setChatAgentId(agentId);
          onSelect(agentId);
          void markAgentRead(agentId);
        }}
      />
      {chatAgentId ? (
        <InlineAgentChat agentsRef={agentsRef} agentId={chatAgentId} onClose={() => setChatAgentId(null)} />
      ) : null}
      <CameraRig onlyRoom={onlyRoom} />

      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.01, 0]}
        onClick={(event) => {
          event.stopPropagation();
          setActiveRoom(null);
          onSelect(null);
        }}
      >
        <planeGeometry args={[60, 60]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </>
  );
}

export function StudioScene({
  running = false,
  pulse = null,
  lines,
  onlyRoom,
  selectedId,
  onSelect,
  onActivity,
  onOpenRoom,
  busyIds = [],
  order = null,
  onWrite,
  replyPulse = 0,
  replyAgents = [],
  unreadByAgent = {},
  onReplyOpen,
}: StudioProps) {
  const [own, setOwn] = useState<string | null>(null);
  const selected = selectedId !== undefined ? selectedId : own;
  const select = (id: string | null) => {
    if (selectedId === undefined) setOwn(id);
    onSelect?.(id);
  };

  return (
    <Canvas
      shadows="soft"
      dpr={[1, 2]}
      gl={{
        antialias: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.06,
      }}
      camera={{ position: [1.0, 5.4, 11.2], fov: 42, near: 0.1, far: 90 }}
      style={{ width: "100%", height: "100%", touchAction: "none" }}
      onPointerMissed={() => select(null)}
    >
      <World
        running={running}
        pulse={pulse}
        lines={lines}
        onlyRoom={onlyRoom}
        selectedId={selected}
        onSelect={select}
        onActivity={onActivity}
        onOpenRoom={onOpenRoom}
        busyIds={busyIds}
        order={order}
        onWrite={onWrite}
        replyPulse={replyPulse}
        replyAgents={replyAgents}
        unreadByAgent={unreadByAgent}
        onReplyOpen={onReplyOpen}
      />
    </Canvas>
  );
}
