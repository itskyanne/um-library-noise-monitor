/*
 * ======================================================================================
 * University of Mindanao - IT 10: Internet of Things
 * Project: Smart Library Collaboration Room Noise Monitor & Access Control System
 * 
 * Hardware Connections:
 *   - ESP32 DevKit V1 (30-Pin, CP2102)
 *   - MAX4466 Electret Microphone: OUT -> GPIO 34 (ADC1, Wi-Fi safe), VCC -> 3.3V, GND -> GND
 *   - Green LED: Anode -> GPIO 16 (RX2), Cathode -> 220 Ohm -> GND
 *   - Red LED:   Anode -> GPIO 17 (TX2), Cathode -> 220 Ohm -> GND
 *   - Passive Buzzer: I/O -> GPIO 4, VCC -> 3.3V, GND -> GND
 *   - RC522 RFID Reader (SPI):
 *       SDA (SS) -> GPIO 5
 *       SCK      -> GPIO 18
 *       MOSI     -> GPIO 23
 *       MISO     -> GPIO 19
 *       RST      -> GPIO 22
 *       3.3V     -> 3.3V ONLY
 *       GND      -> GND
 *   - 16x2 I2C LCD Display (PCF8574 Backpack):
 *       GND      -> GND
 *       VCC      -> VIN (5V)
 *       SDA      -> GPIO 21
 *       SCL      -> GPIO 25 (Custom SCL pin to avoid conflict with RFID RST on GPIO 22)
 * 
 * Dual Communication Architecture:
 *   1. Cloud/Backend Integration: Posts live telemetry & RFID events to Node.js server.
 *   2. Standalone Fallback: Maintains embedded hotspot (192.168.4.1) & local card storage
 *      if Wi-Fi or backend server is unavailable.
 * ======================================================================================
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <WebServer.h>
#include <HTTPClient.h>
#include <SPI.h>
#include <MFRC522.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <math.h>

// ================= USER WI-FI & BACKEND SETTINGS =================
// Configured with your Wi-Fi credentials:
const char* WIFI_SSID          = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD      = "YOUR_WIFI_PASSWORD";

// Deployed Production Backend URL on Vercel (HTTPS + Cloud Firestore)
// Works from ANY Wi-Fi or phone hotspot — no local laptop IP needed!
const char* BACKEND_SERVER_URL = "https://um-library-noise-monitor.vercel.app";

// Standalone Direct Hotspot Settings (Exhibit Mode Fallback)
const char* AP_SSID            = "UM-Library-Monitor";
const char* AP_PASSWORD        = "12345678";

WebServer server(80);

// ================= I2C LCD SETTINGS =================
// Change 0x27 to 0x3F if your I2C scanner detected 0x3F
#define LCD_ADDR  0x27
#define LCD_SDA   21
#define LCD_SCL   25
LiquidCrystal_I2C lcd(LCD_ADDR, 16, 2);

unsigned long lcdMessageUntil = 0;  // Holds temporary alerts (Check-in, Strike, etc.)
unsigned long lastLcdRefresh  = 0;  // Controls 500ms refresh rate to prevent flicker

// ================= HARDWARE PINS =================
#define SS_PIN    5
#define RST_PIN   22
MFRC522 mfrc522(SS_PIN, RST_PIN);

const int MIC_PIN    = 34; // ADC1 channel (safe when Wi-Fi is active)
const int LED_GREEN  = 16; // Quiet Indicator
const int LED_RED    = 17; // Noise Alert Indicator
const int BUZZER_PIN = 4;  // Passive buzzer

// ================= SAMPLING & ACOUSTIC THRESHOLDS =================
// All policy & threshold values below auto-sync from Node.js backend every 2 seconds!
const int SAMPLE_WINDOW_MS = 50;
int noiseThreshold         = 950;   // Synced from active Noise Profile (rawThreshold)
float thresholdDb          = 75.0;  // Synced from active Noise Profile (dB limit)
int sustainedCount         = 20;    // Synced from active Noise Profile (20 x 50ms = 1.0s)
int minQuorum              = 3;    // Synced from Room Policy (1=Testing, 3=Standard, 4=Large)
int maxStrikes             = 3;    // Synced from Room Policy (1..5)
int strikeCooldownSec      = 10;   // Synced from Room Policy (5..30s)

// FreeRTOS Dual-Core Sync (Core 0 = Background HTTPS Telemetry, Core 1 = Fast RFID + Mic + LCD)
SemaphoreHandle_t httpsMutex         = NULL;
volatile bool rfidTapInProgress      = false;
volatile bool pendingProfileAlert    = false;
volatile bool pendingStrikeTelemetry = false;

String activeProfileName   = "Group Discussion";
bool hasInitialSync        = false;
String sessionStatus       = "available"; // "available", "pending", or "active"
bool pairingActive         = false;
String pairingTarget       = "";
unsigned long pairingExpiresAtMs = 0;

int loudCounter = 0;
unsigned int latestPeakToPeak = 0;
float latestDB = 0.0;
unsigned long alarmEndTime = 0;
unsigned long lastStrikeMillis = 0;
unsigned long lastTelemetryTime = 0;
unsigned long lastMicDebugTime = 0;
unsigned long lastWifiRetryTime = 0;
unsigned long backendOfflineUntil = 0; // Prevents repeated HTTP freezes when server is offline

// Local Fallback Occupancy State
const int MAX_ROOM_CAPACITY = 8;
String activeOccupants[MAX_ROOM_CAPACITY];
int currentOccupantCount = 0;

// Local Fallback Student Cards
const int MAX_STUDENT_RECORDS = 20;
String studentIDs[MAX_STUDENT_RECORDS];
int studentStrikes[MAX_STUDENT_RECORDS];
int localGroupStrikes = 0;

// ================= LCD HELPER FUNCTIONS =================

// Prints a string padded/trimmed to exactly 16 characters (prevents flicker & leftover text)
void lcdPrintLine(int row, String text) {
  if (text.length() > 16) {
    text = text.substring(0, 16);
  }
  while (text.length() < 16) {
    text += " ";
  }
  lcd.setCursor(0, row);
  lcd.print(text);
}

// Displays a temporary 2-line notification on the LCD for `durationMs` milliseconds
void showLcdMessage(String line1, String line2, unsigned long durationMs) {
  lcdPrintLine(0, line1);
  lcdPrintLine(1, line2);
  lcdMessageUntil = millis() + durationMs;
}

// Updates the normal idle/live status screen on the LCD
void updateLcdLiveScreen() {
  if (millis() < lcdMessageUntil) return; // Don't overwrite active notification

  if (pairingActive) {
    unsigned long nowMs = millis();
    if (pairingExpiresAtMs > 0 && nowMs >= pairingExpiresAtMs) {
      pairingActive = false;
      pairingExpiresAtMs = 0;
    } else {
      unsigned int remSec = (pairingExpiresAtMs > nowMs) ? (unsigned int)((pairingExpiresAtMs - nowMs + 999) / 1000) : 30;
      lcdPrintLine(0, "BIND CARD (" + String(remSec) + "s)");
      lcdPrintLine(1, pairingTarget.length() > 0 ? pairingTarget : "Waiting for ID..");
      return;
    }
  }

  bool currentlyLoud = (millis() < alarmEndTime);
  String line1 = currentlyLoud
    ? ("LOUD!  " + String(latestDB, 1) + " dB")
    : ("Noise: " + String(latestDB, 1) + " dB");

  String line2 = "";
  if (sessionStatus == "pending") {
    line2 = "Wait:" + String(currentOccupantCount) + "/" + String(minQuorum) + " Tap ID";
  } else if (sessionStatus == "available" && currentOccupantCount == 0) {
    line2 = "OPEN  Min:" + String(minQuorum) + " IDs";
  } else {
    line2 = "In:" + String(currentOccupantCount) + "  Strk:" + String(localGroupStrikes) + "/" + String(maxStrikes);
  }

  lcdPrintLine(0, line1);
  lcdPrintLine(1, line2);
}

// ================= STUDENT & OCCUPANCY HELPERS =================
String getStudentName(String cardUID) {
  return "Student (" + cardUID + ")";
}

int getStudentIndex(String cardUID) {
  for (int i = 0; i < MAX_STUDENT_RECORDS; i++) {
    if (studentIDs[i] == cardUID) return i;
    if (studentIDs[i] == "") {
      studentIDs[i] = cardUID;
      studentStrikes[i] = 0;
      return i;
    }
  }
  return 0;
}

int findOccupantIndex(String cardUID) {
  for (int i = 0; i < MAX_ROOM_CAPACITY; i++) {
    if (activeOccupants[i] == cardUID) return i;
  }
  return -1;
}

// ================= BUZZER MELODIES =================
void playChirpWelcome() {
  tone(BUZZER_PIN, 1000, 100);
  delay(120);
  tone(BUZZER_PIN, 1500, 150);
}

void playChirpGoodbye() {
  tone(BUZZER_PIN, 1500, 100);
  delay(120);
  tone(BUZZER_PIN, 1000, 150);
}

void playChirpPaired() {
  // Joyful 3-note ascending fanfare when a card is successfully bound to a student profile
  tone(BUZZER_PIN, 900, 100);
  delay(120);
  tone(BUZZER_PIN, 1300, 100);
  delay(120);
  tone(BUZZER_PIN, 1800, 250);
}

void playBuzzerDenied() {
  tone(BUZZER_PIN, 500, 500);
}

void playLoudWarning() {
  tone(BUZZER_PIN, 2000, 200);
  delay(250);
  tone(BUZZER_PIN, 1400, 300);
}

void playProfileChanged() {
  // Crisp 2-tone confirmation chime when Librarian activates or adjusts a Noise Profile
  tone(BUZZER_PIN, 1200, 90);
  delay(110);
  tone(BUZZER_PIN, 1700, 140);
}

// ================= JSON PARSING HELPER FOR BI-DIRECTIONAL SYNC =================
int extractJsonInt(const String &payload, const String &key, int fallback) {
  String pattern = "\"" + key + "\":";
  int idx = payload.indexOf(pattern);
  if (idx == -1) return fallback;
  return payload.substring(idx + pattern.length()).toInt();
}

String extractJsonString(const String &payload, const String &key, const String &fallback) {
  String pattern = "\"" + key + "\":\"";
  int idx = payload.indexOf(pattern);
  if (idx == -1) return fallback;
  int endIdx = payload.indexOf("\"", idx + pattern.length());
  if (endIdx == -1) return fallback;
  return payload.substring(idx + pattern.length(), endIdx);
}

bool extractJsonBool(const String &payload, const String &key, bool fallback) {
  String pattern = "\"" + key + "\":";
  int idx = payload.indexOf(pattern);
  if (idx == -1) return fallback;
  return payload.substring(idx + pattern.length()).startsWith("true");
}

// Applies the live Noise Profile + Room Policy returned by Node.js backend
void applyBackendSync(const String &payload) {
  if (payload.indexOf("\"rawThreshold\":") == -1) return;

  String prevProfile = activeProfileName;
  float prevDb = thresholdDb;

  int newThreshold = extractJsonInt(payload, "rawThreshold", noiseThreshold);
  if (newThreshold >= 50 && newThreshold <= 3900 && newThreshold != noiseThreshold) {
    noiseThreshold = newThreshold;
    Serial.print(">>> [SYNC] Noise Threshold updated to raw ");
    Serial.println(noiseThreshold);
  }

  int dbIdx = payload.indexOf("\"thresholdDb\":");
  if (dbIdx != -1) {
    float newDb = payload.substring(dbIdx + 14).toFloat();
    if (newDb >= 40.0 && newDb <= 100.0) thresholdDb = newDb;
  }

  String newProfile = extractJsonString(payload, "profileName", activeProfileName);
  if (newProfile.length() > 0) activeProfileName = newProfile;

  // Flag Core 1 to play Buzzer + show LCD notification safely on the I2C bus
  bool profileChanged = (activeProfileName != prevProfile) || (fabs(thresholdDb - prevDb) >= 0.4);
  if (hasInitialSync && profileChanged) {
    Serial.print(">>> [PROFILE UPDATED] ");
    Serial.print(activeProfileName);
    Serial.print(" | Limit: ");
    Serial.print(thresholdDb, 1);
    Serial.println(" dB");
    pendingProfileAlert = true;
  }
  hasInitialSync = true;

  int newSustained = extractJsonInt(payload, "sustainedCount", sustainedCount);
  if (newSustained >= 5 && newSustained <= 60) sustainedCount = newSustained;

  int newQuorum = extractJsonInt(payload, "minQuorum", minQuorum);
  if (newQuorum >= 1 && newQuorum <= 8) minQuorum = newQuorum;

  int newMaxStrikes = extractJsonInt(payload, "maxStrikes", maxStrikes);
  if (newMaxStrikes >= 1 && newMaxStrikes <= 5) maxStrikes = newMaxStrikes;

  int newCooldown = extractJsonInt(payload, "strikeCooldownSec", strikeCooldownSec);
  if (newCooldown >= 5 && newCooldown <= 30) strikeCooldownSec = newCooldown;

  currentOccupantCount = extractJsonInt(payload, "occupantsCount", currentOccupantCount);
  localGroupStrikes    = extractJsonInt(payload, "groupStrikes", localGroupStrikes);
  sessionStatus        = extractJsonString(payload, "sessionStatus", sessionStatus);
  bool srvPairing      = extractJsonBool(payload, "pairingActive", false);
  int srvRemainingSec  = extractJsonInt(payload, "pairingRemainingSec", 0);
  pairingTarget        = extractJsonString(payload, "pairingTarget", "");
  if (srvPairing && srvRemainingSec > 0) {
    pairingActive = true;
    pairingExpiresAtMs = millis() + (unsigned long)srvRemainingSec * 1000UL;
  } else {
    pairingActive = false;
    pairingExpiresAtMs = 0;
  }
}

// ================= HTTP BACKEND COMMUNICATION =================

// Send Tapped RFID Card to Backend API (Mutex-guarded against Core 0 telemetry)
bool sendCardTapToBackend(String cardUID, String &actionOut, String &studentNameOut, int &strikesOut, int &occupantsOut) {
  if (WiFi.status() != WL_CONNECTED) return false;
  if (millis() < backendOfflineUntil) return false; // Skip immediately if backend was just unreachable

  bool locked = (httpsMutex != NULL) && (xSemaphoreTake(httpsMutex, pdMS_TO_TICKS(5000)) == pdTRUE);
  if (httpsMutex != NULL && !locked) return false;

  WiFiClientSecure secureClient;
  secureClient.setInsecure(); // Allows clean HTTPS POST to Vercel without manual root-CA expiry

  HTTPClient http;
  String endpoint = String(BACKEND_SERVER_URL) + "/api/rfid/tap";
  http.begin(secureClient, endpoint);
  http.setConnectTimeout(6000);
  http.setTimeout(8000);
  http.addHeader("Content-Type", "application/json");

  String jsonBody = "{\"cardUid\":\"" + cardUID + "\"}";
  int httpCode = http.POST(jsonBody);

  if (httpCode <= 0) {
    Serial.print(">>> [RFID SYNC ERROR] HTTP ");
    Serial.print(httpCode);
    Serial.print(" (");
    Serial.print(http.errorToString(httpCode));
    Serial.println(")");
    backendOfflineUntil = millis() + 5000;
  }

  bool ok = false;
  if (httpCode == 200) {
    String payload = http.getString();
    actionOut      = extractJsonString(payload, "action", "");
    studentNameOut = extractJsonString(payload, "studentName", "");
    strikesOut     = extractJsonInt(payload, "strikes", 0);
    occupantsOut   = extractJsonInt(payload, "occupantsCount", currentOccupantCount);
    applyBackendSync(payload);
    ok = true;
  }

  http.end();
  if (locked) xSemaphoreGive(httpsMutex);
  return ok;
}

// Push Real-Time Telemetry to Backend API & pull updated Noise Profile + Room Policy
void sendTelemetryToBackend(bool strikeEvent = false) {
  if (WiFi.status() != WL_CONNECTED) return;
  if (!strikeEvent && (rfidTapInProgress || millis() < backendOfflineUntil)) return;

  bool locked = (httpsMutex != NULL) && (xSemaphoreTake(httpsMutex, pdMS_TO_TICKS(500)) == pdTRUE);
  if (httpsMutex != NULL && !locked) return; // Yield immediately if an RFID tap is using HTTPS

  WiFiClientSecure secureClient;
  secureClient.setInsecure();

  HTTPClient http;
  String endpoint = String(BACKEND_SERVER_URL) + "/api/telemetry";
  http.begin(secureClient, endpoint);
  http.setConnectTimeout(6000); // TLS handshake + Vercel cold start can take 3-5s
  http.setTimeout(8000);
  http.addHeader("Content-Type", "application/json");

  String noiseText = (latestDB >= thresholdDb || latestPeakToPeak > noiseThreshold)
    ? "Loud"
    : ((latestDB >= thresholdDb - 7.0) ? "Moderate" : "Quiet");

  String jsonBody = "{";
  jsonBody += "\"decibels\":" + String(latestDB, 1) + ",";
  jsonBody += "\"rawPeakToPeak\":" + String(latestPeakToPeak) + ",";
  jsonBody += "\"noiseLevel\":\"" + noiseText + "\",";
  jsonBody += "\"strikeEvent\":" + String(strikeEvent ? "true" : "false") + ",";
  jsonBody += "\"groupStrikes\":" + String(localGroupStrikes) + "}";

  int httpCode = http.POST(jsonBody);
  if (httpCode == 200) {
    String payload = http.getString();
    applyBackendSync(payload);
    Serial.println(">>> [CLOUD SYNC] Telemetry OK (HTTP 200)");
  } else {
    Serial.print(">>> [CLOUD SYNC ERROR] HTTP ");
    Serial.print(httpCode);
    Serial.print(" (");
    Serial.print(http.errorToString(httpCode));
    Serial.println(")");
    if (httpCode <= 0) {
      backendOfflineUntil = millis() + 5000; // Wait 5s before retrying
    }
  }
  http.end();
  if (locked) xSemaphoreGive(httpsMutex);
}

// Background FreeRTOS Task on Core 0: handles periodic HTTPS telemetry & Wi-Fi reconnect
// so Core 1 (RFID scanning, Mic sampling, LEDs, Buzzer, LCD) stays 100% instant & non-blocking!
void telemetryTask(void *pvParameters) {
  (void)pvParameters;
  unsigned long lastPeriodicPush = 0;

  for (;;) {
    // 1. Auto-Reconnect Wi-Fi every 15s if disconnected
    if (WiFi.status() != WL_CONNECTED && millis() - lastWifiRetryTime >= 15000) {
      lastWifiRetryTime = millis();
      Serial.print(">>> [WIFI] Reconnecting to ");
      Serial.println(WIFI_SSID);
      WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    }

    // 2. Immediate Strike Telemetry OR Periodic 5-Second Telemetry
    if (!rfidTapInProgress && WiFi.status() == WL_CONNECTED) {
      if (pendingStrikeTelemetry) {
        pendingStrikeTelemetry = false;
        sendTelemetryToBackend(true);
        lastPeriodicPush = millis();
      } else if (millis() - lastPeriodicPush >= 5000) {
        lastPeriodicPush = millis();
        sendTelemetryToBackend(false);
      }
    }

    vTaskDelay(pdMS_TO_TICKS(150)); // Yield cleanly to Core 0 Wi-Fi/IDLE tasks
  }
}

// ================= EMBEDDED WEB DASHBOARD (OFFLINE FALLBACK) =================
const char DASHBOARD_HTML[] PROGMEM = R"rawliteral(
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>UM Library | Direct Edge Monitor</title>
  <style>
    :root { --primary: #7a1315; --bg: #0f172a; --card: #1e293b; --text: #f8fafc; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--text); margin: 0; padding: 15px; }
    .container { max-width: 650px; margin: 0 auto; }
    .header { text-align: center; margin-bottom: 20px; border-bottom: 2px solid var(--primary); padding-bottom: 10px; }
    .header h1 { margin: 0; font-size: 20px; color: #fca5a5; }
    .header p { margin: 4px 0 0 0; font-size: 13px; color: #94a3b8; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 12px; }
    .card { background: var(--card); border-radius: 8px; padding: 15px; text-align: center; border: 1px solid #334155; }
    .card-title { font-size: 12px; color: #94a3b8; text-transform: uppercase; font-weight: bold; margin-bottom: 5px; }
    .val { font-size: 26px; font-weight: bold; }
    .status-badge { display: inline-block; padding: 4px 12px; border-radius: 20px; font-weight: bold; font-size: 14px; margin-top: 5px; }
    .badge-quiet { background: #064e3b; color: #6ee7b7; }
    .badge-loud { background: #7f1d1d; color: #fca5a5; animation: blink 1s infinite; }
    @keyframes blink { 50% { opacity: 0.5; } }
    .list-item { display: flex; justify-content: space-between; padding: 8px 12px; background: #334155; margin-bottom: 6px; border-radius: 6px; font-size: 13px; }
    .btn { background: var(--primary); color: white; border: none; padding: 10px 18px; border-radius: 6px; font-weight: bold; cursor: pointer; width: 100%; margin-top: 15px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>University of Mindanao &middot; Room 1 Edge</h1>
      <p>Direct Hotspot Fallback Monitor (192.168.4.1)</p>
    </div>
    <div class="grid">
      <div class="card">
        <div class="card-title">Live Noise Level</div>
        <div class="val" id="db-val">-- dB</div>
        <div id="noise-status" class="status-badge badge-quiet">QUIET</div>
      </div>
      <div class="card">
        <div class="card-title">Room Occupancy</div>
        <div class="val" id="occ-val">0 / 8</div>
        <div style="font-size:12px; color:#94a3b8; margin-top:5px;">Students Inside</div>
      </div>
    </div>
    <div class="card" style="text-align: left;">
      <div class="card-title" style="margin-bottom: 10px;">Active Occupants & Strikes</div>
      <div id="students-list"><div style="color: #64748b; font-size: 13px;">No occupants inside room.</div></div>
      <button class="btn" onclick="resetRoom()">Reset Room Strikes</button>
    </div>
  </div>
  <script>
    setInterval(() => {
      fetch('/api/data').then(r => r.json()).then(d => {
        document.getElementById('db-val').innerText = d.db.toFixed(1) + ' dB';
        document.getElementById('occ-val').innerText = d.occupants + ' / ' + d.max;
        const b = document.getElementById('noise-status');
        if (d.isLoud) { b.innerText = 'TOO LOUD!'; b.className = 'status-badge badge-loud'; }
        else { b.innerText = 'QUIET'; b.className = 'status-badge badge-quiet'; }
        const list = document.getElementById('students-list');
        if (d.students.length === 0) {
          list.innerHTML = '<div style="color: #64748b; font-size: 13px;">No occupants inside room.</div>';
        } else {
          list.innerHTML = d.students.map(s => 
            `<div class="list-item"><span>${s.name}</span><span style="color:#f87171;font-weight:bold;">${s.strikes}/3 Strikes</span></div>`
          ).join('');
        }
      });
    }, 500);
    function resetRoom() { fetch('/api/reset'); }
  </script>
</body>
</html>
)rawliteral";

void handleRoot()  { server.send(200, "text/html", DASHBOARD_HTML); }

void handleData() {
  bool currentlyLoud = (millis() < alarmEndTime);
  String json = "{";
  json += "\"occupants\":" + String(currentOccupantCount) + ",";
  json += "\"max\":" + String(MAX_ROOM_CAPACITY) + ",";
  json += "\"db\":" + String(latestDB, 1) + ",";
  json += "\"isLoud\":" + String(currentlyLoud ? "true" : "false") + ",";
  json += "\"students\":[";

  bool first = true;
  for (int i = 0; i < MAX_ROOM_CAPACITY; i++) {
    if (activeOccupants[i] != "") {
      if (!first) json += ",";
      int sIdx = getStudentIndex(activeOccupants[i]);
      json += "{\"name\":\"" + getStudentName(activeOccupants[i]) + "\",\"strikes\":" + String(studentStrikes[sIdx]) + "}";
      first = false;
    }
  }
  json += "]}";
  server.send(200, "application/json", json);
}

void handleReset() {
  for (int i = 0; i < MAX_ROOM_CAPACITY; i++) activeOccupants[i] = "";
  for (int i = 0; i < MAX_STUDENT_RECORDS; i++) studentStrikes[i] = 0;
  currentOccupantCount = 0;
  localGroupStrikes = 0;
  alarmEndTime = 0;
  lastStrikeMillis = 0;
  sessionStatus = "available";
  showLcdMessage("Room Reset!", "Strikes Cleared", 2000);
  server.send(200, "text/plain", "OK");
}

// ================= SETUP =================
void setup() {
  Serial.begin(115200);
  delay(1000);

    // Initialize I2C LCD on custom pins (SDA = 21, SCL = 25)
  // Note: lcd.init() internally calls Wire.begin() with default pins (21, 22),
  // so we call Wire.end() + Wire.begin(21, 25) + lcd.begin(16, 2) to keep SCL on GPIO 25!
  lcd.init();
  Wire.end();
  Wire.begin(LCD_SDA, LCD_SCL);

  // Quick I2C diagnostic check (prints in Serial Monitor at 115200 baud)
  Wire.beginTransmission(LCD_ADDR);
  if (Wire.endTransmission() == 0) {
    Serial.println(">>> [LCD] Found I2C LCD at 0x27!");
  } else {
    Serial.println(">>> [LCD WARNING] No I2C device at 0x27! Check SDA(D21), SCL(D25), or try 0x3F.");
  }

  lcd.begin(16, 2);
  lcd.backlight();
  lcd.clear();
  lcdPrintLine(0, "UM Library IoT");
  lcdPrintLine(1, "Booting up...");

  SPI.begin();
  mfrc522.PCD_Init();
  analogReadResolution(12);

  pinMode(LED_GREEN, OUTPUT);
  pinMode(LED_RED, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);

  for (int i = 0; i < MAX_ROOM_CAPACITY; i++) activeOccupants[i] = "";
  for (int i = 0; i < MAX_STUDENT_RECORDS; i++) studentIDs[i] = "";

  // 1. Dual Wi-Fi Mode (SoftAP + Station)
  WiFi.mode(WIFI_AP_STA);
  WiFi.setSleep(false); // Prevents Wi-Fi modem sleep latency

  // 2. Direct Hotspot for School / Exhibit Fallback
  WiFi.softAP(AP_SSID, AP_PASSWORD);
  Serial.println("\n=======================================================");
  Serial.println(" University of Mindanao - IoT Library Noise Monitor");
  Serial.print(">>> Direct Standalone Hotspot: ");
  Serial.println(AP_SSID);
  Serial.print(">>> Direct Fallback URL: http://");
  Serial.println(WiFi.softAPIP());
  Serial.println("=======================================================");

  // 3. Connect to Local Network Wi-Fi (for Node.js Backend sync)
  lcdPrintLine(1, "Connecting WiFi");
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to local Wi-Fi: ");
  Serial.println(WIFI_SSID);

  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 20) {
    delay(500);
    Serial.print(".");
    attempts++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n>>> Wi-Fi Connected!");
    Serial.print(">>> ESP32 IP Address: ");
    Serial.println(WiFi.localIP());
    Serial.print(">>> Synced with Backend: ");
    Serial.println(BACKEND_SERVER_URL);
    showLcdMessage("WiFi Connected!", "Room 1 Ready", 2000);
  } else {
    Serial.println("\n>>> Wi-Fi not found. Running in Standalone Hotspot mode.");
    showLcdMessage("Hotspot Mode!", "192.168.4.1", 2000);
  }

  // 4. Start Embedded Server
  server.on("/", handleRoot);
  server.on("/api/data", handleData);
  server.on("/api/reset", handleReset);
  server.begin();

  // 5. Launch Background HTTPS Telemetry Task on Core 0 (keeps Core 1 RFID & Mic instant)
  httpsMutex = xSemaphoreCreateMutex();
  xTaskCreatePinnedToCore(
    telemetryTask,   // Task function
    "TelemetryTask", // Name
    8192,            // Stack size (8 KB for WiFiClientSecure TLS)
    NULL,            // Parameter
    1,               // Priority
    NULL,            // Task handle
    0                // Pin to Core 0 (loop() runs on Core 1)
  );

  // Startup indication
  digitalWrite(LED_GREEN, HIGH);
  digitalWrite(LED_RED, HIGH);
  playChirpWelcome();
  delay(400);
  digitalWrite(LED_GREEN, HIGH);
  digitalWrite(LED_RED, LOW);
}

// ================= MAIN LOOP (CORE 1: FAST RFID, MIC, LED, BUZZER, LCD) =================
void loop() {
  server.handleClient();

  // Safe Core 1 handling for Noise Profile updates received from Core 0
  if (pendingProfileAlert) {
    pendingProfileAlert = false;
    showLcdMessage(activeProfileName, "Limit: " + String(thresholdDb, 1) + " dB", 3000);
    playProfileChanged();
  }

  // -------------------------------------------------------------
  // 1. RFID Card Scan & Access Control (< 50ms Instant Local Feedback)
  // -------------------------------------------------------------
  if (mfrc522.PICC_IsNewCardPresent() && mfrc522.PICC_ReadCardSerial()) {
    rfidTapInProgress = true;

    // Instant < 50ms tactile confirmation BEFORE HTTPS network round-trip
    tone(BUZZER_PIN, 1800, 40);
    showLcdMessage("Reading Card...", "Please wait...", 4000);

    String cardUID = "";
    for (byte i = 0; i < mfrc522.uid.size; i++) {
      cardUID += String(mfrc522.uid.uidByte[i] < 0x10 ? "0" : "");
      cardUID += String(mfrc522.uid.uidByte[i], HEX);
    }
    cardUID.toUpperCase();

    Serial.print("\n[RFID TAP] Card UID: ");
    Serial.println(cardUID);

    String action = "";
    String studentName = "";
    int strikes = 0;
    int backendOccupants = currentOccupantCount;

    // Try communicating with Node.js Backend API
    bool backendSuccess = sendCardTapToBackend(cardUID, action, studentName, strikes, backendOccupants);
    rfidTapInProgress = false;

    if (backendSuccess) {
      Serial.print(">>> Backend Action: ");
      Serial.println(action);

      if (action == "PAIRED") {
        // Successful physical card binding!
        Serial.print(">>> [CARD BOUND] Paired to: ");
        Serial.println(studentName);
        showLcdMessage("Card Paired!", studentName, 3000);
        digitalWrite(LED_GREEN, HIGH);
        digitalWrite(LED_RED, HIGH);
        playChirpPaired();
        delay(600);
        digitalWrite(LED_RED, LOW);
      } else if (action == "CHECKIN") {
        currentOccupantCount = backendOccupants;
        Serial.print(">>> [CHECK-IN] Welcome, ");
        Serial.println(studentName);
        if (sessionStatus == "pending") {
          showLcdMessage("Wait Group " + String(currentOccupantCount) + "/" + String(minQuorum), studentName, 2500);
        } else {
          showLcdMessage("Session Active!", studentName, 2500);
        }
        digitalWrite(LED_GREEN, HIGH);
        digitalWrite(LED_RED, LOW);
        playChirpWelcome();
      } else if (action == "CHECKOUT") {
        currentOccupantCount = backendOccupants;
        Serial.print(">>> [CHECK-OUT] Goodbye, ");
        Serial.println(studentName);
        showLcdMessage("Goodbye!", studentName, 2500);
        digitalWrite(LED_GREEN, LOW);
        playChirpGoodbye();
        delay(200);
        digitalWrite(LED_GREEN, HIGH);
      } else { // DENIED or BANNED
        Serial.print(">>> [ACCESS DENIED] ");
        Serial.println(studentName != "" ? studentName : "Unregistered Card");
        showLcdMessage("ACCESS DENIED!", studentName != "" ? "Account Banned" : "Unregistered ID", 2500);
        digitalWrite(LED_GREEN, LOW);
        for (int b = 0; b < 3; b++) {
          digitalWrite(LED_RED, HIGH);
          delay(100);
          digitalWrite(LED_RED, LOW);
          delay(100);
        }
        playBuzzerDenied();
        digitalWrite(LED_GREEN, HIGH);
      }
    } else {
      // Offline Local Fallback
      int studentIdx = getStudentIndex(cardUID);
      int occupantIdx = findOccupantIndex(cardUID);
      studentName = getStudentName(cardUID);

      if (occupantIdx != -1) {
        activeOccupants[occupantIdx] = "";
        currentOccupantCount--;
        if (currentOccupantCount <= 0) {
          currentOccupantCount = 0;
          sessionStatus = "available";
          localGroupStrikes = 0;
        }
        Serial.print(">>> [LOCAL CHECKOUT] Goodbye, ");
        Serial.println(studentName);
        showLcdMessage("Goodbye!", studentName, 2500);
        playChirpGoodbye();
      } else if (studentStrikes[studentIdx] >= maxStrikes) {
        Serial.print(">>> [LOCAL DENIED] Banned: ");
        Serial.println(studentName);
        showLcdMessage("ACCESS DENIED!", "Max Strikes Ban", 2500);
        playBuzzerDenied();
      } else if (currentOccupantCount >= MAX_ROOM_CAPACITY) {
        Serial.println(">>> [LOCAL DENIED] Room Full!");
        showLcdMessage("ROOM FULL!", "Max 8 Students", 2500);
        playBuzzerDenied();
      } else {
        for (int i = 0; i < MAX_ROOM_CAPACITY; i++) {
          if (activeOccupants[i] == "") {
            activeOccupants[i] = cardUID;
            break;
          }
        }
        currentOccupantCount++;
        if (sessionStatus != "active") {
          sessionStatus = (currentOccupantCount >= minQuorum) ? "active" : "pending";
        }
        Serial.print(">>> [LOCAL CHECKIN] Welcome, ");
        Serial.println(studentName);
        if (sessionStatus == "pending") {
          showLcdMessage("Wait Group " + String(currentOccupantCount) + "/" + String(minQuorum), studentName, 2500);
        } else {
          showLcdMessage("Session Active!", studentName, 2500);
        }
        playChirpWelcome();
      }
    }

    mfrc522.PICC_HaltA();
    mfrc522.PCD_StopCrypto1();
    delay(250); // Snappy debounce for consecutive 3-4 student group taps
  }

  // -------------------------------------------------------------
  // 2. Microphone Sound Sampling (ADC1, GPIO 34)
  // -------------------------------------------------------------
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

  // Print live mic level once per second in Serial Monitor for easy calibration/debugging
  if (millis() - lastMicDebugTime >= 1000) {
    lastMicDebugTime = millis();
    Serial.print("[MIC] PeakToPeak: ");
    Serial.print(latestPeakToPeak);
    Serial.print(" / ");
    Serial.print(noiseThreshold);
    Serial.print(" | dB: ");
    Serial.print(latestDB, 1);
    Serial.print(" | LoudCnt: ");
    Serial.print(loudCounter);
    Serial.print("/");
    Serial.print(sustainedCount);
    Serial.print(" | Session: ");
    Serial.println(sessionStatus);
  }

  // -------------------------------------------------------------
  // 3. Noise Tracking against Threshold (matches website dB limit)
  // -------------------------------------------------------------
  if (latestDB >= thresholdDb || latestPeakToPeak > noiseThreshold) {
    loudCounter++;
  } else {
    if (loudCounter > 0) loudCounter--;
  }

  // -------------------------------------------------------------
  // 4. Noise Alert (Always Beep + Red LED) & Strike Logic (Active Session Only)
  // -------------------------------------------------------------
  unsigned long cooldownMs = (unsigned long)strikeCooldownSec * 1000UL;
  bool cooldownReady = (lastStrikeMillis == 0) || (millis() - lastStrikeMillis >= cooldownMs);
  int triggerCount = 2; // 2 x 50ms (~0.1s) so ESP32 beeps & shows TOO LOUD in sync with the website!

  if (loudCounter >= triggerCount) {
    if (sessionStatus == "active" && cooldownReady) {
      alarmEndTime = millis() + 3000;
      lastStrikeMillis = millis();
      digitalWrite(LED_GREEN, LOW);
      digitalWrite(LED_RED, HIGH);

      localGroupStrikes = min(maxStrikes, localGroupStrikes + 1);
      Serial.print("\n>>> [NOISE VIOLATION] Room Volume Exceeded! Strike: ");
      Serial.print(localGroupStrikes);
      Serial.print("/");
      Serial.println(maxStrikes);

      if (localGroupStrikes >= maxStrikes) {
        showLcdMessage("SESSION ENDED!", "Max Strikes Hit", 4000);
      } else {
        showLcdMessage("!! TOO LOUD !!", "Strike " + String(localGroupStrikes) + "/" + String(maxStrikes) + "!", 3000);
      }

      // Audio alarm
      playLoudWarning();

      // Flag Core 0 to push immediate strike event to backend without blocking Core 1
      pendingStrikeTelemetry = true;
    } else if (sessionStatus != "active" && millis() >= alarmEndTime) {
      // Room is empty / waiting for quorum: still alert with Red LED + LCD + Buzzer (no strike issued)
      alarmEndTime = millis() + 3000;
      digitalWrite(LED_GREEN, LOW);
      digitalWrite(LED_RED, HIGH);
      Serial.print("\n>>> [NOISE WARNING] ");
      Serial.print(latestDB, 1);
      Serial.print(" dB >= ");
      Serial.print(thresholdDb, 1);
      Serial.println(" dB (No active session -> warning beep only)");
      showLcdMessage("!! TOO LOUD !!", String(latestDB, 1) + "dB > " + String(thresholdDb, 1) + "dB", 2500);
      playLoudWarning();
    }
    loudCounter = 0;
  } else {
    if (millis() >= alarmEndTime) {
      digitalWrite(LED_GREEN, HIGH);
      digitalWrite(LED_RED, LOW);
    }
  }

  // -------------------------------------------------------------
  // 5. Refresh LCD Live Screen (Every 500ms)
  // -------------------------------------------------------------
  if (millis() - lastLcdRefresh >= 500) {
    lastLcdRefresh = millis();
    updateLcdLiveScreen();
  }

  delay(10);
}