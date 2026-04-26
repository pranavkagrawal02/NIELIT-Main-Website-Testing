# Script Upload Testing Resources

## References
- [OWASP Testing Guide: Code Injection](https://owasp.org/www-project-web-security-testing-guide/stable/4-Web_Application_Security_Testing/07-Input_Validation_Testing/04-Testing_for_Code_Injection.html)
- [PayloadsAllTheThings - Code Injection](https://github.com/swisskyrepo/PayloadsAllTheThings/tree/master/Command%20Injection)

## Common Payloads
- JavaScript: `<script>alert(1)</script>`
- Java: `public class Test { public static void main(String[] args) { System.out.println("Hacked"); } }`
- JSON: `{ "test": "<script>alert(1)</script>" }`

---
Add your test scripts and results here.