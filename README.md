# The Office · *La Oficina*

**Open-source 3D virtual office for AI agent teams & Grok Bots.**  
*Oficina virtual 3D open-source para equipos de agentes de IA y Grok Bots.*

Built with **React 19**, **Three.js / React Three Fiber**, **TanStack Start**, and **Tailwind CSS v4** — designed with a calm Swiss/Scandinavian architectural studio aesthetic and ready to install as a standalone Desktop App (PWA).

---

## ✨ Features / Funcionalidades

- **Architectural 3D Studio:** Warm oak plank floor, vertical acoustic wood slats, daylight architectural windows, frosted-glass zone dividers, oak & matte-black steel desks, studio chairs, monitors, desk lamps, and indoor plants — all procedural at 60fps with zero heavy external downloads.
- **Calm, Intentional Agent Behavior:** Agents stay grounded at their functional department desks when idle, and walk face-to-face with clean spacing to converse and hand off folders only when actively working or receiving a live order.
- **Precision Camera Controls:** Fixed camera with zero auto-orbit drift. Click any agent to inspect or message them without aggressive camera zoom; drag to orbit, scroll to zoom, or click the **The Office** logo anytime to return cleanly to Home.
- **Direct Webhook Bridge (`POST /api/message-hq`):** Message HQ, an entire department, or any individual agent from the 3D studio and forward instructions to Grok Bot, n8n, Make, or any HTTPS webhook.
- **Live Status Sync (`POST /api/status-sync`):** Push live agent tasks, statuses, and approval items from external automations straight into the 3D office.
- **Installable Desktop App (PWA):** Includes `manifest.webmanifest` so you can install **The Office** directly to your Mac Dock (Safari → *Add to Dock* / Chrome → *Install App*) or Windows desktop.
- **2-Minute Team Customization:** Edit one file (`src/config/office-teams.ts`) to plug in your own departments, colors, and AI agents.

---

## 🚀 Quick Start / Inicio rápido

```bash
git clone https://github.com/sherweedone/the-office.git
cd the-office
npm install
npm run dev
```

Open **`http://localhost:8080`** in your browser.  
*Abre **`http://localhost:8080`** en tu navegador.*

---

## 🔗 Connect Your Grok Bot or Webhook (Step by Step) / Conectar tu Grok Bot o Webhook (Paso a paso)

### Option A — Permanent setup via `.env` (Recommended / Recomendado)

1. Copy the example environment file:
   ```bash
   cp .env.example .env
   ```
2. Open `.env` and paste your own webhook URL, webhook secret, and optional agent deep link:
   ```env
   OFFICE_WEBHOOK_URL=https://your-webhook-endpoint.example/webhook/your-id
   OFFICE_WEBHOOK_SECRET=your_webhook_secret_key
   VITE_GROKBOT_AGENT_URL=grokbot://app/v1/agent?id=your-agent-id
   ```
   - **Using Grok Bot:** Create a Webhook Routine on your main bot, then copy its **Webhook URL** into `OFFICE_WEBHOOK_URL` and its **Webhook Key** into `OFFICE_WEBHOOK_SECRET`.
   - **Using n8n / Make / custom server:** Paste any HTTPS `POST` webhook URL into `OFFICE_WEBHOOK_URL`.
   - *(Optional)* Add `XAI_API_KEY` if you want live Grok-generated briefs, and `OFFICE_SYNC_SECRET` to protect `POST /api/status-sync`.
3. Restart the dev server (`Ctrl+C` then `npm run dev`) and reload `http://localhost:8080`.

> **Tip (ES):** En Grok Bot, crea una rutina con disparador *Webhook* en tu agente principal, copia la **URL del webhook** en `OFFICE_WEBHOOK_URL` y tu **Webhook key** en `OFFICE_WEBHOOK_SECRET`. Reinicia `npm run dev` y recarga `http://localhost:8080`. El archivo `.env` está en `.gitignore` para que nunca subas tus llaves por accidente.

### Option B — Quick setup inside the app / Configuración rápida desde la app

Open the **Hablar con Dirección** panel inside the app, paste your Webhook URL and Webhook Key, and save. *(Note: using `.env` keeps your credentials saved across server restarts.)*

---

## 🧩 Customize Your Team / Personaliza tu equipo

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

- Keep the 8 `RoomId` keys (`hq`, `growth`, `product`, `design`, `content`, `sales`, `ops`, `research`) and change `dept`, `shortLabel`, `color`, and `OFFICE_AGENTS` to match your real departments and agents.
- If you fork this repo publicly, avoid pushing private agent/client names in `src/config/office-teams.ts`.

---

## 🔌 Webhook & Live Sync API

### 1. Outgoing orders from The Office (`POST /api/message-hq`)
Each message sent from the **Hablar con Dirección** panel or from clicking an agent in 3D sends:

```json
{
  "source": "the-office",
  "message": "Preparen el lanzamiento de hoy",
  "room": "design",
  "targetType": "department",
  "targetId": "kira",
  "targetName": "Diseño",
  "sentAt": "2026-12-24T22:00:00.000Z"
}
```

### 2. Incoming status sync (`POST /api/status-sync`)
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

### 3. Incoming agent replies (`POST /api/hq-reply`)
Agents (or your webhook automation) can answer back into the office. The reply appears as a 3D speech bubble above that agent and as an unread badge in **El equipo**, **Salas**, and **Hablar con Dirección**.

`GET /api/hq-reply` returns `{ ok, replies, sent, unreadByAgent, totalUnread }`.

`POST /api/hq-reply` with a reply:

```json
{
  "agentId": "nova",
  "message": "Listo, ya revisé el encargo."
}
```

If `agentId`, `agentName`, and `room` are omitted, the reply is attributed to the HQ lead.

If `OFFICE_SYNC_SECRET` is set, send header `x-office-sync: <secret>` or `Authorization: Bearer <secret>`.

Mark replies as read:

```json
{ "action": "markRead", "agentId": "nova" }
```

Omit `agentId` to mark every reply as read.

---

## 🖥️ Install as a Desktop App / Instalar como App de Escritorio

- **macOS (Safari):** Open `http://localhost:8080` (or your deployed URL) → **File → Add to Dock…** (*Archivo → Añadir al Dock…*)
- **Chrome / Edge / Arc (macOS & Windows):** Click the **Install** icon on the right side of the address bar.
- **24/7 URL without keeping Terminal open:** Deploy this repo to Vercel, Cloudflare, or any Node host, add your `.env` variables in the host's dashboard, and install that URL to your Dock.

---

## 📄 License

MIT © 2026 — Free to fork, customize, and share.
