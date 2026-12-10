# PRODUCT.md — UM Library Collaboration Room Noise Monitor

## Product Purpose
An IoT acoustic monitoring, RFID access-control, and behavioral strike-tracking system for **University of Mindanao (UM)** library **Collaboration Rooms** (built for **IT 10: Internet of Things**). It pairs an **ESP32 DevKit V1** hardware terminal (MAX4466 mic, RC522 RFID, 16x2 I2C LCD, LEDs, buzzer) with a local **Node.js + Express + SSE** web application.

## Target Users & Surfaces
| Surface | File | Mode | Primary User & Goal |
| :--- | :--- | :--- | :--- |
| **Portal Landing & Sign-In** | `server/public/index.html` | Operate / Persuade | Students & Librarians: authenticate via Firebase Google Sign-In (or Local Offline Fallback) and view live Room 1 status at a glance. |
| **Librarian Web Dashboard** | `server/public/admin.html` | Operate | Library Staff: monitor live dB telemetry, manage **Noise Profiles**, configure **Room Policy** (**Minimum Quorum**, **Max Strikes**, **Strike Cooldown**), approve **Registration Requests** via **Binding Tap**, and review/reset activity logs. |
| **Student Profile** | `server/public/student.html` | Operate | Students: register/link their **RFID Card**, view personal **Strikes** and session history, and check privacy-safe live room availability. |

## Core Domain Rules
- **Minimum Quorum & Room Session:** Students tap in one by one. Below **Minimum Quorum** (`3` standard, `4` large group, or `1` in Testing Mode), the room is *Pending* (`Waiting: X/N`) and no strikes are issued. Once quorum is met, the **Room Session** becomes *Active* and stays Active until all occupants check out or staff end the session.
- **Noise Profiles:** Staff can create, rename, edit, delete, and activate named **Noise Profiles** (e.g., *Quiet Study*, *Group Discussion*, *Classroom Exhibit*) storing a `peakToPeak` / `dB` threshold and persistence duration. The ESP32 pulls the active profile + room policy automatically in the `POST /api/telemetry` response (~2s sync).
- **Customizable Strikes:** Staff configure **Max Strikes** (`1–5`, default `3`) and **Strike Cooldown** (`5–30s`, default `10s`), and can manually `+1`, `-1`, or clear/unban individual students. Reaching Max Strikes triggers the final alarm, bans active occupants until cleared, and auto-ends the session.
- **Auth & Privacy:** Primary **Firebase Auth (Google Sign-In)** with toggleable `@umindanao.edu.ph` restriction + **Staff Invite Code** for Librarian accounts, backed by a **Local Offline Fallback Login** so classroom exhibits never stall without mobile data. Public and student views mask RFID UIDs (`****C98B`) and hide other occupants' names.

## Aesthetic & Environment Direction
- **Environment:** Exhibited in a **bright classroom** alongside other student projects on a laptop/projector.
- **Visual World:** **UM Institutional Light Operational UI** — crisp warm-white canvas (`#F8F7F4`), clean elevated white cards with subtle warm borders (`#E5E2DC`), deep **UM Maroon** (`#7A1315`) primary identity, **UM Gold** (`#C8961E`) accents, and unmistakable semantic states (Emerald Quiet, Amber Moderate/Pending, Crimson Loud/Banned). High contrast, generous scanability, zero neon/dark-mode washout.

## Technical Constraints
- **Backend:** Node.js + Express + Server-Sent Events (`/api/stream`) + `server/db.json` (zero external DB dependency; 100% local exhibit reliability).
- **Frontend:** Vanilla HTML/CSS/JS (no build step; easy to inspect and explain to professors).
- **Networking:** Mobile Hotspot connecting laptop + ESP32, with ESP32 SoftAP (`UM-Library-Monitor` / `192.168.4.1`) as zero-Wi-Fi backup.
