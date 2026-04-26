# File Upload Testing Resources

## References
- [OWASP File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)
- [PayloadsAllTheThings - File Upload](https://github.com/swisskyrepo/PayloadsAllTheThings/tree/master/File%20Upload)

## Common Payloads
- Double extension: `shell.php.jpg`
- Null byte: `shell.php%00.jpg`
- Large file: `largefile.jpg` (over size limit)
- Polyglot: `image.jpg` with embedded script

## Test Cases
- Upload allowed/blocked file types
- Upload with special characters in filename
- Upload with malicious content

---
Add your test scripts and results here.