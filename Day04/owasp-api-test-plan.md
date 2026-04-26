# OWASP Top 10 API Security Test Plan (2025)

This plan covers all endpoints in adminDashboard, grouped by section, and maps each to relevant OWASP API Top 10 risks. Each phase (Basic, Medium, Advance) increases depth and attack sophistication.

## OWASP API Top 10 (2025, mapped)
1. **Broken Object Level Authorization (BOLA)**
2. **Broken Authentication**
3. **Broken Object Property Level Authorization (BOPLA)**
4. **Unrestricted Resource Consumption**
5. **Broken Function Level Authorization**
6. **Unrestricted Access to Sensitive Business Flows**
7. **Server Side Request Forgery (SSRF)**
8. **Security Misconfiguration**
9. **Improper Inventory Management**
10. **Unsafe Consumption of APIs**

## Test Phases

### Basic
- Auth required for all sensitive endpoints (401/403 on unauth)
- HTTP method enforcement (GET/POST/PUT/DELETE)
- Input schema: required fields, types, min/max
- Error handling: no stack traces, no sensitive info
- Rate limit: basic (burst, single IP)
- CORS headers: not overbroad
- No open redirects

### Medium
- RBAC: user vs admin vs unauth access
- Input validation: XSS, SQLi, NoSQLi payloads
- Pagination: boundary, negative, overflow
- Mass assignment: extra fields in POST/PUT
- IDOR: try accessing others' resources
- Sensitive data in error/response
- HTTP verb tampering
- Replay attacks (token reuse)

### Advance
- SSRF: file/image endpoints
- Race conditions: concurrent POSTs
- JWT/Token manipulation
- Broken property-level auth (BOPLA)
- Business logic abuse (e.g. bypass approval)
- Rate limit bypass (header spoof, distributed)
- Fuzzing: field names, types, lengths
- File upload abuse (type, size, path traversal)
- Caching issues (private data in shared cache)

## Per-Section Mapping

- **auth**: 1, 2, 5, 8
- **common**: 3, 8, 9
- **blog**: 1, 3, 5, 8, 10
- **forms**: 1, 3, 5, 8, 10
- **users**: 1, 3, 5, 8
- **centers**: 1, 3, 5, 8
- **header**: 3, 5, 8
- **misc**: 8, 9, 10

## Checklist (for each endpoint)
- [ ] Auth required?
- [ ] Proper RBAC?
- [ ] Input validation (type, length, format)?
- [ ] No sensitive data in error/response?
- [ ] Rate limiting?
- [ ] No mass assignment?
- [ ] No IDOR?
- [ ] No SSRF?
- [ ] No open redirect?
- [ ] CORS not overbroad?
- [ ] No business logic abuse?
- [ ] No caching of sensitive data?
- [ ] No unsafe 3rd-party API consumption?

---

Scripts will be generated for each phase and section, with results stored in `Day04/<phase>/results/<section>.txt`.
