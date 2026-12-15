# UM Library Noise Monitor — Smart Collaboration Room IoT & Web Platform

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-000000?logo=vercel)](https://um-library-noise-monitor.vercel.app)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

An end-to-end **IoT + Web platform** for monitoring noise levels, enforcing room policies, and managing RFID-authenticated student sessions in University of Mindanao library collaboration rooms.

**Live Website:** [um-library-noise-monitor.vercel.app](https://um-library-noise-monitor.vercel.app)

---

## Key Features

### 1. ESP32 IoT Firmware (FreeRTOS Dual-Core + RFID)
- **Dual-Core FreeRTOS Architecture:** Periodic HTTPS telemetry runs on Core 0 so RFID scanning and LCD feedback stay responsive (`<50ms` tick response, 250ms post-tap debounce).
- **Real-Time Noise Detection & Alerts:** Triggers audible buzzer & LCD warnings within `0.1s` of threshold breaches, with dynamic threshold auto-calibration and live Noise Profile syncing from the backend.
- **Resilient Offline Operation:** NVS flash strike persistence and embedded Access Point (AP) fallback mode when Wi-Fi or the backend server is unavailable.

### 2. Librarian Console (`admin.html`)
- **Live Room & Noise Monitoring:** Real-time telemetry dashboards, Pending Quorum librarian banners, and live noise alerts.
- **Noise Profile Management:** Create and edit custom Noise Profiles (name, dB limit, hold duration, description) that sync automatically to ESP32 units.
- **Student Directory & RFID Card Binding:** 30-second auto-expiring Card Binding Tap modal (synced with ESP32 LCD), plus student search, card unlinking, and CSV exports.

### 3. Student Portal & Onboarding (`student.html`, `login.html`)
- **Strict Institutional Auth:** University of Mindanao email validation, whitelisted librarian accounts, and guided onboarding wizard + 4-step feature tour.
- **My Profile & RFID Card View:** Students can view their linked RFID card status, active sessions, and room etiquette terms (`terms.html`).
- **Light & Dark Mode:** Unified design system across all student and librarian views.

---

## Architecture & Project Structure

```text
um-library-noise-monitor/
├── Project/sketch_nov23a/     # ESP32 Arduino/FreeRTOS firmware (RFID, LCD, buzzer, HTTPS sync)
├── api/index.js               # Vercel serverless API entrypoint
├── server/
│   ├── server.js              # Express 5 REST API & auth/policy engine
│   ├── db.js                  # Firebase Admin / Firestore persistence layer
│   └── public/                # Web UI (Librarian Console, Student Portal, Login, Terms)
├── docs/
│   ├── adr/                   # 6 Architecture Decision Records (0001–0006)
│   └── EXHIBIT_RUNBOOK.md     # Hardware & exhibit deployment runbook
├── enclosure-designer/        # Web-based hardware enclosure layout tool
├── GLOSSARY.md                # Domain terminology
├── PRODUCT.md                 # Product specification
├── design-system.md           # UI/UX design system tokens
└── vercel.json                # Vercel routing configuration
```

---

## Tech Stack

- **Embedded / IoT:** ESP32, C++ (Arduino), FreeRTOS, RFID, LCD, Passive Buzzer, NVS Flash
- **Backend:** Node.js, Express 5, Firebase Admin SDK, Cloud Firestore
- **Frontend:** HTML5, CSS3, Vanilla JavaScript (Light/Dark theming)
- **Deployment:** Vercel (HTTPS API + static hosting)

---

## Getting Started

### Prerequisites
- Node.js `18+`
- Firebase project (Firestore + Admin SDK credentials via environment variables)
- Arduino IDE / PlatformIO (for flashing the ESP32 firmware)

### Run the Web Server Locally
1. **Clone the repository:**
   ```bash
   git clone https://github.com/itskyanne/um-library-noise-monitor.git
   cd um-library-noise-monitor
   ```
2. **Install dependencies:**
   ```bash
   npm install
   ```
3. **Start the server:**
   ```bash
   npm start
   ```

---

## Documentation & ADRs

- [Product Specification](PRODUCT.md)
- [Domain Glossary](GLOSSARY.md)
- [Design System](design-system.md)
- [Exhibit Runbook](docs/EXHIBIT_RUNBOOK.md)
- Architecture Decision Records:
  - [ADR 0001 — Embedded Web Server with AP Mode](docs/adr/0001-embedded-web-server-with-ap-mode.md)
  - [ADR 0002 — NVS Flash Strike Persistence](docs/adr/0002-nvs-flash-strike-persistence.md)
  - [ADR 0003 — Dynamic Threshold & Auto-Calibration](docs/adr/0003-dynamic-threshold-and-auto-calibration.md)
  - [ADR 0004 — Student Card Registration Workflow](docs/adr/0004-student-card-registration-workflow.md)
  - [ADR 0005 — Student Portal Architecture & SSO](docs/adr/0005-student-portal-architecture-and-sso.md)
  - [ADR 0006 — Noise Profiles, Quorum & Sync](docs/adr/0006-noise-profiles-quorum-and-sync.md)

---

## Academic Attribution & License

- **Course:** IT 10 — Internet of Things · **Institution:** University of Mindanao
- Licensed under the [MIT License](LICENSE).
