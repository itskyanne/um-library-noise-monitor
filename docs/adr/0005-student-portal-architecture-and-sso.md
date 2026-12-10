# 5. Institutional Single Sign-On (SSO) and Role-Separated Student Portal Architecture

We decided to implement Google OAuth authentication strictly restricted to the `@umindanao.edu.ph` domain, enforcing role separation between the public/student portal and the authenticated librarian admin console.

## Context
A university IoT campus system requires verified user identity. Allowing unrestricted public email signups permits arbitrary, unverified users to submit card requests or access administrative controls.

## Decision
1. Authentication is handled via Google OAuth with an enforced hosted domain constraint (`hd: "umindanao.edu.ph"`).
2. Users logging in with verified UM emails gain access to the **Student Portal** (room availability, noise comfort indicators, strike history, registration requests, and conduct guidelines).
3. Accounts designated with the `librarian` or `admin` claim access the **Staff Console** (live multi-room telemetry, request approval, card pairing window, strike forgiveness, and remote calibrations).

## Consequences
- **Positive**: Zero manual user creation overhead for staff; accounts are tied to verified university identity.
- **Trade-off**: Requires internet access to authenticate against Google OAuth servers on login; offline room check-in relies on cached/NVS UIDs at the edge reader.
