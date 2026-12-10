# 3. Dynamic Threshold Tuning and 3-Second Acoustic Auto-Calibration

We decided to implement dynamic threshold adjustment via Web Dashboard sliders and a 3-second acoustic auto-calibration routine, persisting the chosen threshold to NVS Flash memory.

## Context
Acoustic environments change drastically between testing locations (home bedrooms ~40 dB, classrooms ~69 dB, and exhibit halls ~75-80 dB). A hardcoded static threshold causes persistent false alarms in loud venues or complete insensitivity in quiet rooms.

## Decision
The Web Dashboard provides a real-time sensitivity slider and a "Calibrate Room (3s)" trigger button communicating with the ESP32 over `/api/calibrate` and `/api/threshold`. When triggered, the ESP32 samples ambient noise for 3 seconds, computes the baseline acoustic floor, adds an offset safety margin (+200 units / ~6 dB), and commits the new threshold to NVS Flash memory.

## Consequences
- **Positive**: The system adapts to any room or venue in 3 seconds without code recompilation.
- **Trade-off**: Evaluators must understand that auto-calibration must be performed when the room is in its desired "quiet" state, not during peak noise.
