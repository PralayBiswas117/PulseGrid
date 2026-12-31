# PULSEGRID — Smart Hospital Management Platform

> *The Future of Healthcare Is Connected.*

**PULSEGRID** is an interactive smart-hospital web application combining a cinematic **450-frame scroll-driven hospital walkthrough**, a **three-role authentication portal** (`Patient`, `Doctor`, `Admin`), real-time **Supabase Auth + PostgreSQL 17** persistence, **Leaflet / OpenStreetMap / OSRM** emergency ambulance routing, a **Razorpay-style Test Mode checkout**, and custom **SVG enterprise healthcare analytics**.

Built intentionally with **Vanilla HTML5, CSS3, and JavaScript ES Modules** — zero framework overhead and zero build step.

---

## Features

### 1. Scroll-Driven Landing Experience
- **450 sequential full-bleed JPEG frames** scrubbed smoothly on `<canvas>` in sync with scroll position (`app.js`).
- Transparent opening hero followed by 6 borderless editorial sections covering Smart Entrance, Reception & Admission, Resource Management, Doctor & Critical Care, Emergency Ambulance Routing (interactive A\* vs Dijkstra preview), and Unified Platform CTA.
- Typography system pairing **Clash Display** (Fontshare), **DM Sans** (regular + selective italic), and **DM Mono** (tabular numerals & technical micro-labels).

### 2. Split-Screen Three-Role Login Portal
- Segmented role switcher (**Doctor | Admin | Patient**) with Sign In, Create Account (live syntax, typo, disposable-domain, and DNS MX check via `dns.google`), Password Strength meter, Show/Hide Password, Forgot Password, and Emergency Access rapid modal.
- Google OAuth button ready for activation once enabled in Supabase Auth.

### 3. Role-Based Dashboards (Strict RLS Isolation)
- **Patient Module**
  - Overview with upcoming visits, queue ETA, and **Resting Heart Rate** thin-stroke SVG line chart with interactive hover tooltips & sparkline.
  - Book / search / filter / cancel appointments (automatically generates pending invoices & cross-role notifications).
  - Medical records vault, prescriptions, lab & consultation history.
  - **Payments:** Razorpay-style Checkout (**Test Mode**) with unique scannable **UPI QR codes** (`qrcode-generator`), unique hosted payment links (`#/pay/<invoiceId>`), **Card / Netbanking / Wallets** tabs, settlement progress bar, and downloadable text receipts.
- **Doctor Module**
  - Overview with appointment status segmented bar and **Patient Load by Priority** horizontal comparison bars.
  - Patient Management with modal editor for priority, diagnosis, and treatment notes.
  - Duty availability toggle, consultations & surgery schedule, Critical Care monitoring, and Clinical Activity Timeline.
- **Admin Module**
  - Operations Control Panel with KPI cards, inline sparklines, **Blood Stock** slim column chart with minimum-threshold markers, and **Bed Occupancy** thin-stroke donut chart.
  - Patient & Doctor CRUD, Bed/Blood/Equipment stock controls with compact blinking alert strips, threshold ticks, inline allocation bars, and one-click **Restock Low**.
  - **Ambulances:** Live **Leaflet** map (**Street / Topo / Satellite** tiles via OpenStreetMap, OpenTopoMap & Esri), free-text **Nominatim** source search, **Live GPS** geolocation, selectable destination hospitals, **OSRM** road-snapped polylines, A\* vs Dijkstra node comparison, and animated dispatch preview.
  - Appointment approval/reassignment & System Activity Log.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | Vanilla HTML5, CSS3, JavaScript ES Modules |
| Backend & Auth | Supabase (Auth + PostgreSQL 17 REST & RPC APIs, RLS-enforced) |
| Maps & Routing | Leaflet.js `1.9.4`, OpenStreetMap, OpenTopoMap, Esri World Imagery, Nominatim, OSRM |
| Charts | Custom pure SVG engine (`charts.js`) with floating tooltips |
| QR Codes | `qrcode-generator@1.4.4` |
| Typography | Clash Display (Fontshare), DM Sans & DM Mono (Google Fonts) |
| Local Dev Server | Python `http.server` (`server.py`) |
| Hosting | Static deployment on Vercel (`vercel.json`) |

---

## Project Structure

```text
├── index.html            # Entry point & landing narrative
├── styles.css            # Landing, hero, scroll HUD & split login portal styles
├── dashboards.css        # Patient/Doctor/Admin, map, checkout & analytics styles
├── app.js                # 450-frame canvas scroll animation engine
├── portal.js             # Auth portal, hash router & dashboard shell
├── data.js               # State cache, Supabase hydration & two-phase sync queue
├── supabase-client.js    # Supabase REST/Auth/RPC wrapper (publishable key only)
├── email-verify.js       # Client email syntax, typo, disposable & DNS MX checks
├── patient-view.js       # Patient dashboard views & handlers
├── doctor-view.js        # Doctor dashboard views & handlers
├── admin-view.js         # Admin dashboard views & handlers
├── payment-gateway.js    # Razorpay-style Test Mode checkout & UPI QR generator
├── ambulance-map.js      # Leaflet map, Nominatim search, Live GPS & OSRM routing
├── pathfinding.js        # A* & Dijkstra graph routing engine
├── charts.js             # Custom SVG analytics & delegated tooltip engine
├── ui-icons.js           # Inline SVG icon registry
├── assets/               # Login portal artwork
├── frames/               # 450 sequential 1920×1080 JPEG animation frames
├── server.py             # Local development server (no-store headers)
├── vercel.json           # Vercel static hosting, caching & security headers
└── .vercelignore         # Excludes local dev files from Vercel uploads
```

---

## Running Locally

Requires **Python 3** (no `npm install` or build step needed):

```bash
python server.py
```

Open **`http://127.0.0.1:4173/`** in your browser. Use the built-in **Fill** button on the login card to try the **Doctor**, **Admin**, or **Patient** demo workspace.

---

## Deploying to Vercel

1. Import this repository into [Vercel](https://vercel.com/new).
2. Keep **Framework Preset** as **Other**, **Build Command** empty, and **Output Directory** as `.` (already defined in `vercel.json`).
3. Deploy — `vercel.json` automatically configures immutable caching for `/frames/*`, revalidation for `.html`/`.js`/`.css`, and security headers (including `Permissions-Policy: geolocation=(self)` for **Live GPS**).
4. In **Supabase Dashboard → Authentication → URL Configuration**, add your production domain:
   - **Site URL:** `https://<your-project>.vercel.app`
   - **Redirect URLs:** `https://<your-project>.vercel.app/` and `https://<your-project>.vercel.app/#/login`

---

## Important Demo & Production Notes

- **Demo / Simulated Features:** Hospital records, bed/blood/equipment inventories, ambulance fleet icons/animations, heart-rate trend readings, and the Razorpay-style payment checkout (**Test Mode** — QR codes encode valid `upi://pay` URIs, but no real money is charged) are simulated for demonstration purposes.
- **Public Demo Security:** Do **not** store real patient or medical data in a public demo Supabase project. Before real production use, remove built-in demo credentials, restrict role self-signup (`public.assign_initial_role`), enable **Leaked Password Protection** in Supabase Auth, and connect a verified backend payment/SMS gateway.
- **Third-Party Public APIs:** Map tiles (OpenStreetMap/OpenTopoMap/Esri), Nominatim search, and the public OSRM routing server are subject to their respective fair-use rate limits.
