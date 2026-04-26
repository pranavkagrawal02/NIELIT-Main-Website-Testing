# Day05 Form Builder Security Testing Checklist

## 1. File Upload Testing
- [ ] Upload allowed file types (e.g., images, pdf)
- [ ] Attempt to upload disallowed file types (e.g., .js, .java, .json, .exe)
- [ ] Try uploading files with double extensions (e.g., image.jpg.js)
- [ ] Upload large files (test size limits)
- [ ] Upload files with malicious content (e.g., scripts)

## 2. Script Upload Testing
- [ ] Upload JavaScript files
- [ ] Upload Java files
- [ ] Upload JSON files
- [ ] Check if scripts are executed or blocked

## 3. Photo Upload Testing
- [ ] Upload valid image files (jpg, png, gif)
- [ ] Upload corrupted image files
- [ ] Check for image preview and validation

## 4. API Security Testing
- [ ] Attempt to access admin data without authentication
- [ ] Try to view admin data as unauthorized user
- [ ] Attempt to update admin data as unauthorized user
- [ ] Test for IDOR (Insecure Direct Object Reference)

## 5. Unauthorized Data Access
- [ ] Try to access employee names without login
- [ ] Attempt to enumerate users via API

## 6. CSRF (Cross-Site Request Forgery)
- [ ] Check if forms have CSRF tokens
- [ ] Attempt CSRF attacks on sensitive actions

## 7. XSS (Cross-Site Scripting)
- [ ] Inject scripts in form fields (e.g., <script>alert(1)</script>)
- [ ] Test reflected XSS in error messages or form responses
- [ ] Test stored XSS in submitted data

## 8. Other Security Tests
- [ ] SQL Injection in form fields
- [ ] Open Redirects
- [ ] Directory Traversal in file uploads

---

Document findings and evidence for each test. Prioritize fixing any vulnerabilities found.