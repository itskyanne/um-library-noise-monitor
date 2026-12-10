# 1. Embedded Web Server with Dual AP Mode for Exhibit Resiliency

We decided to host the Web Dashboard directly on the ESP32 using an embedded HTTP server and Dual Mode Wi-Fi (Access Point + Station), rather than deploying a cloud-hosted web application (Firebase/React).

## Context
The project must be evaluated during a live in-person university exhibit and demonstrated in a student vlog. Campus Wi-Fi at universities often enforces AP Client Isolation (blocking peer-to-peer traffic between devices) and can suffer from captive portals, latency, or dropouts.

## Decision
The ESP32 broadcasts its own independent Wi-Fi access point (`UM-Library-Monitor`) with a static IP (`http://192.168.4.1`) while concurrently attempting to connect to local station Wi-Fi. The Web Dashboard is embedded directly in ESP32 Flash (`PROGMEM`) and communicates via lightweight JSON REST endpoints (`/api/data`, `/api/reset`).

## Consequences
- **Positive**: 100% immune to venue Wi-Fi failures, firewalls, and internet outages on Exhibit Day. Zero server hosting costs.
- **Trade-off**: Access is limited to devices within local Wi-Fi range; cloud-wide remote monitoring from off-campus is deferred to a future upgrade.
