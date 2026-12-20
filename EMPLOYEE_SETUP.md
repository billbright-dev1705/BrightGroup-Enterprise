# Staff accounts

The trusted project owner must first provision a verified Auth user and its active admin profile using the correct organization ID.
Do not grant administration automatically to arbitrary email signups. Use the authenticator prompt on first login.
Create staff from Account → Groups & administration. Use unique temporary passwords delivered only through a secure channel.
Username-only staff accounts have no deliverable recovery address. Change initial passwords immediately.
The API uses HttpOnly cookies, and the database checks active sessions and organization membership. See README.md for testing.
