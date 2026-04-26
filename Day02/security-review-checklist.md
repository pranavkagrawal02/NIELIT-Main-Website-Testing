# Day02 Security Review Checklist

This checklist is for authorized, defensive validation and evidence recording.

## Authentication and Session
- Broken Authentication
- Session Hijacking
- OTP enforcement and expiry
- Session rotation after login
- Logout invalidation
- Cookie flags: HttpOnly, Secure, SameSite

## Input and Output Handling
- CSRF
- XSS
- Stored XSS
- Reflected XSS
- DOM-based XSS
- SQL Injection
- Command Injection
- Business Logic Flaws

## File and Path Handling
- Local File Inclusion
- Remote File Inclusion
- Directory Traversal
- Sensitive file exposure

## Access Control
- Broken Access Control
- IDOR
- Role separation review
- Object authorization checks

## Platform and Network Security
- Sensitive Data Exposure
- Security Misconfiguration
- CORS Misconfiguration
- Clickjacking
- Open Redirect
- SSRF
- XXE
- Insecure Deserialization
- Prototype Pollution

## Evidence to capture for each item
- Page or feature tested
- Date and time
- Preconditions
- Observed behavior
- Response status and headers
- Risk rating
- Remediation recommendation
- Screenshot or log reference
