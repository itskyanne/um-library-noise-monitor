import os
import subprocess

html_content = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>IoT Project Planning: Automatic Night Lamp (IoT-Enhanced)</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 18mm 20mm 18mm 20mm;
    }
    body {
      font-family: Arial, Helvetica, sans-serif;
      color: #000000;
      line-height: 1.4;
      font-size: 10pt;
      margin: 0;
      padding: 0;
    }
    .main-title {
      color: #1f4e79;
      font-size: 18pt;
      font-weight: bold;
      text-align: center;
      margin: 0 0 4px 0;
    }
    .sub-title {
      color: #595959;
      font-size: 11pt;
      text-align: center;
      margin: 0 0 16px 0;
    }
    .meta-line {
      display: flex;
      justify-content: space-between;
      font-size: 10pt;
      margin-bottom: 22px;
      color: #000000;
    }
    .meta-line-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 22px;
      font-size: 10pt;
    }
    .meta-line-table td {
      padding: 0;
    }
    h2.section-header {
      color: #1f4e79;
      font-size: 13pt;
      font-weight: bold;
      margin-top: 18px;
      margin-bottom: 8px;
    }
    p {
      margin: 5px 0 8px 0;
      font-size: 10pt;
      line-height: 1.45;
    }
    p strong {
      color: #000000;
    }
    
    /* Table Styling matching template */
    table.comp-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8px;
      font-size: 9pt;
      border: 1px solid #8ea9db;
    }
    table.comp-table th {
      background-color: #1f4e79;
      color: #ffffff;
      font-weight: bold;
      text-align: left;
      padding: 7px 9px;
      border: 1px solid #8ea9db;
    }
    table.comp-table td {
      padding: 7px 9px;
      border: 1px solid #d9d9d9;
      vertical-align: top;
      color: #000000;
      line-height: 1.35;
    }
    tr.cat-header td {
      background-color: #d9e1f2;
      font-weight: bold;
      color: #000000;
      padding: 5px 9px;
      border: 1px solid #8ea9db;
      font-size: 8.5pt;
      letter-spacing: 0.3px;
    }
    
    /* Threshold Table */
    table.thresh-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 10px;
      font-size: 9.5pt;
      border: 1px solid #8ea9db;
    }
    table.thresh-table th {
      background-color: #1f4e79;
      color: #ffffff;
      font-weight: bold;
      text-align: left;
      padding: 7px 10px;
      border: 1px solid #8ea9db;
    }
    table.thresh-table td {
      padding: 8px 10px;
      border: 1px solid #d9d9d9;
      vertical-align: middle;
      color: #000000;
    }
    tr.row-green td {
      background-color: #e2efda;
    }
    tr.row-yellow td {
      background-color: #fff2cc;
    }
    tr.row-red td {
      background-color: #fce4d6;
    }
    
    .page-break {
      page-break-before: always;
    }

    ol.num-list {
      margin: 8px 0 16px 0;
      padding-left: 20px;
    }
    ol.num-list li {
      margin-bottom: 8px;
      line-height: 1.45;
      font-size: 10pt;
    }
    ol.num-list li strong {
      color: #000000;
    }
    .note-text {
      font-style: italic;
      color: #333333;
      font-size: 9.5pt;
      margin-top: 14px;
      line-height: 1.4;
    }

    /* Diagram page container */
    .diagram-wrapper {
      width: 100%;
      margin-top: 10px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      background-color: #fafafa;
      padding: 10px;
      box-sizing: border-box;
    }
  </style>
</head>
<body>

  <!-- ==================== PAGE 1 ==================== -->
  <div class="main-title">IoT Project Planning: Automatic Night Lamp (IoT-Enhanced)</div>
  <div class="sub-title">Devices, Combined IPO + Flow Diagram, and System Logic</div>

  <table class="meta-line-table">
    <tr>
      <td style="text-align: left;">
        Group members / Section: <strong>Wacky Yuan Dwayne Paulino / IT 10</strong>
      </td>
      <td style="text-align: right;">
        Date: <strong>November 17, 2026</strong>
      </td>
    </tr>
  </table>

  <h2 class="section-header">1. Project Review</h2>
  <p><strong>Project:</strong> Smart Automatic Night Lamp (IoT-Enhanced) with Motion Detection</p>
  <p><strong>Problem:</strong> Hallway and bedroom lights frequently remain turned on throughout the entire night, wasting electricity. Conventional photo-switches cannot sense human presence, flicker during twilight, and provide no remote visibility or control for users.</p>
  <p><strong>Goal:</strong> Build an IoT device that continuously measures the ambient light level and human presence in the room. When the room is dark and motion is detected, the lamp automatically turns on, shows the status on an LCD, and sends real-time monitoring data over Wi-Fi.</p>

  <h2 class="section-header">2. List of Components and Their Purpose</h2>

  <table class="comp-table">
    <thead>
      <tr>
        <th style="width: 25%;">Device</th>
        <th style="width: 43%;">Purpose (what it does)</th>
        <th style="width: 32%;">Why it is necessary</th>
      </tr>
    </thead>
    <tbody>
      <!-- SENSORS -->
      <tr class="cat-header">
        <td colspan="3">SENSORS (INPUTS)</td>
      </tr>
      <tr>
        <td><strong>LDR light sensor module</strong><br>(GL5528 photoresistor + 10k&Omega; resistor)</td>
        <td>Detects surrounding ambient brightness and gives an analog voltage that drops as the room gets darker.</td>
        <td>It is the main input. Without it the system cannot measure whether the room is dark.</td>
      </tr>
      <tr>
        <td><strong>PIR motion sensor</strong><br>(HC-SR501)</td>
        <td>Detects human movement and presence through passive infrared body heat.</td>
        <td>Saves energy by ensuring the lamp only activates when someone is in the room during darkness.</td>
      </tr>
      <tr>
        <td><strong>Push button (optional)</strong></td>
        <td>Manual toggle switch / re-calibrates baseline light threshold.</td>
        <td>Allows the user to manually override the lamp on/off locally without using a smartphone.</td>
      </tr>

      <!-- PROCESSING -->
      <tr class="cat-header">
        <td colspan="3">PROCESSING UNIT</td>
      </tr>
      <tr>
        <td><strong>Arduino Uno + ESP8266</strong><br>(or ESP32 DevKit)</td>
        <td>Reads sensor values, checks thresholds with hysteresis, controls light and display, and handles Wi-Fi data.</td>
        <td>It is the brain of the system. It processes inputs, handles timing, and coordinates actuators and network communication.</td>
      </tr>

      <!-- ACTUATORS -->
      <tr class="cat-header">
        <td colspan="3">ACTUATORS (OUTPUTS)</td>
      </tr>
      <tr>
        <td><strong>White LED module</strong><br>(with 220 ohm resistor)</td>
        <td>Provides the night lamp illumination when dark and presence is detected.</td>
        <td>Gives the user the necessary illumination. The resistor protects the LED from too much current.</td>
      </tr>
      <tr>
        <td><strong>Active buzzer</strong></td>
        <td>Emits a brief beep during startup initialization or when light state changes.</td>
        <td>Provides audible feedback so the user knows the device has booted or connected.</td>
      </tr>
      <tr>
        <td><strong>16x2 LCD with I2C backpack</strong></td>
        <td>Shows real-time messages such as &quot;DAYLIGHT&quot;, &quot;STANDBY&quot;, or &quot;LAMP: ON&quot;.</td>
        <td>Gives a clear local visual status and displays current brightness level.</td>
      </tr>

      <!-- OTHER MODULES -->
      <tr class="cat-header">
        <td colspan="3">OTHER MODULES</td>
      </tr>
      <tr>
        <td><strong>Wi-Fi module</strong><br>(ESP8266 / built into ESP32)</td>
        <td>Sends status data (lux level, lamp state, run-time) to cloud platform (Blynk / ThingSpeak).</td>
        <td>Provides the IoT feature: remote monitoring, energy tracking, and phone app control.</td>
      </tr>
      <tr>
        <td><strong>Breadboard, jumper wires, 5V power supply</strong></td>
        <td>Connects and powers all components.</td>
        <td>Required to assemble and run the prototype safely.</td>
      </tr>
    </tbody>
  </table>

  <!-- ==================== PAGE 2: COMBINED IPO + FLOW DIAGRAM ==================== -->
  <div class="page-break"></div>

  <h2 class="section-header" style="margin-top: 0; margin-bottom: 12px;">3. Combined IPO + Flow Diagram</h2>

  <div class="diagram-wrapper">
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 920" width="100%" height="auto" style="font-family: Arial, Helvetica, sans-serif;">
      <defs>
        <marker id="arr" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#1f4e79" />
        </marker>
        <marker id="arr-dark" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#000000" />
        </marker>
      </defs>

      <!-- Outer Light Background -->
      <rect x="0" y="0" width="760" height="920" fill="#f8fafc" stroke="#d9e1f2" stroke-width="1.5" rx="6" />

      <!-- Column Headers (Dark Navy #1F4E79) -->
      <!-- Col 1: INPUTS -->
      <rect x="15" y="15" width="165" height="34" fill="#1f4e79" rx="3" />
      <text x="97" y="37" fill="#ffffff" font-weight="bold" font-size="12" text-anchor="middle">INPUTS (data)</text>

      <!-- Col 2: PROCESSING -->
      <rect x="195" y="15" width="370" height="34" fill="#1f4e79" rx="3" />
      <text x="380" y="37" fill="#ffffff" font-weight="bold" font-size="12" text-anchor="middle">PROCESSING (Arduino / ESP32 logic)</text>

      <!-- Col 3: OUTPUTS -->
      <rect x="580" y="15" width="165" height="34" fill="#1f4e79" rx="3" />
      <text x="662" y="37" fill="#ffffff" font-weight="bold" font-size="12" text-anchor="middle">OUTPUTS</text>

      <!-- ==================== COLUMN 1: INPUT BOXES ==================== -->
      <!-- Push Button Box -->
      <rect x="25" y="70" width="145" height="60" fill="#ebf3fb" stroke="#1f4e79" stroke-width="1.2" rx="4" />
      <text x="97" y="93" font-size="10" font-weight="bold" fill="#000000" text-anchor="middle">Push button</text>
      <text x="97" y="108" font-size="9" fill="#333333" text-anchor="middle">(optional manual</text>
      <text x="97" y="121" font-size="9" fill="#333333" text-anchor="middle">override / reset)</text>

      <!-- LDR Sensor Box -->
      <rect x="25" y="170" width="145" height="70" fill="#ebf3fb" stroke="#1f4e79" stroke-width="1.2" rx="4" />
      <text x="97" y="193" font-size="10" font-weight="bold" fill="#000000" text-anchor="middle">LDR sensor module</text>
      <text x="97" y="208" font-size="9" fill="#333333" text-anchor="middle">(photoresistor)</text>
      <text x="97" y="223" font-size="9" fill="#333333" text-anchor="middle">Light level (0-1023)</text>

      <!-- PIR Motion Sensor Box -->
      <rect x="25" y="270" width="145" height="70" fill="#ebf3fb" stroke="#1f4e79" stroke-width="1.2" rx="4" />
      <text x="97" y="293" font-size="10" font-weight="bold" fill="#000000" text-anchor="middle">PIR motion sensor</text>
      <text x="97" y="308" font-size="9" fill="#333333" text-anchor="middle">(HC-SR501)</text>
      <text x="97" y="323" font-size="9" fill="#333333" text-anchor="middle">Motion (HIGH/LOW)</text>

      <!-- ==================== COLUMN 2: PROCESSING FLOW ==================== -->
      <!-- START Node (Pill) -->
      <rect x="290" y="70" width="180" height="52" fill="#ffffff" stroke="#1f4e79" stroke-width="1.5" rx="14" />
      <text x="380" y="91" font-size="11" font-weight="bold" fill="#1f4e79" text-anchor="middle">START</text>
      <text x="380" y="106" font-size="8.5" fill="#333333" text-anchor="middle">Initialize pins, LCD,</text>
      <text x="380" y="117" font-size="8.5" fill="#333333" text-anchor="middle">Wi-Fi; set thresholds</text>

      <!-- Read Sensors Node -->
      <rect x="280" y="155" width="200" height="52" fill="#ffffff" stroke="#000000" stroke-width="1.2" rx="3" />
      <text x="380" y="177" font-size="9.5" font-weight="bold" fill="#000000" text-anchor="middle">Read light level (A0)</text>
      <text x="380" y="193" font-size="9" fill="#333333" text-anchor="middle">&amp; motion sensor (D2)</text>

      <!-- Diamond 1: Light Threshold -->
      <polygon points="380,240 480,285 380,330 280,285" fill="#fff2cc" stroke="#000000" stroke-width="1.2" />
      <text x="380" y="280" font-size="9.5" font-weight="bold" fill="#000000" text-anchor="middle">Light &lt; threshold</text>
      <text x="380" y="295" font-size="9.5" font-weight="bold" fill="#000000" text-anchor="middle">(400)? (Dark)</text>

      <!-- NO Branch 1: Status = DAYLIGHT (Lamp OFF) -->
      <rect x="495" y="260" width="125" height="50" fill="#e2efda" stroke="#385723" stroke-width="1.2" rx="3" />
      <text x="557" y="282" font-size="9" font-weight="bold" fill="#276a3c" text-anchor="middle">Status = DAYLIGHT</text>
      <text x="557" y="298" font-size="8.5" fill="#333333" text-anchor="middle">(Lamp stays OFF)</text>

      <!-- Node: Check Motion / Override -->
      <rect x="280" y="370" width="200" height="45" fill="#ffffff" stroke="#000000" stroke-width="1.2" rx="3" />
      <text x="380" y="390" font-size="9.5" font-weight="bold" fill="#000000" text-anchor="middle">Motion check &amp;</text>
      <text x="380" y="405" font-size="9" fill="#333333" text-anchor="middle">manual override</text>

      <!-- Diamond 2: Motion Detected? -->
      <polygon points="380,450 480,495 380,540 280,495" fill="#fff2cc" stroke="#000000" stroke-width="1.2" />
      <text x="380" y="490" font-size="9" font-weight="bold" fill="#000000" text-anchor="middle">Motion == HIGH</text>
      <text x="380" y="505" font-size="9" font-weight="bold" fill="#000000" text-anchor="middle">(or override ON)?</text>

      <!-- NO Branch 2: Status = STANDBY -->
      <rect x="495" y="470" width="125" height="50" fill="#fff2cc" stroke="#b2a100" stroke-width="1.2" rx="3" />
      <text x="557" y="492" font-size="9" font-weight="bold" fill="#8c6d00" text-anchor="middle">Status = STANDBY</text>
      <text x="557" y="508" font-size="8.5" fill="#333333" text-anchor="middle">(Dark, no motion)</text>

      <!-- YES Branch 2: Status = ACTIVE (LAMP ON) -->
      <rect x="290" y="575" width="180" height="50" fill="#f8cecc" stroke="#b85450" stroke-width="1.2" rx="3" />
      <text x="380" y="597" font-size="9.5" font-weight="bold" fill="#a82424" text-anchor="middle">Status = ACTIVE</text>
      <text x="380" y="613" font-size="9" font-weight="bold" fill="#a82424" text-anchor="middle">(NIGHT LAMP ON)</text>

      <!-- Send status to outputs Node -->
      <rect x="280" y="665" width="200" height="58" fill="#ffffff" stroke="#000000" stroke-width="1.2" rx="3" />
      <text x="380" y="687" font-size="9.5" font-weight="bold" fill="#000000" text-anchor="middle">Send status to outputs</text>
      <text x="380" y="702" font-size="8.5" fill="#333333" text-anchor="middle">(update LED, LCD,</text>
      <text x="380" y="714" font-size="8.5" fill="#333333" text-anchor="middle">buzzer, Wi-Fi)</text>

      <!-- ==================== COLUMN 3: OUTPUT BOXES ==================== -->
      <!-- LCD Box -->
      <rect x="590" y="490" width="145" height="55" fill="#ebf3fb" stroke="#1f4e79" stroke-width="1.2" rx="3" />
      <text x="662" y="511" font-size="9.5" font-weight="bold" fill="#1f4e79" text-anchor="middle">LCD 16x2</text>
      <text x="662" y="526" font-size="8.5" fill="#333333" text-anchor="middle">DAYLIGHT / STANDBY /</text>
      <text x="662" y="538" font-size="8.5" fill="#333333" text-anchor="middle">NIGHT: LAMP ON</text>

      <!-- White LED Box -->
      <rect x="590" y="570" width="145" height="52" fill="#ebf3fb" stroke="#1f4e79" stroke-width="1.2" rx="3" />
      <text x="662" y="591" font-size="9.5" font-weight="bold" fill="#1f4e79" text-anchor="middle">White LED Module</text>
      <text x="662" y="606" font-size="8.5" fill="#333333" text-anchor="middle">OFF = Day / Standby</text>
      <text x="662" y="617" font-size="8.5" fill="#333333" text-anchor="middle">ON = Night Active</text>

      <!-- Buzzer Box -->
      <rect x="590" y="650" width="145" height="52" fill="#fce4d6" stroke="#c00000" stroke-width="1.2" rx="3" />
      <text x="662" y="671" font-size="9.5" font-weight="bold" fill="#a82424" text-anchor="middle">Active Buzzer</text>
      <text x="662" y="686" font-size="8.5" fill="#333333" text-anchor="middle">Beeps briefly on boot /</text>
      <text x="662" y="697" font-size="8.5" fill="#333333" text-anchor="middle">mode change</text>

      <!-- Wi-Fi Alert Box -->
      <rect x="590" y="730" width="145" height="55" fill="#ebf3fb" stroke="#1f4e79" stroke-width="1.2" rx="3" />
      <text x="662" y="751" font-size="9.5" font-weight="bold" fill="#1f4e79" text-anchor="middle">Wi-Fi Telemetry</text>
      <text x="662" y="766" font-size="8.5" fill="#333333" text-anchor="middle">Blynk / ThingSpeak</text>
      <text x="662" y="778" font-size="8.5" fill="#333333" text-anchor="middle">(Lux, Status, Power)</text>

      <!-- ==================== FLOW ARROWS ==================== -->
      <!-- Inputs to START / Read -->
      <line x1="170" y1="96" x2="290" y2="96" stroke="#1f4e79" stroke-width="1.3" marker-end="url(#arr)" />
      <line x1="170" y1="180" x2="280" y2="180" stroke="#1f4e79" stroke-width="1.3" marker-end="url(#arr)" />
      <path d="M 170 305 L 225 305 L 225 195 L 280 195" fill="none" stroke="#1f4e79" stroke-width="1.3" marker-end="url(#arr)" />

      <!-- START to Read -->
      <line x1="380" y1="122" x2="380" y2="155" stroke="#000000" stroke-width="1.3" marker-end="url(#arr-dark)" />

      <!-- Read to Diamond 1 -->
      <line x1="380" y1="207" x2="380" y2="240" stroke="#000000" stroke-width="1.3" marker-end="url(#arr-dark)" />

      <!-- Diamond 1 NO to DAYLIGHT -->
      <line x1="480" y1="285" x2="495" y2="285" stroke="#000000" stroke-width="1.3" marker-end="url(#arr-dark)" />
      <text x="487" y="278" font-size="8.5" font-weight="bold" fill="#000000">NO</text>

      <!-- DAYLIGHT to Send Status -->
      <path d="M 620 285 L 635 285 L 635 694 L 480 694" fill="none" stroke="#000000" stroke-width="1.3" marker-end="url(#arr-dark)" />

      <!-- Diamond 1 YES to Motion Check -->
      <line x1="380" y1="330" x2="380" y2="370" stroke="#000000" stroke-width="1.3" marker-end="url(#arr-dark)" />
      <text x="388" y="348" font-size="8.5" font-weight="bold" fill="#000000">YES</text>

      <!-- Motion Check to Diamond 2 -->
      <line x1="380" y1="415" x2="380" y2="450" stroke="#000000" stroke-width="1.3" marker-end="url(#arr-dark)" />

      <!-- Diamond 2 NO to STANDBY -->
      <line x1="480" y1="495" x2="495" y2="495" stroke="#000000" stroke-width="1.3" marker-end="url(#arr-dark)" />
      <text x="487" y="488" font-size="8.5" font-weight="bold" fill="#000000">NO</text>

      <!-- STANDBY to Send Status -->
      <path d="M 620 495 L 630 495 L 630 685 L 480 685" fill="none" stroke="#000000" stroke-width="1.3" marker-end="url(#arr-dark)" />

      <!-- Diamond 2 YES to ACTIVE -->
      <line x1="380" y1="540" x2="380" y2="575" stroke="#000000" stroke-width="1.3" marker-end="url(#arr-dark)" />
      <text x="388" y="558" font-size="8.5" font-weight="bold" fill="#000000">YES</text>

      <!-- ACTIVE to Send Status -->
      <line x1="380" y1="625" x2="380" y2="665" stroke="#000000" stroke-width="1.3" marker-end="url(#arr-dark)" />

      <!-- Send Status to Outputs -->
      <path d="M 480 680 L 535 680 L 535 517 L 590 517" fill="none" stroke="#1f4e79" stroke-width="1.3" marker-end="url(#arr)" />
      <path d="M 480 694 L 545 694 L 545 596 L 590 596" fill="none" stroke="#1f4e79" stroke-width="1.3" marker-end="url(#arr)" />
      <line x1="480" y1="705" x2="590" y2="705" stroke="#1f4e79" stroke-width="1.3" marker-end="url(#arr)" />
      <path d="M 480 715 L 545 715 L 545 757 L 590 757" fill="none" stroke="#1f4e79" stroke-width="1.3" marker-end="url(#arr)" />

      <!-- ==================== LOOP BACK LINE ==================== -->
      <path d="M 380 723 L 380 840 L 97 840 L 97 340" fill="none" stroke="#1f4e79" stroke-width="1.5" marker-end="url(#arr)" />
      <text x="238" y="833" font-size="9" font-weight="bold" fill="#1f4e79" text-anchor="middle">LOOP BACK to inputs (repeat continuously)</text>
    </svg>
  </div>

  <!-- ==================== PAGE 3: EXPLANATION & THRESHOLD SUMMARY ==================== -->
  <div class="page-break"></div>

  <h2 class="section-header" style="margin-top: 0; margin-bottom: 12px;">4. Brief Explanation of the Logic and Decisions</h2>

  <ol class="num-list">
    <li>
      <strong>Input:</strong> The LDR photoresistor continuously measures ambient room illumination and sends an analog reading (0 to 1023 scale) to the microcontroller. The PIR sensor senses human thermal motion and outputs a digital signal (HIGH or LOW).
    </li>
    <li>
      <strong>Sampling:</strong> Every 500 milliseconds, the microcontroller takes several quick readings and computes a filtered average. This prevents temporary shadows or passing hand gestures from falsely triggering the system.
    </li>
    <li>
      <strong>Decision 1 (light threshold):</strong> Is the ambient light level below the darkness threshold (example value: <strong>400</strong>)? If <strong>NO</strong>, the room is sufficiently lit by daylight, so the state is set to <strong>DAYLIGHT</strong> (the lamp remains OFF, and the LCD displays &quot;DAYLIGHT&quot;).
    </li>
    <li>
      <strong>Decision 2 (motion &amp; occupancy):</strong> If <strong>YES</strong> (it is dark), the system evaluates whether human motion is detected (<code>PIR == HIGH</code>) or if a manual override is active. If NO motion is present, the state remains <strong>STANDBY</strong> to save energy. If YES, the status changes to <strong>ACTIVE (NIGHT LAMP ON)</strong>.
    </li>
    <li>
      <strong>Output:</strong> When the status is ACTIVE, the white LED turns on, the buzzer gives a short confirmation chirp, the 16x2 LCD shows &quot;NIGHT: LAMP ON&quot;, and real-time status and lux data are transmitted over Wi-Fi to the cloud dashboard.
    </li>
    <li>
      <strong>Loop:</strong> The program continuously loops back to the inputs and repeats. As soon as daylight returns (light level rises above the <strong>550</strong> hysteresis cutoff) or motion ceases after a set timer, the lamp turns off automatically.
    </li>
  </ol>

  <h2 class="section-header" style="margin-top: 22px;">Threshold Summary</h2>

  <table class="thresh-table">
    <thead>
      <tr>
        <th style="width: 32%;">Condition</th>
        <th style="width: 25%;">Status</th>
        <th style="width: 43%;">Outputs</th>
      </tr>
    </thead>
    <tbody>
      <tr class="row-green">
        <td><strong>Light &gt;= 550</strong></td>
        <td><strong>DAYLIGHT</strong></td>
        <td>White LED off, LCD: &quot;DAYLIGHT&quot;, buzzer off</td>
      </tr>
      <tr class="row-yellow">
        <td><strong>Light &lt; 400 for less than 1 s (no motion)</strong></td>
        <td><strong>STANDBY</strong></td>
        <td>White LED off, LCD: &quot;STANDBY (Dark)&quot;, no alert</td>
      </tr>
      <tr class="row-red">
        <td><strong>Light &lt; 400 + Motion / Override active</strong></td>
        <td><strong>ACTIVE (LAMP ON)</strong></td>
        <td>White LED on, buzzer chirp, LCD: &quot;NIGHT: LAMP ON&quot;, Wi-Fi telemetry sent</td>
      </tr>
    </tbody>
  </table>

  <div class="note-text">
    <strong>Note:</strong> The light thresholds (400 for turn-ON, 550 for turn-OFF) and the motion hold duration (30 seconds) are starting values. They will be adjusted during physical testing, based on the actual background ambient lighting of the room.
  </div>

</body>
</html>
"""

workspace_dir = r"C:\Users\wacky\School\3rd Year\1st Semester\2nd Term\IT 10"
html_path = os.path.join(workspace_dir, "Automatic_Night_Lamp_IPO_Plan.html")
pdf_path = os.path.join(workspace_dir, "Automatic_Night_Lamp_IPO_Plan.pdf")

with open(html_path, "w", encoding="utf-8") as f:
    f.write(html_content)

print(f"Saved HTML to {html_path}")

chrome_exe = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
cmd = [
    chrome_exe,
    "--headless=new",
    "--disable-gpu",
    "--no-pdf-header-footer",
    f"--print-to-pdf={pdf_path}",
    html_path
]

res = subprocess.run(cmd, capture_output=True, text=True)
print("Exit code:", res.returncode)
if os.path.exists(pdf_path):
    print(f"PDF successfully generated: {pdf_path} (Size: {os.path.getsize(pdf_path)} bytes)")
