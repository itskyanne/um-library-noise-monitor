# ADR 0006: Noise Profiles, Quorum Room Sessions, Bi-Directional Sync, and Hybrid Auth

## Status
Accepted (2026-12-08)

## Context
During hardware/software integration for the **IT 10 Classroom Exhibit**, four architectural gaps surfaced:
1. Adjusting the noise threshold on the Librarian **Web Dashboard** saved to `db.json`, but the ESP32 never read the updated value back.
2. The room allowed a single student to start a session immediately, whereas University of Mindanao policy requires **3–4 students** to form a group (while still needing a 1-person Testing Mode for quick demos).
3. Hardcoding `3 Strikes` prevented librarians from adapting rules for finals week or noisy classroom exhibits.
4. Pure cloud auth (Google Sign-In) risks failing if classroom mobile data drops, while pure local auth lacks real Google Sign-In ergonomics.

## Decision
1. **Bi-Directional Telemetry Sync:** `POST /api/telemetry` returns the active **Noise Profile** (`threshold`, `sustainedCount`, `profileName`) and **Room Policy** (`minQuorum`, `maxStrikes`, `strikeCooldownSec`, `sessionStatus`) in its JSON response. The ESP32 parses these values on every 2-second heartbeat so hardware LCD and detection logic stay in sync with the dashboard without needing WebSockets or MQTT.
2. **Noise Profiles (CRUD Presets):** Store an array of named **Noise Profiles** in `db.json` (seeded with *Quiet Study*, *Group Discussion*, and *Classroom Exhibit*) with full create/edit/delete/activate support and a 5-second **Auto-Calibrate** helper.
3. **Live Quorum Check-In (`Room Session`):** Track `roomState.sessionStatus` (`available` → `pending` → `active`). Strikes only accrue while `active`. Once active, a session remains active until all occupants check out, Max Strikes is reached, or staff end the session. `minQuorum` is configurable (`1` Testing, `3` Standard, `4` Large Group).
4. **Customizable Strikes:** Store `maxStrikes` (`1–5`, default `3`) and `strikeCooldownSec` (`5–30`, default `10`) in `roomState.policy`, plus manual per-student `+1 / -1 / Clear & Unban` endpoints.
5. **Hybrid Auth:** Use **Firebase Auth (Google Sign-In)** via a standalone `firebase-config.js` (with toggleable `@umindanao.edu.ph` restriction and a Librarian **Staff Invite Code**) paired with a **Local Offline Fallback Login** so exhibit demos work with or without internet.

## Consequences
- **Positive:** Hardware and dashboard stay synchronized within ~2 seconds using a single existing HTTP endpoint; classroom exhibits survive noisy environments and weak cellular signal; rules match real UM library policy while remaining easy to demo with 1 card.
- **Trade-offs:** `db.json` remains single-node local storage (ideal for a single-room student prototype, not multi-campus production); Firebase Google Sign-In requires pasting 6 Web App keys into `firebase-config.js` to activate live Google popups.
