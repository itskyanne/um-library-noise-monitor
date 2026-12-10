# 2. Non-Volatile Storage (NVS) for Penalty Strike Persistence

We decided to persist student penalty strikes and ban lists directly to the ESP32 internal Flash memory via the `Preferences` API, rather than storing them in volatile RAM or requiring a remote database.

## Context
During live demonstrations or classroom deployments, the microcontroller can experience accidental USB disconnects, power bank exhaustion, or unexpected resets. If penalty records are kept purely in volatile RAM, all strike counts and ban states are lost on reboot, allowing banned students to re-enter unrestricted.

## Decision
Strike counts and registered card UIDs are written to the ESP32 Non-Volatile Storage (NVS) partition using key-value pairs (`Preferences.h`). On system boot, the ESP32 automatically reads existing student tallies from Flash before opening the room to check-ins.

## Consequences
- **Positive**: Penalty records and bans survive hard power-cycles and reboots.
- **Trade-off**: Flash memory has finite write endurance (~100,000 cycles). To mitigate wear, writes only occur on discrete penalty events or admin resets, not during continuous 50ms audio sampling.
