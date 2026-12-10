# 4. Asynchronous Student Card Registration with Admin Approval and Physical Binding

We decided to implement a 3-stage asynchronous card registration workflow: student authentication via institutional SSO (`@umindanao.edu.ph`), student-initiated registration request, librarian approval, and physical card binding tap.

## Context
In a university environment, physical student ID cards cannot be self-enrolled anonymously because rogue users could bind arbitrary cards, spoof student numbers, or game the strike penalty system. However, requiring librarians to manually type every student's details from scratch creates long registration lines.

## Decision
1. Students authenticate using their official UM Google Workspace accounts (`@umindanao.edu.ph`).
2. Students submit an online "Register Card" request with their student details pre-filled from SSO.
3. A librarian reviews and approves the request in the admin dashboard.
4. The student performs a physical "Binding Tap" at the library reader to lock their card's hardware UID to their authenticated profile.

## Consequences
- **Positive**: Eliminates manual data entry errors by staff, prevents identity spoofing, and creates a clear audit trail linked to official institutional emails.
- **Trade-off**: Introduces an asynchronous waiting step between submitting a request and receiving physical card activation.
