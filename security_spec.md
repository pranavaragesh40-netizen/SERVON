# SERVEON Security Specification (Phase 0: Payload-First Security TDD)

## 1. Data Invariants
1. **Booking Ownership**: A booking document can only be created when `request.auth != null`, `email_verified == true`, `incoming().userId == request.auth.uid`, and `exists(/databases/$(database)/documents/services/$(incoming().serviceId))`.
2. **Initial State Integrity**: New bookings MUST start with `status == 'received'` and server timestamp `createdAt == request.time`, `updatedAt == request.time`.
3. **Terminal State Locking**: Once a booking reaches `completed` or `cancelled`, a customer cannot change its `status` back to active or alter pricing fields. Only an authenticated verified Admin can override status or assign technicians.
4. **PII Isolation**: `/users/{userId}` (containing `email`, `phone`, `savedAddresses`) is readable only by the owner (`request.auth.uid == userId`) or `isAdmin()`. Blanket `list` on `/users` is denied to non-admins.
5. **Catalog Protection**: `/services/{serviceId}` and `/offers/{offerId}` are publicly readable (`get`, `list`), but mutations (`create`, `update`, `delete`) are strictly restricted to `isAdmin()`.
6. **Review Authenticity**: `/reviews/{reviewId}` can only be created by a verified signed-in user where `incoming().userId == request.auth.uid`, `rating >= 1 && rating <= 5`, and `exists(/databases/$(database)/documents/bookings/$(incoming().bookingId))`.
7. **Support Ticket Isolation**: `/supportTickets/{ticketId}` can only be read/listed by `resource.data.userId == request.auth.uid` or `isAdmin()`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Booking Create**: `{ userId: "victim_uid", ... }` by attacker -> `PERMISSION_DENIED`.
2. **State Shortcutting on Create**: `{ status: "completed", ... }` on booking creation -> `PERMISSION_DENIED`.
3. **Price Tampering on Customer Update**: Customer updates `estimatedTotal: 1` or `minimumPrice: 0` on existing booking -> `PERMISSION_DENIED`.
4. **Shadow Field Injection on User Profile**: `{ ..., isAdmin: true, role: "admin" }` -> `PERMISSION_DENIED` via `keys().hasOnly(...)`.
5. **Unverified Admin Email Spoof**: Attacker signs in with matching email where `email_verified == false` -> `PERMISSION_DENIED`.
6. **Orphaned Booking Service Reference**: `{ serviceId: "non_existent_service", ... }` -> `PERMISSION_DENIED` via `exists(...)`.
7. **ID Poisoning**: Document ID of 500 characters or containing `/` or `$` -> `PERMISSION_DENIED` via `isValidId()`.
8. **Denial of Wallet Oversized String**: `problemDescription` > 800 chars or `photoUrls` > 4 items -> `PERMISSION_DENIED`.
9. **Unauthorized User List Scrape**: Customer queries `/users` collection -> `PERMISSION_DENIED`.
10. **Unauthorized Booking List Scrape**: Customer queries `/bookings` without `where('userId', '==', uid)` -> `PERMISSION_DENIED`.
11. **Non-Admin Price Edit**: Regular customer tries to update `/services/ac` `startingPrice` to `1` -> `PERMISSION_DENIED`.
12. **Timestamp Backdating**: Client submits `createdAt` from past date instead of `request.time` -> `PERMISSION_DENIED`.
13. **Health Note / Appointment Scraping**: Signed-in user queries `/doctorAppointments` without `where('userId', '==', uid)` -> `PERMISSION_DENIED`.
14. **Unverified Doctor Appointment Injection**: Client submits `credentialsVerified: false` or skips `doctorRegistrationNo` -> `PERMISSION_DENIED`.
15. **Hospital Verification Spoofing**: Non-admin user submits `/keralaHospitals/{hospitalId}` with `detailsVerified: true` or `photoVerified: true` or arbitrary `imageUrl` -> `PERMISSION_DENIED`.
16. **Hospital District / ID Poisoning**: Client submits `/keralaHospitals/{hospitalId}` with invalid district name or malformed document ID or shadow field -> `PERMISSION_DENIED`.
17. **Verified Hospital Tampering**: Non-admin contributor tries to alter an Admin-verified hospital document or overwrite `addedByUid` -> `PERMISSION_DENIED`.
18. **Doctor Payment Tampering**: Patient tries to mark `/doctorAppointments/{appointmentId}` as `paymentStatus: 'paid'` without a verified `/paymentTransactions/{txId}` document owned by `request.auth.uid` -> `PERMISSION_DENIED`.
19. **Provider Self-Verification Spoofing**: Non-admin user tries to create `/technicians/{id}` with `verifiedByAdmin: true` -> `PERMISSION_DENIED`.
20. **Family Member Profile Isolation**: `familyMembers` stored inside `/users/{userId}` can only be read or updated by the owning verified user or `isAdmin()`.

