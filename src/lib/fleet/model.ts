import {
  OFFICE_AGENTS,
  OFFICE_ROOMS,
  ROOM_IDS,
  type AgentConfig,
  type RoomConfig,
  type RoomId,
} from "@/config/office-teams";

export { ROOM_IDS, type RoomId };

export const RING = ROOM_IDS;

export type RoomMeta = RoomConfig;
export const ROOMS: RoomMeta[] = OFFICE_ROOMS;

export function roomMeta(id: RoomId): RoomMeta {
  return ROOMS.find((room) => room.id === id) ?? ROOMS[0];
}

export type Agent = AgentConfig;
export const AGENTS: Agent[] = OFFICE_AGENTS;

export function agentsIn(room: RoomId): Agent[] {
  return AGENTS.filter((agent) => agent.room === room);
}

export function leadOf(room: RoomId): Agent {
  return agentsIn(room).find((agent) => agent.lead) ?? agentsIn(room)[0] ?? AGENTS[0];
}

export function agentById(id: string): Agent | undefined {
  return AGENTS.find((agent) => agent.id === id);
}

export type Pack = {
  room: RoomId;
  count: number;
  strongest: string;
  needsYes?: string;
  lines: Record<string, string>;
};

export type Review = {
  id: string;
  room: RoomId;
  agentName: string;
  title: string;
  body: string;
  image?: string;
};

export type Handover = { id: string; from: string; to: string; note: string };
export type Day = { label: string; line: string };

export type Draft = {
  promise: string;
  days: Day[];
  packs: Pack[];
  reviews: Review[];
  handovers: Handover[];
  proofs: string[];
};

export type Campaign = Draft & {
  id: string;
  client: string;
  menu: string;
  goal: string;
};

const LINE: Record<string, (subject: string, fact: string) => string> = {
  atlas: (subject) => `Atlas sincroniza el calendario de ${subject} entre salas.`,
  kai: (subject) => `Kai prepara dos variantes de pauta para ${subject}.`,
  milo: (_subject, fact) => `Milo registra esta métrica base: ${fact}.`,
  nexo: (subject) => `Nexo cierra la especificación técnica de ${subject}.`,
  rhea: (subject) => `Rhea valida el recorrido de usuario para ${subject}.`,
  silo: (subject) => `Silo deja listos los componentes visuales de ${subject}.`,
  orla: (subject) => `Orla prepara el clip interactivo de ${subject}.`,
  bram: (subject) => `Bram deja el titular de ${subject} en una línea.`,
  taro: (subject) => `Taro adapta ${subject} a formato corto y newsletter.`,
  cora: (subject) => `Cora redacta la secuencia de lanzamiento de ${subject}.`,
  fenn: (subject) => `Fenn alinea partners clave para amplificar ${subject}.`,
  nia: (subject) => `Nia automatiza el despliegue y alertas de ${subject}.`,
  otis: (subject) => `Otis actualiza la guía rápida para ${subject}.`,
  juno: (_subject, fact) => `Juno aporta el benchmark de mercado: ${fact}.`,
};

function packsFor(
  subject: string,
  fact: string,
  strong: Partial<Record<RoomId, string>>,
  needs: Partial<Record<RoomId, string>>,
): Pack[] {
  return ROOM_IDS.map((room) => ({
    room,
    count: Math.max(agentsIn(room).length, 1),
    strongest: strong[room] ?? `La entrega principal de esta sala cubre ${subject}.`,
    needsYes: needs[room],
    lines: Object.fromEntries(
      agentsIn(room)
        .filter((agent) => !agent.lead)
        .map((agent) => [agent.id, LINE[agent.id]?.(subject, fact) ?? agent.note]),
    ),
  }));
}

export const CAMPAIGNS: Campaign[] = [
  {
    id: "launch-v1",
    client: "Lanzamiento Open-Source",
    menu: "Lanzamiento Open-Source · The Office",
    goal: "Lanzar la versión pública de The Office en GitHub y X: demo limpia en 3D, documentación clara, hilo de anuncio y lista de verificación antes de publicar.",
    promise: "Una oficina virtual 3D lista para clonar y conectar con tus agentes en 3 minutos.",
    days: [
      { label: "Día 1", line: "Producto y Diseño cierran la experiencia 3D y el flujo de onboarding." },
      { label: "Día 2", line: "QA & Ops auditan privacidad, build limpio y soporte de app de escritorio." },
      { label: "Día 3", line: "Contenido y Growth publican el repositorio y el hilo de demostración." },
    ],
    packs: packsFor(
      "el lanzamiento público",
      "build limpio sin credenciales y arranque en 3 comandos",
      {
        hq: "Nova alinea el orden de salida: código verificado primero, anuncio después.",
        growth: "Sora enfoca la distribución en demos cortas y comunidad open-source.",
        product: "Vega prioriza configuración de equipos en un solo archivo.",
        design: "Kira deja la arquitectura del estudio limpia y legible sin ruido.",
        content: "Lira prepara el README bilingüe y el hilo de lanzamiento.",
        sales: "Zane prepara el mensaje para equipos que quieran desplegar su propia instancia.",
        ops: "Dax verifica cero secretos filtrados y typecheck en verde.",
        research: "Eris documenta los flujos más pedidos por equipos de agentes IA.",
      },
      {
        design: "Aprobar la estética final del estudio 3D.",
        content: "Aprobar el hilo principal antes de publicarlo en X.",
        ops: "Confirmar el repositorio público en GitHub.",
      },
    ),
    reviews: [
      {
        id: "launch-art",
        room: "design",
        agentName: "Kira",
        title: "Dirección de arte del estudio 3D",
        body: "Estudio arquitectónico limpio con iluminación cálida, mesas de roble y placas minimalistas.",
      },
      {
        id: "launch-thread",
        room: "content",
        agentName: "Lira",
        title: "Hilo de lanzamiento en X",
        body: "Demostración directa de 30 segundos + enlace al repositorio MIT listo para clonar.",
      },
      {
        id: "launch-qa",
        room: "ops",
        agentName: "Dax",
        title: "Auditoría de privacidad y build",
        body: "Cero tokens o datos personales en el repositorio. Typecheck y build en verde.",
      },
    ],
    handovers: [
      { id: "h1", from: "Diseño", to: "Producto", note: "Kira entrega el sistema visual y las proporciones del estudio." },
      { id: "h2", from: "QA & Ops", to: "Dirección · HQ", note: "Dax confirma auditoría limpia y build verificado." },
      { id: "h3", from: "Contenido", to: "Growth", note: "Lira entrega el README y el copy final para distribución." },
    ],
    proofs: [],
  },
  {
    id: "q1-sprint",
    client: "Sprint de Producto Q1",
    menu: "Sprint de Producto Q1 · Equipo AI",
    goal: "Coordinar la nueva integración de webhooks bidireccionales para que cualquier agente responda directamente dentro de la oficina virtual.",
    promise: "Comunicación bidireccional en vivo entre tu estudio 3D y tus agentes reales.",
    days: [
      { label: "Día 1", line: "Research y Producto definen el contrato JSON del webhook." },
      { label: "Día 2", line: "QA & Ops validan entrega, reintentos y respaldo local." },
      { label: "Día 3", line: "Contenido y Ventas publican la guía de integración." },
    ],
    packs: packsFor(
      "el puente de webhooks",
      "entrega verificada con respaldo local automático",
      {
        hq: "Nova coordina prioridades entre Producto, QA y Contenido.",
        product: "Vega define el contrato simple de /api/message-hq y /api/status-sync.",
        ops: "Dax prueba casos borde de timeout y validación de cabeceras.",
        research: "Eris compara patrones de integración con Grok Bot, n8n y webhooks propios.",
      },
      {
        product: "Aprobar el esquema final del payload JSON.",
        ops: "Validar límites de tamaño y seguridad del endpoint.",
      },
    ),
    reviews: [
      {
        id: "sprint-spec",
        room: "product",
        agentName: "Vega",
        title: "Contrato de API /api/message-hq",
        body: "Soporta mensajes a Dirección, a una sala completa o a un agente específico.",
      },
      {
        id: "sprint-ops",
        room: "ops",
        agentName: "Dax",
        title: "Validación de seguridad del puente",
        body: "Solo acepta HTTPS, sin exponer secretos en el cliente ni en el repositorio.",
      },
    ],
    handovers: [
      { id: "h4", from: "Research", to: "Producto", note: "Eris entrega ejemplos de payloads para Grok Bot y webhooks genéricos." },
      { id: "h5", from: "Producto", to: "QA & Ops", note: "Vega entrega la especificación lista para pruebas." },
    ],
    proofs: [],
  },
];

export function campaignById(id: string): Campaign {
  return CAMPAIGNS.find((item) => item.id === id) ?? CAMPAIGNS[0];
}

export function draftFromGoal(goal: string, client: string): Draft {
  const clean = goal.replace(/\s+/g, " ").trim();
  const short = clean.length > 74 ? `${clean.slice(0, 71).trim()}…` : clean;
  const parts = clean
    .split(/[.!?\n]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 6);
  const subject = parts[0] ?? short;
  const fact = parts[1] ?? `encargo activo para ${client}`;

  return {
    promise: `${client}: ${short}`,
    days: [
      { label: "Día 1", line: `Dirección y Research alinean el alcance de ${subject}.` },
      { label: "Día 2", line: `Diseño, Producto y Contenido arman las piezas sobre ${fact}.` },
      { label: "Día 3", line: "QA & Ops revisan todo antes de pedir tu aprobación." },
    ],
    packs: packsFor(
      subject,
      fact,
      {
        hq: `Nova ordena las prioridades de ${subject}.`,
        design: `Kira propone la dirección visual de ${subject}.`,
        content: `Lira sintetiza el mensaje principal de ${subject}.`,
        ops: `Dax verifica calidad y consistencia antes del sí.`,
      },
      {
        design: `Aprobar la propuesta visual de ${subject}.`,
        content: `Aprobar el mensaje principal de ${subject}.`,
      },
    ),
    reviews: [
      {
        id: `rev-${Date.now()}-1`,
        room: "hq",
        agentName: leadOf("hq").name,
        title: `Plan de ejecución · ${client}`,
        body: `Enfoque acordado: ${subject}. Dato guía: ${fact}.`,
      },
      {
        id: `rev-${Date.now()}-2`,
        room: "content",
        agentName: leadOf("content").name,
        title: "Mensaje principal",
        body: `Propuesta editorial lista para tu visto bueno sobre ${subject}.`,
      },
    ],
    handovers: [
      { id: `ho-${Date.now()}-1`, from: "Dirección · HQ", to: "Producto", note: `Nova pasa el brief de ${subject}.` },
      { id: `ho-${Date.now()}-2`, from: "Diseño", to: "QA & Ops", note: "Kira entrega las piezas para revisión final." },
    ],
    proofs: [],
  };
}

export type Verdict = "yes" | "back" | "change" | "later";

export function verdictKey(campaignId: string, reviewId: string): string {
  return `${campaignId}:${reviewId}`;
}

export function isClosed(verdict: Verdict | undefined): boolean {
  return verdict === "yes" || verdict === "back" || verdict === "change";
}
