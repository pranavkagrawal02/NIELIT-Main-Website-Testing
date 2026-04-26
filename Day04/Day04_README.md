# Day 04 - API Testing: NIELIT Main Website + adminDashboard

## Goal
Discover and test every API exposed by the NIELIT Main Website and the
adminDashboard in three progressive phases (Basic → Medium → Advance),
organized section/category wise.

---

## Folder Layout

```
Day04/
├── Day04_README.md                 <- this file (plan)
├── APIs/                           <- Phase 0: API discovery output
│   ├── adminDashboard-apis.txt     <- all admin APIs (GET/POST) + steps
│   └── mainWebsite-apis.txt        <- all public APIs (GET/POST) + steps
├── scripts/                        <- discovery + phase runner scripts
│   ├── common.js
│   ├── discover-apis.js            <- Playwright crawler that logs every
│   │                                   XHR/fetch call with method, URL,
│   │                                   payload, status, origin page
│   └── run-phase.js                <- executes Basic/Medium/Advance suites
├── Basic/
│   ├── tests/<section>/...         <- basic test scripts per section
│   └── results/<section>.txt
├── Medium/
│   ├── tests/<section>/...
│   └── results/<section>.txt
└── Advance/
    ├── tests/<section>/...
    └── results/<section>.txt
```

---

## Phase 0 — Discovery (before any testing)
Capture every API call the two UIs make, grouped by section.

Steps per app (Main Website, adminDashboard):
1. Login (admin uses session storage from Day02 helper).
2. Click through each menu/section (e.g. Blog, Users, Courses, Notifications,
   Settings, etc.).
3. `scripts/discover-apis.js` listens to `page.on('request'/'response')` and
   writes each call to `APIs/<app>-apis.txt` in the format:

   ```
   ## Section: Blog Management
   - GET    /api/admin/blogs            -> 200   (list blogs)
       Trigger: open "Blog Management" page
       Req  headers: Authorization: Bearer <token>
       Resp body  : { data: [...] }
   - POST   /api/admin/blogs            -> 201   (create blog)
       Trigger: click "Save" on create form
       Req  body   : { title, content, ... }
   ...
   ```

Output: `APIs/adminDashboard-apis.txt`, `APIs/mainWebsite-apis.txt`.

---

## Phase 1 — Basic (results in `Basic/results/`)
Per section, per endpoint:
- Reachability  (200 / 401 / 404 as expected)
- Schema shape  (required fields present, correct types)
- Auth required endpoints reject unauthenticated calls
- HTTP method correctness (GET vs POST on the right routes)
- Response time sanity (< 3 s on happy path)

One result file per section: `Basic/results/<section>.txt`.

## Phase 2 — Medium (results in `Medium/results/`)
- Input validation (missing / empty / wrong-type fields)
- Boundary values (min/max length, pagination edges)
- Pagination & filter correctness
- Role-based access: user token cannot hit admin routes
- Consistent error format, status codes, CORS headers
- Idempotency of GETs, proper 4xx on bad payload

## Phase 3 — Advance (results in `Advance/results/`)
- Authorization bypass / IDOR (access another user's resource by id)
- Injection attempts on each string field (SQLi / NoSQLi / XSS payload echo)
- Mass assignment (extra fields like `isAdmin:true`)
- Rate limiting / brute force on login & OTP
- Token replay & expired token handling
- File upload abuse (content-type spoof, oversized, path traversal)
- Sensitive data leakage in error bodies / headers
- Concurrency / race conditions on stateful POSTs

---

## Execution Order
1. Fill base URLs and credentials in `scripts/common.js`.
2. Run discovery: `node Day04/scripts/discover-apis.js --app=adminDashboard`
   then `--app=mainWebsite`. Review + categorize the produced `*-apis.txt`.
3. Section by section, write test scripts into `Basic/tests/<section>/`,
   run them, and append results to `Basic/results/<section>.txt`.
4. Repeat for `Medium/` then `Advance/`.

## Result File Convention
Each `results/<section>.txt` block:

```
=== <section> - <phase> - <ISO timestamp> ===
Endpoint : METHOD /path
Test     : <short name>
Expected : <expected status / behavior>
Actual   : <status + short body excerpt>
Verdict  : PASS / FAIL / WARN
Notes    : <observation, next step>
---
```
