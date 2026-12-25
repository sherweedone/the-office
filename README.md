# The Office · *La Oficina*

**Open-source 3D virtual office for AI agent teams & Grok Bots.**  
*Oficina virtual 3D open-source para equipos de agentes de IA y Grok Bots.*

Built with **React 19**, **Three.js / React Three Fiber**, **TanStack Start**, and **Tailwind CSS v4** — designed with a calm Swiss/Scandinavian architectural studio aesthetic and ready to install as a standalone Desktop App (PWA).

---

## ✨ Features / Funcionalidades

- **Architectural 3D Studio:** Warm oak plank floor, vertical acoustic wood slats, daylight architectural windows, frosted-glass zone dividers, oak & matte-black steel desks, studio chairs, monitors, desk lamps, and indoor plants — all procedural at 60fps with zero heavy external downloads.
- **Inline Chat on the 3D Card / Chat dentro de la tarjeta 3D:** Click any agent and press **Escribirle** (or tap its unread 3D speech bubble). That same floating 3D card expands right there into a compact chat with **message history**, **voice dictation** (microphone), **TTS playback** of replies (*Escuchar*), and send with **Enter** — no full-screen panel needed.
- **3D Speech Bubbles & Unread Badges:** When an agent replies, its answer appears as a 3D speech bubble above it, with unread counters in **El equipo**, **Salas**, and **Hablar con Dirección**, plus a subtle chime.
- **Collapsible "El equipo" Panel:** The team roster on the left minimizes to a small pill so the studio stays clean.
- **Salas, Proyectos, Aprobaciones & Brief:** Browse departments in **Salas**, edit **Proyectos** and tasks (saved in your browser), review pending **Aprobaciones** (approved items are logged in Proyectos), and write a **Brief** grouped by project.
- **Calm, Intentional Agent Behavior:** Agents stay grounded at their department desks when idle, and walk face-to-face with clean spacing to converse and hand off folders only when actively working or receiving a live order.
- **Precision Camera Controls:** Fixed camera with zero auto-orbit drift. Drag to orbit, scroll to zoom, or click the **The Office** logo anytime to return to Home.
- **Two-Way Webhook Bridge:** Outgoing orders via `POST /api/message-hq` to Grok Bot, OpenClaw, n8n, Make, or any HTTPS webhook; incoming replies via `POST /api/hq-reply`; live tasks and approvals via `POST /api/status-sync`.
- **Installable Desktop App (PWA):** Includes `manifest.webmanifest` so you can install **The Office** directly to your Mac Dock (Safari → *Add to Dock* / Chrome → *Install App*) or Windows desktop.
- **2-Minute Team Customization:** Edit one file (`src/config/office-teams.ts`) to plug in your own departments, colors, and AI agents.

---

## 🚀 Quick Start (Local) / Inicio rápido

```bash
git clone https://github.com/sherweedone/the-office.git
cd the-office
npm install
cp .env.example .env
```

Open `.env` and set your webhook:

```env
OFFICE_WEBHOOK_URL=https://your-webhook-endpoint.example/webhook/your-id
OFFICE_WEBHOOK_SECRET=your_webhook_secret_key
# Optional: deep link to your main AI agent chat
VITE_GROKBOT_AGENT_URL=grokbot://app/v1/agent?id=your-agent-id
```

Then start the studio:

```bash
npm run dev
```

Open **`http://localhost:8080`** in your browser.  
*Abre **`http://localhost:8080`** en tu navegador.*

> None of the variables are required to explore the 3D studio; they are only needed to send messages to your agents. `.env` is in `.gitignore`, so your keys are never committed.

---

## 🔗 Connect Your Grok Bot or Webhook / Conectar tu Grok Bot o Webhook

### Option A — Permanent setup via `.env` (Recommended / Recomendado)

1. Copy `.env.example` to `.env` (see Quick Start above).
2. Fill in your webhook:
   - **Using Grok Bot:** Create a Webhook Routine on your main bot, then copy its **Webhook URL** into `OFFICE_WEBHOOK_URL` and its **Webhook Key** into `OFFICE_WEBHOOK_SECRET`.
   - **Using OpenClaw / n8n / Make / custom server:** Paste any HTTPS `POST` webhook URL into `OFFICE_WEBHOOK_URL`.
   - *(Optional)* Add `XAI_API_KEY` if you want live Grok-generated briefs, and `OFFICE_SYNC_SECRET` to protect `POST /api/status-sync` and `POST /api/hq-reply`.
3. Restart the dev server (`Ctrl+C` then `npm run dev`) and reload `http://localhost:8080`.

> **Tip (ES):** En Grok Bot, crea una rutina con disparador *Webhook* en tu agente principal, copia la **URL del webhook** en `OFFICE_WEBHOOK_URL` y tu **Webhook key** en `OFFICE_WEBHOOK_SECRET`. Reinicia `npm run dev` y recarga `http://localhost:8080`.

### Option B — Quick setup inside the app / Configuración rápida desde la app

Open the **Hablar con Dirección** panel inside the app, expand **Configuración del webhook**, paste your Webhook URL and Webhook Key, and save. *(Note: values saved this way live in server memory; on Vercel they are not shared across serverless instances, so use environment variables for a reliable setup.)*

---

## ☁️ Deploy to Vercel (24/7 Two-Way Office) / Desplegar en Vercel

1. Import `sherweedone/the-office` in [Vercel](https://vercel.com/new) (or run `vercel --prod` from the project folder).
2. In **Project Settings → Environment Variables**, add:
   - `OFFICE_WEBHOOK_URL`
   - `OFFICE_WEBHOOK_SECRET`
   - `VITE_GROKBOT_AGENT_URL` *(optional)*
   - `OFFICE_SYNC_SECRET` *(optional, to protect incoming replies and status sync)*
3. **Redeploy** so the new variables take effect.
4. Install your Vercel URL as a PWA on your Dock for a 24/7 office.

> **Storage note:** On Vercel the project folder is read-only, so messages and replies are stored in `/tmp` (plus server memory). This is **ephemeral**: history can reset on cold starts or when a request lands on another serverless instance. If you want permanent history, wire the reply store (`src/lib/fleet/reply-store.ts`) to a database such as Supabase or a KV store.
>
> *En Vercel las respuestas se guardan en `/tmp` y son temporales entre reinicios en frío; para historial permanente, conéctalo a una base de datos como Supabase o KV.*

---

## 💬 Two-Way Replies / Respuestas en los globos 3D

### 1. Your agent receives the order (`POST /api/message-hq`)

Each message sent from an agent's inline chat, the **Hablar con Dirección** panel, or a department is forwarded to `OFFICE_WEBHOOK_URL` with `Authorization: Bearer <OFFICE_WEBHOOK_SECRET>` and `x-webhook-secret: <OFFICE_WEBHOOK_SECRET>`:

```json
{
  "source": "the-office",
  "message": "Preparen el lanzamiento de hoy",
  "room": "design",
  "targetType": "agent",
  "targetId": "kira",
  "targetName": "Kira",
  "sentAt": "2026-12-24T22:00:00.000Z"
}
```

`targetType` is `hq`, `department`, or `agent`; `targetId` is the agent id (or the room id for departments).

### 2. Your agent replies into the office (`POST /api/hq-reply`)

Any webhook-capable agent (Grok Bot, OpenClaw, n8n, Make, or a custom script) posts its answer back to your deployment. The reply appears as a 3D speech bubble above that agent, in the inline chat history, and as an unread badge.

```bash
curl -X POST https://<your-domain>/api/hq-reply \
  -H "Content-Type: application/json" \
  -d '{"agentId": "kira", "message": "Listo, ya revisé el encargo."}'
```

If you set `OFFICE_SYNC_SECRET`, add authentication:

```bash
curl -X POST https://<your-domain>/api/hq-reply \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <OFFICE_SYNC_SECRET>" \
  -d '{"agentId": "kira", "message": "Listo, ya revisé el encargo."}'
```

(The header `x-office-sync: <OFFICE_SYNC_SECRET>` also works.)

- If `agentId`, `agentName`, and `room` are omitted, the reply is attributed to the HQ lead.
- `GET /api/hq-reply` returns `{ ok, replies, sent, unreadByAgent, totalUnread }`.
- Mark replies as read: `POST /api/hq-reply` with `{ "action": "markRead", "agentId": "kira" }` (omit `agentId` to mark all as read).

### 3. Ready-to-use prompt for a Grok Bot webhook routine

Paste this into the routine that is triggered by your webhook:

```text
When a webhook event arrives from The Office (JSON with source "the-office"), read "message", "targetType", "targetId" and "targetName".
If the event is empty or has no message, do nothing and stay silent.
Otherwise, do the requested work, then post your reply back to the office so it appears in that agent's 3D speech bubble:

curl -X POST https://<your-domain>/api/hq-reply \
  -H "Content-Type: application/json" \
  -d '{"agentId": "<targetId from the event, or the HQ lead id>", "message": "<your short reply>"}'

Use the agent id from the event as "agentId" when targetType is "agent". Keep replies short and conversational.
If any real work order arrives, also bring it to our main chat.
```

---

## 📡 Live Status Sync (`POST /api/status-sync`)

Push live agent states and approval cards into the studio (optional header `x-office-sync: <OFFICE_SYNC_SECRET>`):

```json
{
  "agents": [
    { "id": "nova", "task": "Coordina el sprint", "status": "espera" },
    { "id": "kira", "task": "Ajusta iluminación 3D", "status": "trabajando" }
  ],
  "approvals": [
    {
      "id": "release-1",
      "room": "design",
      "agentName": "Kira",
      "title": "Estudio arquitectónico 3D",
      "body": "Listo para tu visto bueno.",
      "verdict": "later"
    }
  ]
}
```

---

## 🧩 Customize Your Rooms & Agents / Personaliza tus salas y agentes

Open `src/config/office-teams.ts` and edit `OFFICE_ROOMS` and `OFFICE_AGENTS`:

```ts
export const OFFICE_ROOMS = [
  { id: "hq", dept: "Dirección · HQ", shortLabel: "HQ", color: "#e36a2f", spot: { x: 50, y: 50 } },
  // Rename departments or colors while keeping the 8 RoomId keys
];

export const OFFICE_AGENTS = [
  { id: "nova", name: "Nova", room: "hq", lead: true, role: "Chief of Staff", note: "Una prioridad clara." },
  // Replace with your own AI agents
];
```

- Keep the 8 `RoomId` keys (`hq`, `growth`, `product`, `design`, `content`, `sales`, `ops`, `research`) and change `dept`, `shortLabel`, `color`, and `OFFICE_AGENTS` to match your real departments and agents. Replies use each agent's `id`.
- If you fork this repo publicly, avoid pushing private agent/client names in `src/config/office-teams.ts`.

---

## 🖥️ Install as a Desktop App / Instalar como App de Escritorio

- **macOS (Safari):** Open `http://localhost:8080` (or your deployed URL) → **File → Add to Dock…** (*Archivo → Añadir al Dock…*)
- **Chrome / Edge / Arc (macOS & Windows):** Click the **Install** icon on the right side of the address bar.
- **24/7 URL without keeping Terminal open:** Deploy this repo to Vercel, Cloudflare, or any Node host, add your `.env` variables in the host's dashboard, and install that URL to your Dock.

---

## 📄 License

MIT © 2026 — Free to fork, customize, and share.
