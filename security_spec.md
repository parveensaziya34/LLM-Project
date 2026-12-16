# Security Specification & Payload-First TDD (`firestore.rules`)

## 1. Data Invariants
1. **Strict PII Isolation**: Public reports stored in `/reports/{reportId}` must NEVER contain `email`, `companyName`, `role`, or `monthlySpendBand`. Only workload line parameters and calculated financial metrics may be stored there.
2. **Write-Only Leads**: Documents in `/leads/{leadId}` are strictly `create`-only from public clients (`allow read, update, delete: if false`). No client can list, read, or scrape captured emails.
3. **Referential Integrity**: A `/leads/{leadId}` document cannot be created unless its referenced `/reports/{reportId}` document already exists (`exists(...)`).
4. **Immutable Public Snapshots**: Once created, `/reports/{reportId}` documents cannot be updated or deleted (`allow update, delete: if false`), preserving link integrity for shared URLs.
5. **No Collection Scraping**: `allow list` is `false` on both `/reports` and `/leads`. Public reports are only readable via direct `get` by their unguessable random `reportId`.
6. **Temporal Integrity & Bounded Payloads**: `createdAt` must equal `request.time`. All IDs match `^[a-zA-Z0-9_-]+$` and `<= 64` chars; arrays are bounded (`1 <= lines.size() <= 15`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **PII Leak in Report**: `POST /reports/rep_12345678` containing `{ ..., email: "victim@co.com" }` -> Rejected by `hasOnly(...)`.
2. **Ghost Field Injection on Report**: `POST /reports/rep_12345678` containing `{ ..., isVerified: true }` -> Rejected by `hasOnly(...)`.
3. **Oversized Report Line Array (Denial of Wallet)**: `lines` with 50 elements -> Rejected by `lines.size() <= 15`.
4. **Empty Report Lines**: `lines: []` -> Rejected by `lines.size() >= 1`.
5. **Spoofed Timestamp on Report**: `createdAt: "2020-01-01T00:00:00Z"` -> Rejected by `createdAt == request.time`.
6. **ID Poisoning**: Document ID containing slashes, spaces, or 1KB string -> Rejected by `isValidId()`.
7. **Report Tampering (Update)**: `UPDATE /reports/rep_12345678` changing `annualSavings` -> Rejected (`allow update: if false`).
8. **Collection Scraping (List Reports)**: `LIST /reports` -> Rejected (`allow list: if false`).
9. **Lead Scraping (Get/List Leads)**: `GET /leads/lead_12345678` or `LIST /leads` -> Rejected (`allow read: if false`).
10. **Orphan Lead Creation**: `POST /leads/lead_12345678` pointing to non-existent `reportId: "fake_000000"` -> Rejected by `exists(...)`.
11. **Malformed Email on Lead**: `email: "not-an-email"` or 300-char string -> Rejected by regex and `.size() <= 254`.
12. **Lead Shadow Field / Invalid Spend Band**: `monthlySpendBand: "unlimited"` or extra `adminNotes: "hack"` -> Rejected by enum allowlist and `hasOnly(...)`.
