# Code Snippets for Final Project Documentation
**Course:** IT 10 — Internet of Things  
**Project:** University of Mindanao Smart Library Collaboration Room Noise Monitor & Access Control System  
**Live Deployment:** `https://um-library-noise-monitor.vercel.app`  
**Tech Stack:** ESP32 DevKit V1 (C++/Arduino), Node.js + Express (Vercel Serverless), Firebase Cloud Firestore, Firebase Authentication (Google Sign-In), Vanilla HTML/CSS/JS

---

## Hardware Pinout Reference (ESP32 DevKit V1 — 30-Pin)

| Module | Module Pin | ESP32 / Breadboard Pin | Voltage / Notes |
| :--- | :--- | :--- | :--- |
| **MAX4466 Microphone** | `VCC` / `GND` | `3.3V` / `GND` | **3.3V ONLY** |
| | `OUT` | `GPIO 34` (`D34`) | ADC1 channel (Wi-Fi safe) |
| **16x2 I2C LCD (PCF8574)** | `VCC` / `GND` | `VIN` (`5V`) / `GND` | **5V** for full display contrast |
| | `SDA` | `GPIO 21` (`D21`) | I2C Data |
| | `SCL` | `GPIO 25` (`D25`) | Custom SCL (avoids conflict with RFID `RST` on GPIO 22) |
| **Green LED (Quiet)** | Anode (`+`) / Cathode (`-`) | `GPIO 16` (`RX2`) → 220 Ω → `GND` | Active during quiet operation |
| **Red LED (Noise Alert)** | Anode (`+`) / Cathode (`-`) | `GPIO 17` (`TX2`) → 220 Ω → `GND` | Active during sustained violation |
| **Passive Buzzer** | `I/O` / `VCC` / `GND` | `GPIO 4` (`D4`) / `3.3V` / `GND` | Audible chimes & warning tones |
| **RC522 RFID Reader (SPI)** | `3.3V` / `GND` | `3.3V` / `GND` | **3.3V ONLY** (5V will damage module) |
| | `SDA (SS)` / `SCK` | `GPIO 5` (`D5`) / `GPIO 18` (`D18`) | SPI Chip Select & Clock |
| | `MOSI` / `MISO` / `RST` | `GPIO 23` / `GPIO 19` / `GPIO 22` | SPI Data & Reset |

---

## 1. ESP32 Hardware Pin Definitions, Custom I2C LCD & Dual Wi-Fi Setup
*Source: `Project/sketch_nov23a/sketch_nov23a.ino`*

Initializes the ESP32 peripherals, configures custom I2C pins (`SDA = 21`, `SCL = 25`) to prevent conflict with the RC522 RFID reset pin (`GPIO 22`), and boots into **Dual Wi-Fi Mode** (`WIFI_AP_STA`: Station mode to sync with Vercel + SoftAP hotspot `192.168.4.1` as zero-internet exhibit fallback).

```cpp
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <WebServer.h>
#include <HTTPClient.h>
#include <SPI.h>
#include <MFRC522.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <math.h>

// Wi-Fi & Deployed Cloud Backend (Vercel + Cloud Firestore)
const char* WIFI_SSID          = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD      = "YOUR_WIFI_PASSWORD";
const char* BACKEND_SERVER_URL = "https://um-library-noise-monitor.vercel.app";

// Standalone Exhibit Fallback Hotspot
const char* AP_SSID            = "UM-Library-Monitor";
const char* AP_PASSWORD        = "12345678";

// I2C LCD (Custom SCL on GPIO 25 to avoid RFID RST conflict on GPIO 22)
#define LCD_ADDR  0x27
#define LCD_SDA   21
#define LCD_SCL   25
LiquidCrystal_I2C lcd(LCD_ADDR, 16, 2);

// Hardware Pins
#define SS_PIN    5
#define RST_PIN   22
MFRC522 mfrc522(SS_PIN, RST_PIN);

const int MIC_PIN    = 34; // ADC1 (Wi-Fi safe analog input)
const int LED_GREEN  = 16; // Quiet indicator
const int LED_RED    = 17; // Noise violation indicator
const int BUZZER_PIN = 4;  // Passive buzzer

// Policy & Threshold Parameters (Auto-synced from Cloud Backend every 2s)
const int SAMPLE_WINDOW_MS = 50;
int noiseThreshold         = 950;  // Synced from active Noise Profile
int sustainedCount         = 20;   // 20 x 50ms = 1.0s persistence window
int minQuorum              = 3;    // 1 = Testing, 3 = Standard, 4 = Large Group
int maxStrikes             = 3;    // Customizable 1..5
int strikeCooldownSec      = 10;   // Fair cooldown between strikes

void setup() {
  Serial.begin(115200);
  delay(1000);

  // Re-bind I2C to custom pins (SDA = 21, SCL = 25) after lcd.init()
  lcd.init();
  Wire.end();
  Wire.begin(LCD_SDA, LCD_SCL);
  lcd.begin(16, 2);
  lcd.backlight();
  lcd.clear();

  SPI.begin();
  mfrc522.PCD_Init();
  analogReadResolution(12); // 12-bit ADC (0..4095)

  pinMode(LED_GREEN, OUTPUT);
  pinMode(LED_RED, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);

  // Dual Wi-Fi Mode: Standalone Hotspot + Station Mode
  WiFi.mode(WIFI_AP_STA);
  WiFi.setSleep(false);
  WiFi.softAP(AP_SSID, AP_PASSWORD);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
}
```

---

## 2. ESP32 Acoustic Sampling, Persistence Window & Strike Enforcement
*Source: `Project/sketch_nov23a/sketch_nov23a.ino`*

Samples the **MAX4466** microphone over 50 ms windows to compute peak-to-peak amplitude and estimated decibels (dB). To prevent false alarms from brief sounds (e.g., a cough or dropped pen), sound must remain above `noiseThreshold` for the full **Persistence Window** (`sustainedCount`) while a **Room Session** is `active` and outside the **Strike Cooldown**.

```cpp
// 1. Sample MAX4466 microphone over a 50ms window
unsigned long startMillis = millis();
unsigned int signalMax = 0;
unsigned int signalMin = 4095;

while (millis() - startMillis < SAMPLE_WINDOW_MS) {
  int sample = analogRead(MIC_PIN);
  if (sample < 4095) {
    if (sample > signalMax) signalMax = sample;
    if (sample < signalMin) signalMin = sample;
  }
}

latestPeakToPeak = signalMax - signalMin;
latestDB = 20.0 * log10(latestPeakToPeak > 10 ? latestPeakToPeak : 10) + 12.0;

// 2. Track sustained noise against active Noise Profile threshold
if (latestPeakToPeak > noiseThreshold) {
  loudCounter++;
} else if (loudCounter > 0) {
  loudCounter--;
}

// 3. Issue Strike only when Room Session is active & cooldown has elapsed
unsigned long cooldownMs = (unsigned long)strikeCooldownSec * 1000UL;
bool cooldownReady = (lastStrikeMillis == 0) || (millis() - lastStrikeMillis >= cooldownMs);

if (loudCounter >= sustainedCount) {
  if (sessionStatus == "active" && cooldownReady) {
    alarmEndTime = millis() + 3000;
    lastStrikeMillis = millis();
    digitalWrite(LED_GREEN, LOW);
    digitalWrite(LED_RED, HIGH);

    localGroupStrikes = min(maxStrikes, localGroupStrikes + 1);
    playLoudWarning();
    sendTelemetryToBackend(true); // Report violation & sync updated policy
  }
  loudCounter = 0;
} else if (millis() >= alarmEndTime) {
  digitalWrite(LED_GREEN, HIGH);
  digitalWrite(LED_RED, LOW);
}
```

---

## 3. ESP32 Bi-Directional HTTPS Telemetry & Remote Policy Sync
*Source: `Project/sketch_nov23a/sketch_nov23a.ino`*

Every 2 seconds, the ESP32 posts live acoustic telemetry over HTTPS (`WiFiClientSecure`) to the deployed Vercel backend and parses the JSON response (`applyBackendSync`) to pull updated **Noise Profile** thresholds, **Minimum Quorum**, **Max Strikes**, and **Card Binding Mode** without re-uploading firmware.

```cpp
void sendTelemetryToBackend(bool strikeEvent = false) {
  if (WiFi.status() != WL_CONNECTED) return;
  if (!strikeEvent && millis() < backendOfflineUntil) return;

  WiFiClientSecure secureClient;
  secureClient.setInsecure();

  HTTPClient http;
  String endpoint = String(BACKEND_SERVER_URL) + "/api/telemetry";
  http.begin(secureClient, endpoint);
  http.setConnectTimeout(2500);
  http.setTimeout(3000);
  http.addHeader("Content-Type", "application/json");

  String noiseText = (latestPeakToPeak > noiseThreshold)
    ? "Loud"
    : ((latestPeakToPeak > noiseThreshold * 0.7) ? "Moderate" : "Quiet");

  String jsonBody = "{";
  jsonBody += "\"decibels\":" + String(latestDB, 1) + ",";
  jsonBody += "\"rawPeakToPeak\":" + String(latestPeakToPeak) + ",";
  jsonBody += "\"noiseLevel\":\"" + noiseText + "\",";
  jsonBody += "\"strikeEvent\":" + String(strikeEvent ? "true" : "false") + ",";
  jsonBody += "\"groupStrikes\":" + String(localGroupStrikes) + "}";

  int httpCode = http.POST(jsonBody);
  if (httpCode == 200) {
    String payload = http.getString();
    applyBackendSync(payload); // Updates noiseThreshold, minQuorum, maxStrikes, pairingActive
  } else if (httpCode <= 0) {
    backendOfflineUntil = millis() + 15000; // Back off 15s to prevent blocking RFID/mic
  }
  http.end();
}
```

---

## 4. Node.js Backend — Bi-Directional Sync, Quorum Check-In & Customizable Strikes
*Source: `server/server.js`*

Processes live ESP32 telemetry, enforces customizable **Max Strikes** and **Strike Cooldown**, automatically ends the **Room Session** when Max Strikes is reached, and returns the active **Noise Profile** + **Room Policy** back to the ESP32.

```javascript
// Build bi-directional sync payload returned to ESP32 on every telemetry/tap call
function buildEsp32SyncPayload(db) {
  const room = db.roomState;
  const profile = dbHelper.getActiveProfile();
  return {
    rawThreshold: profile.rawThreshold,
    thresholdDb: profile.thresholdDb,
    sustainedCount: profile.sustainedCount,
    profileName: profile.name,
    minQuorum: room.policy.minQuorum,
    maxStrikes: room.policy.maxStrikes,
    strikeCooldownSec: room.policy.strikeCooldownSec,
    sessionStatus: room.sessionStatus,
    occupantsCount: room.activeOccupants.length,
    groupStrikes: room.groupStrikes,
    pairingActive: Boolean(room.pairingMode && room.pairingMode.active),
    pairingTarget: (room.pairingMode && room.pairingMode.targetStudentName) || ''
  };
}

// POST /api/telemetry — Receive live dB & strike events from ESP32
app.post('/api/telemetry', async (req, res) => {
  const { decibels, rawPeakToPeak, noiseLevel, strikeEvent } = req.body;
  const db = dbHelper.getDB();
  const room = db.roomState;
  const now = Date.now();

  room.esp32LastSeen = new Date(now).toISOString();
  if (decibels !== undefined) room.decibels = parseFloat(decibels);
  if (rawPeakToPeak !== undefined) room.rawPeakToPeak = parseInt(rawPeakToPeak, 10);
  if (noiseLevel) room.noiseLevel = noiseLevel;

  if (strikeEvent && room.sessionStatus === 'active') {
    const cooldownMs = (room.policy.strikeCooldownSec || 10) * 1000;
    const lastStrikeMs = room.lastStrikeAt ? new Date(room.lastStrikeAt).getTime() : 0;

    if (now - lastStrikeMs >= cooldownMs) {
      const maxStrikes = room.policy.maxStrikes || 3;
      room.groupStrikes = Math.min(maxStrikes, room.groupStrikes + 1);
      room.lastStrikeAt = new Date(now).toISOString();

      // Assign +1 Strike to all currently checked-in occupants
      room.activeOccupants.forEach(uid => {
        const student = dbHelper.findStudentByCard(uid);
        if (student) {
          student.strikes = Math.min(maxStrikes, student.strikes + 1);
          if (student.strikes >= maxStrikes) student.banned = true;
        }
      });

      if (room.groupStrikes >= maxStrikes) {
        endRoomSession(db, `Max strikes reached (${maxStrikes}/${maxStrikes})`);
      }
    }
  }

  await dbHelper.saveDB();
  res.json({ success: true, sync: buildEsp32SyncPayload(db) });
});
```

---

## 5. Cloud Firestore Database Adapter with Offline Local JSON Fallback
*Source: `server/db.js`*

Connects to **Firebase Cloud Firestore** (`library_system/room_1_state`) using `firebase-admin` in production on Vercel, while seamlessly falling back to local `db.json` during offline local testing.

```javascript
const { initializeApp, getApps, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

async function ensureFresh(force = false) {
  const fsDb = initFirestoreIfConfigured();
  if (!fsDb) {
    if (!dbCache) loadLocalDB();
    return dbCache;
  }

  if (!force && dbCache && (Date.now() - lastLoadedAt < CACHE_TTL_MS)) {
    return dbCache;
  }

  const docRef = fsDb.collection('library_system').doc('room_1_state');
  const snap = await docRef.get();
  if (snap.exists) {
    dbCache = ensureSchema(snap.data());
  } else {
    dbCache = ensureSchema({});
    await docRef.set(dbCache);
  }
  lastLoadedAt = Date.now();
  return dbCache;
}

async function saveDB() {
  const fsDb = initFirestoreIfConfigured();
  if (fsDb) {
    await fsDb.collection('library_system').doc('room_1_state').set(dbCache);
  } else {
    saveLocalDB();
  }
}
```

---

## 6. Firebase Google Sign-In Integration (Web Portal)
*Source: `server/public/firebase-config.js`*

Handles institutional Google Sign-In (`@umindanao.edu.ph` domain hint when Strict UM Mode is enabled) for both Student Profiles and the Librarian Web Dashboard.

```javascript
export async function signInWithGooglePopup(strictUmDomain = false) {
  const [{ initializeApp, getApps }, { getAuth, GoogleAuthProvider, signInWithPopup }] =
    await Promise.all([
      import("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js")
    ]);

  const app = getApps().length ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();

  if (strictUmDomain) {
    provider.setCustomParameters({ hd: "umindanao.edu.ph" });
  }

  const result = await signInWithPopup(auth, provider);
  return {
    email: result.user.email,
    name: result.user.displayName || result.user.email.split("@")[0],
    photoUrl: result.user.photoURL || null
  };
}
```
