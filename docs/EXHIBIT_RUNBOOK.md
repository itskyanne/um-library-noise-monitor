# Classroom Exhibit Runbook — UM Library Noise Monitor

## 1. Pre-Exhibit Network Setup (Mobile Hotspot — Most Reliable)
School Wi-Fi often blocks local ESP32-to-laptop traffic. Use a **phone or Windows Mobile Hotspot** instead:
1. Turn on your **Mobile Hotspot** (e.g., SSID `ExhibitNet`, Password `...`).
2. Connect your **laptop** to that hotspot.
3. Find your laptop's IPv4 address in PowerShell:
   ```powershell
   ipconfig
   ```
   Look for `IPv4 Address` under your Wi-Fi adapter (e.g., `192.168.43.105` or `172.20.10.3`).
4. In `Project/sketch_nov23a/sketch_nov23a.ino`, update lines 44–48:
   ```cpp
   const char* WIFI_SSID          = "YOUR_HOTSPOT_NAME";
   const char* WIFI_PASSWORD      = "YOUR_HOTSPOT_PASSWORD";
   const char* BACKEND_SERVER_URL = "http://YOUR_LAPTOP_IP:3000";
   ```
5. Upload the sketch to the ESP32 and confirm in Serial Monitor (`115200` baud):
   - `>>> [LCD] Found I2C LCD at 0x27!`
   - `>>> Wi-Fi Connected!`
6. Start the Node.js server on your laptop:
   ```powershell
   cd server
   node server.js
   ```
7. Open `http://localhost:3000` in your browser!
   - *(Zero-Wi-Fi Backup: If hotspot fails, connect your phone/laptop directly to the ESP32's built-in Wi-Fi `UM-Library-Monitor` / `12345678` and open `http://192.168.4.1`.)*

---

## 2. Optional: 2-Minute Firebase Google Sign-In Setup
Local Offline Login already works out of the box. To activate real **Continue with Google** popups:
1. Go to [Firebase Console](https://console.firebase.google.com) → **Add Project** (or pick an existing one).
2. Go to **Build → Authentication → Sign-in method → Google → Enable → Save**.
3. Go to **Project Settings → Your apps → Web (`</>`)** → Register app → copy the `firebaseConfig` object.
4. Paste those 6 keys into `server/public/firebase-config.js` (replacing the `PASTE_...` placeholders).
5. Under **Authentication → Settings → Authorized domains**, confirm `localhost` is listed.

---

## 3. Classroom Exhibit Demo Script (For Professors & Judges)
Before the judge arrives:
- Sign in as Librarian (`librarian@umindanao.edu.ph` / `admin123`, Staff Invite Code for new librarians: `UM-LIB-2026`).
- Click **Reset Demo Data** (top-right) so occupants, strikes, and logs start clean.
- Switch active **Noise Profile** to **Classroom Exhibit (84 dB)** or click **Auto-Calibrate (5s)** so neighboring groups don't trigger false alarms!

**4-Step Live Walkthrough (~3 minutes):**
1. **Quorum & Testing Mode:** Show **Minimum Quorum** set to `3 Students (Standard UM Group)` — tap 1 card and point out the LCD showing `Wait:1/3 Tap ID` (no strikes yet!). Then switch **Minimum Quorum** to `1 Student (Testing Mode)` or tap 2 more cards to show the **Room Session** turn **Active** live!
2. **Saved Noise Profiles & Bi-Directional Sync:** Adjust the threshold slider or switch to a custom saved preset — point out how the ESP32 updates within 2 seconds without re-uploading code!
3. **Fair Noise Strike & Customizable Limit:** Clap/speak loudly into the mic for ~1 second → Red LED lights up, buzzer warns, LCD shows `!! TOO LOUD !! Strike 1/3`, and the Librarian Dashboard + Student Profile update live via SSE. Show how you can customize **Max Strikes (`1–5`)** or manually `-1 / Clear` a strike.
4. **Student Profile & Privacy:** Open `http://localhost:3000` in a second tab as a Student (`w.paulino.553682@umindanao.edu.ph`) — highlight masked card UID (`****C98B`), personal strike history, and how other occupants' names are hidden for student privacy.
