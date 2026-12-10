import os
import subprocess

html_content = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>IT 10 Activity: Project Planning, Component Selection & Combined IPO + Flow Diagram</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 11mm 14mm 11mm 14mm;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #1e293b;
      line-height: 1.38;
      font-size: 9.3pt;
      background-color: #ffffff;
      margin: 0;
      padding: 0;
    }
    .header-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 8px;
      border-bottom: 2.5px solid #8b0000;
      padding-bottom: 5px;
    }
    .header-table td {
      vertical-align: middle;
      padding: 1px 4px;
    }
    .school-title {
      font-size: 13pt;
      font-weight: 800;
      color: #8b0000;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .dept-title {
      font-size: 8.8pt;
      font-weight: 600;
      color: #475569;
    }
    .meta-box {
      background-color: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 5px 8px;
      font-size: 8.3pt;
      line-height: 1.32;
    }
    .activity-badge {
      display: inline-block;
      background-color: #e0f2fe;
      border: 1px solid #7dd3fc;
      padding: 2px 7px;
      border-radius: 4px;
      font-size: 8.3pt;
      font-weight: 700;
      color: #0369a1;
      margin-bottom: 5px;
    }
    h1.doc-title {
      font-size: 13.5pt;
      color: #0f172a;
      margin: 0 0 5px 0;
      font-weight: 800;
    }
    h2 {
      font-size: 10.8pt;
      color: #8b0000;
      border-bottom: 1.5px solid #cbd5e1;
      padding-bottom: 3px;
      margin-top: 10px;
      margin-bottom: 5px;
      font-weight: 700;
    }
    h3 {
      font-size: 9.5pt;
      color: #1e3a8a;
      margin-top: 8px;
      margin-bottom: 3px;
      font-weight: 700;
    }
    p, li {
      color: #334155;
      text-align: justify;
    }
    ul, ol {
      margin-top: 2px;
      margin-bottom: 5px;
      padding-left: 17px;
    }
    li {
      margin-bottom: 2.5px;
    }
    .callout-objective {
      background-color: #f0fdf4;
      border-left: 4px solid #16a34a;
      padding: 7px 11px;
      border-radius: 0 5px 5px 0;
      margin: 7px 0 9px 0;
      font-size: 8.8pt;
    }
    .callout-objective strong {
      color: #15803d;
    }
    table.data-table {
      width: 100%;
      border-collapse: collapse;
      margin: 5px 0 8px 0;
      font-size: 8.4pt;
      line-height: 1.3;
    }
    table.data-table th, table.data-table td {
      border: 1px solid #cbd5e1;
      padding: 4px 6px;
      text-align: left;
      vertical-align: top;
    }
    table.data-table th {
      background-color: #f1f5f9;
      color: #0f172a;
      font-weight: 700;
    }
    table.data-table tr:nth-child(even) {
      background-color: #f8fafc;
    }
    .diagram-container {
      width: 100%;
      text-align: center;
      margin: 8px 0 10px 0;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 8px;
      background: #ffffff;
      box-sizing: border-box;
    }
    .diagram-caption {
      font-size: 8pt;
      font-weight: 700;
      color: #64748b;
      margin-top: 4px;
    }
    .badge-proper {
      background: #dcfce7;
      color: #166534;
      font-weight: bold;
      padding: 1px 4px;
      border-radius: 3px;
      font-size: 7.2pt;
      display: inline-block;
    }
    .badge-hack {
      background: #fee2e2;
      color: #991b1b;
      font-weight: bold;
      padding: 1px 4px;
      border-radius: 3px;
      font-size: 7.2pt;
      display: inline-block;
    }
    .formula-box {
      background-color: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 5px 10px;
      font-family: 'Consolas', 'Courier New', monospace;
      font-size: 8.5pt;
      color: #0f172a;
      margin: 5px 0;
      text-align: center;
    }
    .page-break {
      page-break-before: always;
    }
    .footer-note {
      margin-top: 14px;
      border-top: 1px solid #cbd5e1;
      padding-top: 5px;
      font-size: 7.8pt;
      color: #64748b;
      text-align: center;
    }
    code {
      background: #f1f5f9;
      padding: 1px 3px;
      border-radius: 3px;
      font-family: Consolas, monospace;
      font-size: 8.2pt;
      color: #0f172a;
    }
  </style>
</head>
<body>

  <!-- ==================== PAGE 1 ==================== -->
  <table class="header-table">
    <tr>
      <td style="width: 62%;">
        <div class="school-title">University of Mindanao</div>
        <div class="dept-title">College of Computing Education (CCE) &bull; BS Information Technology</div>
        <div style="font-size: 9.3pt; font-weight: bold; color: #0f172a; margin-top: 2px;">
          IT 10 / IT10L: Internet of Things (IT Elective 3)
        </div>
      </td>
      <td style="width: 38%;">
        <div class="meta-box">
          <div><strong>Student Name:</strong> Wacky Yuan Dwayne Paulino</div>
          <div><strong>Term / Academic Year:</strong> 3rd Year, 1st Sem (2nd Term)</div>
          <div><strong>Deliverable:</strong> Project Planning &amp; IPO Diagram</div>
          <div><strong>Submission Date:</strong> November 17, 2026</div>
        </div>
      </td>
    </tr>
  </table>

  <div class="activity-badge">PROJECT PLANNING DELIVERABLE</div>
  <h1 class="doc-title">Project Component Planning &amp; Combined IPO-Flowchart Architecture</h1>

  <div class="callout-objective">
    <strong>Activity Objective:</strong> Plan the proposed IoT project by identifying the required electronic devices (sensors, actuators, processing units, and communication modules), establishing their technical necessity and operating voltages (3.3V vs. 5V), and designing a Combined IPO (Input-Process-Output) and Flow Diagram showing continuous monitoring loops and decision thresholds.
  </div>

  <h2>1. Project Proposal Review &amp; Problem Definition</h2>
  <p>
    <strong>Project Title:</strong> <em>IoT-Enhanced Smart Automatic Night Lamp with Real-Time Energy Telemetry</em><br>
    <strong>Target Environment:</strong> Residential corridors, study desks, and campus walkways.
  </p>
  <p>
    <strong>Problem Statement:</strong> Traditional night lights and hallway lamps either remain manually switched on throughout the night—causing substantial electrical waste—or rely on simple analog photo-switches that flicker erratically during twilight and lack remote oversight. Facility managers and homeowners cannot verify lamp functionality, monitor energy consumption, or remotely override illumination schedules without physically visiting the site.
  </p>
  <p>
    <strong>Project Goal &amp; Solution:</strong> To engineer an energy-efficient, automated illumination system that continuously samples ambient illumination and occupancy. The system uses an Arduino microcontroller to execute smooth threshold decision-making with hysteresis, controlling an LED illumination module while relaying telemetry (ambient light intensity, lamp operational status, and run-time metrics) over Wi-Fi to a cloud IoT dashboard (Blynk / ThingSpeak) for remote monitoring and manual override.
  </p>

  <h2>2. Research &amp; Component Overview</h2>
  <p>
    Every electronic component in an IoT system must be selected with precise attention to operating voltages (<strong>3.3V vs. 5V</strong>), current capacity, and communication interfaces to prevent hardware damage. The complete technical bill of materials is structured across the sensing layer (inputs), processing layer (microcontroller), actuation layer (outputs), and connectivity/power modules as detailed in the technical specifications on the following page.
  </p>

  <!-- ==================== PAGE 2: COMPLETE HARDWARE TABLE & BEST PRACTICES ==================== -->
  <div class="page-break"></div>

  <h2>2. Hardware Component Analysis &amp; Engineering Specifications</h2>

  <table class="data-table">
    <thead>
      <tr>
        <th style="width: 22%;">Category &amp; Part</th>
        <th style="width: 14%;">Operating Voltage</th>
        <th style="width: 32%;">Purpose in System</th>
        <th style="width: 32%;">Why Necessary &amp; Technical Detail</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>LDR Sensor (GL5528)</strong><br><small>Input: Sensor</small></td>
        <td><strong>5V DC</strong><br><small>(Analog Pin A0)</small></td>
        <td>Detects surrounding ambient light intensity. Acts as the primary environmental input.</td>
        <td>
          Microcontrollers cannot sense light directly. The LDR varies resistance (~1M&Omega; dark to ~10k&Omega; bright). In a <strong>Voltage Divider</strong> with a 10k&Omega; resistor, it delivers a 0–5V analog voltage to the ADC.
        </td>
      </tr>
      <tr>
        <td><strong>HC-SR501 PIR Sensor</strong><br><small>Input: Sensor (Presence)</small></td>
        <td><strong>5V Power</strong><br><small>(3.3V Logic Output)</small></td>
        <td>Detects human infrared motion and presence within a 3–7 meter radius.</td>
        <td>
          Prevents daytime activation and saves power by illuminating only when low ambient light <em>and</em> human motion are simultaneously detected. Safe for direct connection to digital pin D2.
        </td>
      </tr>
      <tr>
        <td><strong>Arduino Uno R3</strong><br><small>Processing: Microcontroller</small></td>
        <td><strong>5V DC</strong><br><small>(ATmega328P MCU)</small></td>
        <td>Central Processing Unit (the system "brain") running the continuous firmware loop.</td>
        <td>
          Converts analog voltages to digital values (0–1023) via its 10-bit <strong>ADC (Analog-to-Digital Converter)</strong>, executes threshold logic with hysteresis, drives actuators, and coordinates serial data transfer.
        </td>
      </tr>
      <tr>
        <td><strong>High-Brightness LED</strong><br><small>Output: Actuator (Light)</small></td>
        <td><strong>2.0V – 3.2V</strong><br><small>(via 220&Omega; Resistor)</small></td>
        <td>Acts as the physical illumination source, providing night lamp functionality.</td>
        <td>
          An <strong>Actuator</strong> converts an electrical control signal into physical action (illumination). Controlled via Arduino digital PWM pin D9. Requires a 220&Omega; current-limiting resistor to prevent pin burnout.
        </td>
      </tr>
      <tr>
        <td><strong>5V Active Buzzer</strong><br><small>Output: Actuator (Sound)</small></td>
        <td><strong>5V DC</strong><br><small>(Digital Pin D8)</small></td>
        <td>Provides brief acoustic feedback during system initialization, mode changes, or connection faults.</td>
        <td>
          Essential for headless hardware diagnostics. Emits audible confirmation beeps so the user knows the device has booted or connected without looking at a serial terminal.
        </td>
      </tr>
      <tr>
        <td><strong>16x2 I2C LCD Display</strong><br><small>Output: Local Display</small></td>
        <td><strong>5V DC</strong><br><small>(I2C: SDA/SCL)</small></td>
        <td>Displays real-time ambient light percentage, lamp state (ON/OFF), and IP connection status locally.</td>
        <td>
          Provides an on-site user interface without needing a smartphone. Uses the <strong>PCF8574 I2C backpack</strong>, reducing wiring from 16 pins down to just 2 communication pins (A4-SDA, A5-SCL).
        </td>
      </tr>
      <tr>
        <td><strong>ESP8266 ESP-01</strong><br><small>Module: Wireless IoT</small></td>
        <td><strong>3.3V DC Strictly</strong><br><small>(Peak current ~250mA)</small></td>
        <td>Transmits telemetry data (lux reading, lamp state) to cloud dashboard and receives manual override commands.</td>
        <td>
          The Arduino Uno lacks wireless capabilities. The ESP8266 bridges the physical hardware to local Wi-Fi and cloud servers (Blynk / ThingSpeak) via Serial AT commands / UART.
        </td>
      </tr>
      <tr>
        <td><strong>MB102 Power Supply</strong><br><small>Hardware: Power Unit</small></td>
        <td><strong>Input: 7–12V DC</strong><br><small>Outputs: 5V &amp; 3.3V</small></td>
        <td>Supplies independent, regulated voltage rails for 5V (Arduino/Sensors) and 3.3V (ESP8266).</td>
        <td>
          The Arduino Uno onboard 3.3V regulator only outputs ~50mA. The ESP8266 draws up to 250mA during Wi-Fi transmission bursts. Powering it directly from Arduino causes brownouts and reset loops.
        </td>
      </tr>
    </tbody>
  </table>

  <h3>Engineering Best Practices: Quick Hack vs. Proper Way</h3>
  <ul>
    <li>
      <span class="badge-hack">Quick Hack</span> Powering ESP8266 directly from the Arduino Uno's 3.3V header pin.<br>
      <span class="badge-proper">Proper Way</span> Use an external regulated 3.3V rail (MB102 or LD1117V33) with common GND tied to Arduino. <em>(Recommended for this project to ensure Wi-Fi transmission stability).</em>
    </li>
    <li>
      <span class="badge-hack">Quick Hack</span> Direct connection between Arduino 5V TX (Transmit) and ESP8266 3.3V RX (Receive).<br>
      <span class="badge-proper">Proper Way</span> Construct a voltage divider (1k&Omega; + 2k&Omega;) on the Arduino TX line to shift the 5V logic down to a safe 3.3V level. <em>(Protects the ESP8266 from dielectric breakdown).</em>
    </li>
    <li>
      <span class="badge-hack">Quick Hack</span> Connecting an LED directly between a GPIO pin and GND without resistance.<br>
      <span class="badge-proper">Proper Way</span> Always place a 220&Omega; to 330&Omega; resistor in series with the LED to limit current to ~15mA, well within the safe 20mA limit of ATmega328P pins.
    </li>
  </ul>

  <!-- ==================== PAGE 3: COMBINED IPO + FLOW DIAGRAM ==================== -->
  <div class="page-break"></div>

  <h2>3. Combined IPO + Flow Diagram</h2>
  <p>
    The system architecture integrates the traditional <strong>Input-Process-Output (IPO)</strong> model with sequential <strong>Flowchart Decision Logic</strong>. The diagram clearly depicts data ingestion from physical sensors and cloud networks, mathematical evaluation and hysteresis inside the microcontroller, actuation of physical and digital outputs, and a continuous monitoring feedback loop.
  </p>

  <div class="diagram-container">
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 950 560" width="100%" height="auto" style="background:#ffffff; font-family:'Segoe UI', Arial, sans-serif;">
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#1E293B" />
        </marker>
        <marker id="arrow-blue" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#0284C7" />
        </marker>
        <marker id="arrow-green" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#16A34A" />
        </marker>
        <marker id="arrow-purple" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#7C3AED" />
        </marker>
        <filter id="shadow" x="-5%" y="-5%" width="110%" height="115%" filterUnits="userSpaceOnUse">
          <feDropShadow dx="1" dy="2" stdDeviation="2" flood-opacity="0.12" />
        </filter>
      </defs>

      <!-- 1. INPUTS COLUMN -->
      <rect x="20" y="20" width="250" height="520" rx="10" fill="#F0FDF4" stroke="#86EFAC" stroke-width="2" />
      <rect x="20" y="20" width="250" height="42" rx="10" fill="#16A34A" />
      <text x="145" y="47" fill="#ffffff" font-weight="bold" font-size="15" text-anchor="middle">INPUTS (Sensors &amp; Data)</text>

      <!-- 2. PROCESSING COLUMN -->
      <rect x="295" y="20" width="350" height="520" rx="10" fill="#EFF6FF" stroke="#93C5FD" stroke-width="2" />
      <rect x="295" y="20" width="350" height="42" rx="10" fill="#2563EB" />
      <text x="470" y="47" fill="#ffffff" font-weight="bold" font-size="15" text-anchor="middle">PROCESSING (Arduino Logic)</text>

      <!-- 3. OUTPUTS COLUMN -->
      <rect x="670" y="20" width="260" height="520" rx="10" fill="#FFF7ED" stroke="#FDBA74" stroke-width="2" />
      <rect x="670" y="20" width="260" height="42" rx="10" fill="#EA580C" />
      <text x="800" y="47" fill="#ffffff" font-weight="bold" font-size="15" text-anchor="middle">OUTPUTS (Actuators &amp; Cloud)</text>

      <!-- === INPUT BOXES === -->
      <g filter="url(#shadow)">
        <rect x="35" y="85" width="220" height="85" rx="8" fill="#ffffff" stroke="#22C55E" stroke-width="1.5" />
        <text x="145" y="110" font-weight="bold" font-size="13" fill="#15803D" text-anchor="middle">LDR Sensor (Ambient Light)</text>
        <text x="145" y="130" font-size="11" fill="#4B5563" text-anchor="middle">GL5528 Photoresistor + 10k&Omega;</text>
        <text x="145" y="148" font-size="10.5" fill="#6B7280" text-anchor="middle">Analog Voltage: 0V &ndash; 5V (Pin A0)</text>
      </g>

      <g filter="url(#shadow)">
        <rect x="35" y="195" width="220" height="85" rx="8" fill="#ffffff" stroke="#22C55E" stroke-width="1.5" />
        <text x="145" y="220" font-weight="bold" font-size="13" fill="#15803D" text-anchor="middle">HC-SR501 PIR Motion Sensor</text>
        <text x="145" y="240" font-size="11" fill="#4B5563" text-anchor="middle">Human Presence Detection</text>
        <text x="145" y="258" font-size="10.5" fill="#6B7280" text-anchor="middle">Digital Output: HIGH/LOW (Pin D2)</text>
      </g>

      <g filter="url(#shadow)">
        <rect x="35" y="305" width="220" height="85" rx="8" fill="#ffffff" stroke="#0284C7" stroke-width="1.5" />
        <text x="145" y="330" font-weight="bold" font-size="13" fill="#0369A1" text-anchor="middle">Cloud IoT Remote Input</text>
        <text x="145" y="350" font-size="11" fill="#4B5563" text-anchor="middle">Blynk / Web Dashboard</text>
        <text x="145" y="368" font-size="10.5" fill="#6B7280" text-anchor="middle">Data: Manual Override Toggle (V1)</text>
      </g>

      <!-- === PROCESSING FLOW NODES === -->
      <g filter="url(#shadow)">
        <rect x="315" y="85" width="310" height="60" rx="6" fill="#ffffff" stroke="#3B82F6" stroke-width="1.5" />
        <text x="470" y="110" font-weight="bold" font-size="12" fill="#1D4ED8" text-anchor="middle">1. Read Signals &amp; 10-bit ADC Conversion</text>
        <text x="470" y="130" font-size="11" fill="#4B5563" text-anchor="middle">rawLight = analogRead(A0); motion = digitalRead(D2);</text>
      </g>

      <!-- Decision Diamond -->
      <g filter="url(#shadow)">
        <polygon points="470,175 600,225 470,275 340,225" fill="#FEF3C7" stroke="#F59E0B" stroke-width="2" />
        <text x="470" y="217" font-weight="bold" font-size="11.5" fill="#B45309" text-anchor="middle">Is rawLight &lt; 400 AND</text>
        <text x="470" y="234" font-weight="bold" font-size="11.5" fill="#B45309" text-anchor="middle">(Motion || Override)?</text>
      </g>

      <!-- Decision Branches -->
      <g filter="url(#shadow)">
        <rect x="475" y="305" width="150" height="60" rx="6" fill="#ECFDF5" stroke="#10B981" stroke-width="1.5" />
        <text x="550" y="327" font-weight="bold" font-size="11" fill="#047857" text-anchor="middle">TRUE: Turn Lamp ON</text>
        <text x="550" y="345" font-size="10" fill="#374151" text-anchor="middle">digitalWrite(LED, HIGH)</text>
      </g>

      <g filter="url(#shadow)">
        <rect x="315" y="305" width="145" height="60" rx="6" fill="#FEF2F2" stroke="#EF4444" stroke-width="1.5" />
        <text x="387" y="327" font-weight="bold" font-size="11" fill="#B91C1C" text-anchor="middle">FALSE: Lamp OFF</text>
        <text x="387" y="345" font-size="10" fill="#374151" text-anchor="middle">digitalWrite(LED, LOW)</text>
      </g>

      <g filter="url(#shadow)">
        <rect x="330" y="395" width="280" height="55" rx="6" fill="#ffffff" stroke="#8B5CF6" stroke-width="1.5" />
        <text x="470" y="416" font-weight="bold" font-size="12" fill="#6D28D9" text-anchor="middle">Telemetry &amp; Status Formatting</text>
        <text x="470" y="435" font-size="10.5" fill="#4B5563" text-anchor="middle">Format LCD buffer &amp; Send UART to ESP8266</text>
      </g>

      <!-- === OUTPUT BOXES === -->
      <g filter="url(#shadow)">
        <rect x="690" y="85" width="220" height="75" rx="8" fill="#ffffff" stroke="#F97316" stroke-width="1.5" />
        <text x="800" y="110" font-weight="bold" font-size="13" fill="#C2410C" text-anchor="middle">LED Illumination Module</text>
        <text x="800" y="130" font-size="11" fill="#4B5563" text-anchor="middle">White LED + 220&Omega; Resistor (D9)</text>
        <text x="800" y="146" font-size="10" fill="#6B7280" text-anchor="middle">Action: Automated light when dark</text>
      </g>

      <g filter="url(#shadow)">
        <rect x="690" y="185" width="220" height="75" rx="8" fill="#ffffff" stroke="#F97316" stroke-width="1.5" />
        <text x="800" y="210" font-weight="bold" font-size="13" fill="#C2410C" text-anchor="middle">16x2 I2C LCD Display</text>
        <text x="800" y="230" font-size="11" fill="#4B5563" text-anchor="middle">Local Status &amp; Light % Output</text>
        <text x="800" y="246" font-size="10" fill="#6B7280" text-anchor="middle">Displays: Lux level, State, Wi-Fi IP</text>
      </g>

      <g filter="url(#shadow)">
        <rect x="690" y="285" width="220" height="85" rx="8" fill="#ffffff" stroke="#8B5CF6" stroke-width="1.5" />
        <text x="800" y="310" font-weight="bold" font-size="13" fill="#6D28D9" text-anchor="middle">ESP8266 Wi-Fi Module</text>
        <text x="800" y="330" font-size="11" fill="#4B5563" text-anchor="middle">Cloud IoT Platform Sync</text>
        <text x="800" y="348" font-size="10" fill="#6B7280" text-anchor="middle">Blynk / ThingSpeak Telemetry</text>
        <text x="800" y="362" font-size="10" fill="#6B7280" text-anchor="middle">Transmits: Lux, State, Energy est.</text>
      </g>

      <g filter="url(#shadow)">
        <rect x="690" y="395" width="220" height="65" rx="8" fill="#ffffff" stroke="#F97316" stroke-width="1.5" />
        <text x="800" y="420" font-weight="bold" font-size="12" fill="#C2410C" text-anchor="middle">Active 5V Buzzer (D8)</text>
        <text x="800" y="438" font-size="10" fill="#4B5563" text-anchor="middle">Audible chime on mode switch / boot</text>
      </g>

      <!-- === ARROWS & CONNECTIONS === -->
      <line x1="255" y1="115" x2="315" y2="115" stroke="#16A34A" stroke-width="2" marker-end="url(#arrow-green)" />
      <path d="M 255 237 L 285 237 L 285 130 L 315 130" fill="none" stroke="#16A34A" stroke-width="2" marker-end="url(#arrow-green)" />
      <path d="M 255 347 L 285 347 L 285 140 L 315 140" fill="none" stroke="#0284C7" stroke-width="2" marker-end="url(#arrow-blue)" />

      <line x1="470" y1="145" x2="470" y2="175" stroke="#1E293B" stroke-width="2" marker-end="url(#arrow)" />

      <!-- Decision Branches -->
      <path d="M 535 250 L 550 250 L 550 305" fill="none" stroke="#10B981" stroke-width="2" marker-end="url(#arrow)" />
      <text x="560" y="280" fill="#047857" font-weight="bold" font-size="11">YES</text>

      <path d="M 405 250 L 387 250 L 387 305" fill="none" stroke="#EF4444" stroke-width="2" marker-end="url(#arrow)" />
      <text x="345" y="280" fill="#B91C1C" font-weight="bold" font-size="11">NO</text>

      <!-- Converge to Telemetry -->
      <path d="M 387 365 L 387 395" fill="none" stroke="#1E293B" stroke-width="1.5" marker-end="url(#arrow)" />
      <path d="M 550 365 L 550 395" fill="none" stroke="#1E293B" stroke-width="1.5" marker-end="url(#arrow)" />

      <!-- Out to Outputs -->
      <path d="M 625 325 L 655 325 L 655 122 L 690 122" fill="none" stroke="#F97316" stroke-width="2" marker-end="url(#arrow)" />
      <path d="M 610 415 L 650 415 L 650 222 L 690 222" fill="none" stroke="#F97316" stroke-width="2" marker-end="url(#arrow)" />
      <path d="M 610 430 L 665 430 L 665 327 L 690 327" fill="none" stroke="#8B5CF6" stroke-width="2" marker-end="url(#arrow-purple)" />

      <!-- Continuous Monitoring Feedback Loop -->
      <path d="M 470 450 L 470 495 L 145 495 L 145 390" fill="none" stroke="#0284C7" stroke-dasharray="6,4" stroke-width="2.5" marker-end="url(#arrow-blue)" />
      <rect x="210" y="483" width="250" height="24" rx="4" fill="#0284C7" />
      <text x="335" y="499" fill="#ffffff" font-size="10.5" font-weight="bold" text-anchor="middle">&#8635; CONTINUOUS MONITORING LOOP (delay / millis)</text>
    </svg>
    <div class="diagram-caption">Figure 1: Combined Input-Processing-Output (IPO) &amp; Sequential Flowchart Diagram with Hysteresis &amp; Monitoring Feedback</div>
  </div>

  <!-- ==================== PAGE 4: WIRING SPECIFICATION & PROCESSING LOGIC ==================== -->
  <div class="page-break"></div>

  <h2>4. Pin-by-Pin Hardware Wiring Specification</h2>
  <p>
    The following table defines the physical pin connections. <strong>Safety Note:</strong> Never supply 5V directly to the ESP8266 VCC pin (it is rated strictly for 3.3V). Ensure a shared common Ground (GND) across all modules to maintain a unified reference voltage.
  </p>

  <table class="data-table">
    <thead>
      <tr>
        <th style="width: 25%;">Component &amp; Pin</th>
        <th style="width: 22%;">Target Pin on Arduino Uno</th>
        <th style="width: 18%;">Voltage Level</th>
        <th style="width: 35%;">Functional Description &amp; Safety Note</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>LDR + 10k&Omega; Divider</strong> (Midpoint)</td>
        <td>Analog In <code>A0</code></td>
        <td>0V – 5V Analog</td>
        <td>Continuous analog voltage proportional to darkness level.</td>
      </tr>
      <tr>
        <td><strong>HC-SR501 PIR</strong> (OUT)</td>
        <td>Digital Pin <code>D2</code></td>
        <td>3.3V Logic (Input)</td>
        <td>High when motion is detected; 3.3V logic is safely read as HIGH by Arduino.</td>
      </tr>
      <tr>
        <td><strong>White LED</strong> (Anode via 220&Omega;)</td>
        <td>Digital Pin <code>D9</code> (PWM)</td>
        <td>5V Logic (Output)</td>
        <td>PWM output for on/off or dimming; 220&Omega; limits current to &le;18mA.</td>
      </tr>
      <tr>
        <td><strong>5V Active Buzzer</strong> (Positive +)</td>
        <td>Digital Pin <code>D8</code></td>
        <td>5V Logic (Output)</td>
        <td>Short tone pulses for state alerts and Wi-Fi connection chime.</td>
      </tr>
      <tr>
        <td><strong>16x2 LCD I2C</strong> (SDA)</td>
        <td>Analog Pin <code>A4</code> (SDA)</td>
        <td>5V I2C Data</td>
        <td>Transmits text buffer commands to PCF8574 I2C backpack.</td>
      </tr>
      <tr>
        <td><strong>16x2 LCD I2C</strong> (SCL)</td>
        <td>Analog Pin <code>A5</code> (SCL)</td>
        <td>5V I2C Clock</td>
        <td>Synchronous clock signal for I2C communication bus.</td>
      </tr>
      <tr>
        <td><strong>ESP8266 TX</strong> (Transmit)</td>
        <td>Digital Pin <code>D10</code> (SoftwareSerial RX)</td>
        <td>3.3V Logic</td>
        <td>Transmits AT responses and Blynk commands from ESP to Arduino.</td>
      </tr>
      <tr>
        <td><strong>ESP8266 RX</strong> (Receive)</td>
        <td>Digital Pin <code>D11</code> (via 1k/2k Divider)</td>
        <td>Shifts 5V to 3.3V</td>
        <td><strong>Crucial:</strong> Voltage divider protects ESP8266 RX from Arduino 5V TX.</td>
      </tr>
      <tr>
        <td><strong>ESP8266 VCC &amp; CH_PD</strong></td>
        <td>MB102 Regulated 3.3V Rail</td>
        <td><strong>3.3V DC (&gt;250mA)</strong></td>
        <td>Connects to dedicated 3.3V rail. Tied to common Ground with Arduino.</td>
      </tr>
    </tbody>
  </table>

  <h2>5. Processing Logic, Decision Thresholds &amp; Hysteresis</h2>
  <p>
    <strong>1. Analog-to-Digital Conversion (ADC):</strong> The Arduino's ATmega328P microcontroller has an integrated 10-bit successive-approximation ADC. It maps an incoming voltage from 0V to 5V across an integer range of 0 to 1023:
  </p>
  <div class="formula-box">
    Resolution = 5.0 V / 1024 steps &approx; 4.88 mV per step | V_measured = ADC_count &times; 0.00488 V
  </div>
  <p>
    <strong>2. Threshold Decision &amp; Hysteresis Window:</strong> Novice IoT systems frequently suffer from single-threshold "chattering" (rapid flickering) when light hovers at the boundary. To ensure professional stability, this system implements a <strong>Dual-Threshold Hysteresis Window</strong>:
  </p>
  <ul>
    <li><strong>Turn-ON Threshold (T_dark = 400 counts &approx; 1.95V):</strong> When the reading falls strictly below 400, the room is confirmed dark. If motion is present or manual override is active, the lamp turns ON.</li>
    <li><strong>Turn-OFF Threshold (T_bright = 550 counts &approx; 2.68V):</strong> The lamp will only turn OFF once light surpasses 550 counts.</li>
    <li><strong>Deadband Zone (400 to 550 counts):</strong> The system retains its previous state, preventing any flickering at dusk or sunrise.</li>
  </ul>
  <p>
    <strong>3. Rate-Limited IoT Telemetry Loop:</strong> The firmware uses non-blocking <code>millis()</code> scheduling. Sensor acquisition executes every 50ms, while cloud packets are dispatched to Blynk every 3000ms (3 seconds) to prevent server throttling and maintain connection reliability.
  </p>

  <!-- ==================== PAGE 5: TESTING & DEFENSE PREP ==================== -->
  <div class="page-break"></div>

  <h2>6. Testing Checklist, Simulators &amp; Troubleshooting Guide</h2>
  <p>
    <strong>Recommended Free Simulators:</strong> Prior to assembling physical hardware, simulate the circuit on <strong>Wokwi</strong> (<code>https://wokwi.com</code>) or <strong>Autodesk Tinkercad Circuits</strong>. Wokwi allows interactive simulation of Arduino Uno code, LDR sensors, I2C LCDs, and ESP8266 modules directly in the browser.
  </p>

  <table class="data-table">
    <thead>
      <tr>
        <th style="width: 24%;">Testing Phase</th>
        <th style="width: 36%;">Common Issue / Symptom</th>
        <th style="width: 40%;">Root Cause &amp; Mentor Fix</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>1. Voltage &amp; Power Check</strong></td>
        <td>Arduino resets repeatedly or ESP8266 drops off Wi-Fi.</td>
        <td><strong>Power starvation:</strong> ESP8266 current spikes exceed Arduino's 3.3V pin rating (50mA). Power ESP8266 from an external MB102 3.3V rail.</td>
      </tr>
      <tr>
        <td><strong>2. LDR ADC Calibration</strong></td>
        <td>LDR reads constant 0 or 1023 in Serial Monitor.</td>
        <td>Missing 10k&Omega; pull-down resistor or wired to wrong rail. Verify voltage divider wiring midpoint to A0.</td>
      </tr>
      <tr>
        <td><strong>3. I2C Display Initialization</strong></td>
        <td>LCD shows black blocks or backlight is on with no text.</td>
        <td>Incorrect I2C hexadecimal address (scan for <code>0x27</code> or <code>0x3F</code>) or blue contrast potentiometer screw on backpack needs turning.</td>
      </tr>
      <tr>
        <td><strong>4. Privacy &amp; Credential Hygiene</strong></td>
        <td>Accidental leak of home Wi-Fi and Blynk auth token.</td>
        <td>Never commit hardcoded Wi-Fi passwords to public GitHub repositories. Use a separate untracked <code>secrets.h</code> header file.</td>
      </tr>
    </tbody>
  </table>

  <h2>7. Consultation Day Oral Defense Preparation (Key Questions &amp; Answers)</h2>
  <p>
    Be prepared to explain the following engineering concepts during the face-to-face consultation:
  </p>
  <ol>
    <li>
      <strong>Q: Why do you need a resistor with the LDR? Why not connect the LDR directly to pin A0?</strong><br>
      <em>Answer:</em> "The Arduino ADC measures voltage, not resistance. The LDR is a variable resistor. By placing it in series with a fixed 10k&Omega; resistor to form a <strong>voltage divider</strong>, variations in light resistance produce measurable voltage drops between 0V and 5V that the ADC can read."
    </li>
    <li>
      <strong>Q: How does your code prevent rapid flickering at dawn or dusk?</strong><br>
      <em>Answer:</em> "Instead of a single cutoff threshold, I implemented <strong>hysteresis</strong> in software. The lamp turns ON at 400 ADC counts but will only turn OFF when light rises above 550 ADC counts. The 150-count gap acts as a deadband buffer."
    </li>
    <li>
      <strong>Q: Why can't we power the ESP8266 directly from the Arduino's 3.3V pin?</strong><br>
      <em>Answer:</em> "The Arduino Uno's onboard 3.3V regulator supplies only about 50mA. The ESP8266 requires up to 250mA during Wi-Fi transmission bursts. Drawing this from the Arduino causes a brownout reset, so an external dedicated 3.3V power supply with shared ground is required."
    </li>
  </ol>

  <div class="footer-note">
    Document prepared for IT 10 / IT10L Consultation Day &bull; University of Mindanao CCE &bull; Student: Wacky Yuan Dwayne Paulino &bull; PDF Version 1.0
  </div>

</body>
</html>
"""

workspace_dir = r"C:\Users\wacky\School\3rd Year\1st Semester\2nd Term\IT 10"
html_path = os.path.join(workspace_dir, "IT10_Activity_System_Planning_and_IPO_Diagram.html")
pdf_path = os.path.join(workspace_dir, "IT10_Activity_System_Planning_and_IPO_Diagram.pdf")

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
