# UM Library Collaboration Room Noise Monitor — Domain Glossary

The IoT system deployed in university collaboration rooms to monitor acoustic noise levels, enforce room occupancy via RFID check-in, and log collective behavioral strikes.

## Language

**Collaboration Room**:
A designated study space in the university library where groups of students meet to discuss and study together under noise-controlled policies.
_Avoid_: Meeting room, cubicle, classroom

**Occupant**:
A **Student** who has successfully tapped their **RFID Card** at the terminal and is actively present inside the **Collaboration Room**.
_Avoid_: User, visitor, attendee

**RFID Card**:
A contactless 13.56 MHz smart card or keyfob broadcasting a **Unique Identifier (UID)** used to authenticate and track an **Occupant**.
_Avoid_: Badge, tag, token

**Noise Threshold**:
The calibrated acoustic peak-to-peak amplitude limit above which ambient sound is classified as excessive.
_Avoid_: Volume limit, sound cap

**Persistence Window**:
The mandatory continuous duration (e.g., 1.0 to 2.0 seconds) that noise must exceed the **Noise Threshold** before triggering an **Alert**, preventing momentary transients from causing false alarms.
_Avoid_: Delay time, buffer window

**Strike**:
A formal penalty logged against an **Occupant** when an **Alert** triggers while they are present in the **Collaboration Room**.
_Avoid_: Warning point, infraction, demerit

**Access Denial (Ban)**:
The punitive state triggered when an **Occupant** reaches the staff-configured **Max Strikes** limit (default 3), preventing further check-ins until cleared by staff.
_Avoid_: Blacklist, lockout

**Web Dashboard**:
The browser-based monitoring console served over **Dual Mode Wi-Fi** allowing library staff to view live room telemetry, track **Occupants**, and clear **Strikes**.
_Avoid_: Admin panel, GUI, web portal

**NVS (Non-Volatile Storage)**:
The protected on-chip Flash memory partition used to permanently store **Strike** counts and **Access Denial** states across power cycles.
_Avoid_: EEPROM, disk, hard drive

**Auto-Calibration**:
The software procedure where the system samples background acoustic noise for a brief baseline period and calculates an optimal **Noise Threshold** automatically.
_Avoid_: Noise setting, tuning mode

**Enclosure Chassis**:
The physical protective housing (repurposed PLDT terminal box) containing the circuit, featuring designated apertures for acoustic entry, status indicators, and card proximity.
_Avoid_: Shell, casing, container

**Institutional SSO**:
The single sign-on authentication mechanism restricting student account creation to verified university emails ending in `@umindanao.edu.ph`.
_Avoid_: Regular login, guest signup

**Registration Request**:
An asynchronous request submitted by an authenticated student requesting authorization to link their physical **RFID Card** to their **Student Profile**.
_Avoid_: Signup ticket, card form

**Binding Tap**:
The physical gesture of presenting an unlinked **RFID Card** to the reader during an active pairing window to permanently associate its UID with an approved **Registration Request**.
_Avoid_: Card scan, enrollment swipe

**Student Profile**:
The personalized student view displaying active **Strikes**, room session history, current room availability, and library guidelines.
_Avoid_: User page, account settings

**Room Session**:
An active usage period of a **Collaboration Room** that transitions from *Pending* to *Active* once the **Minimum Quorum** of **Occupants** has tapped in, during which noise monitoring and **Strikes** are enforced, and ends when all **Occupants** check out or staff terminate it.
_Avoid_: Booking, reservation, visit

**Minimum Quorum**:
The required number of **Occupants** (standard 3 or 4, or 1 in Testing Mode) who must check in before a **Room Session** becomes active.
_Avoid_: Headcount, group limit

**Noise Profile**:
A named, staff-managed acoustic preset storing a **Noise Threshold** and **Persistence Window** (e.g., *Quiet Study*, *Group Discussion*, *Classroom Exhibit*) that can be saved, adjusted, and activated on the room's monitor.
_Avoid_: Sound preset, volume mode
