# Firestore Security Specification

## 1. Data Invariants
1. All `/lostItems/{itemId}` documents require an authenticated, email-verified user (`request.auth != null && request.auth.token.email_verified == true`).
2. Every document must belong to its creator (`ownerId == request.auth.uid`), and `ownerId` and `createdAt` are immutable after creation.
3. No personal identifiable information (names, phone numbers, student IDs) is permitted in the schema; `hasOnly(...)` rejects all unknown/shadow fields.
4. Initial `status` on creation must strictly be `'보관중'`.
5. Updates are restricted to transitioning `status` from `'보관중'` to `'반환 완료'` alongside `updatedAt == request.time`, locking the terminal `'반환 완료'` state.
6. Document IDs must pass `isValidId(itemId)` (`^[a-zA-Z0-9_\-]+$`, length 1..128), and all string fields have strict min/max length bounds.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated create/read on `/lostItems/item1`.
2. Authenticated create with `email_verified: false`.
3. Create with spoofed `ownerId` belonging to another user.
4. Create with shadow/PII field (`{ ..., studentId: "20260001" }` or `{ ..., phone: "010-0000-0000" }`).
5. Create with initial status `'반환 완료'` instead of `'보관중'`.
6. Create with client-forged `createdAt` timestamp not equal to `request.time`.
7. Create with oversized `itemName` (> 80 chars) or empty `itemName`.
8. Create with invalid document ID containing disallowed characters or > 128 chars.
9. Update attempting to modify `itemName`, `category`, or `foundLocation` (outside `affectedKeys().hasOnly(['status', 'updatedAt'])`).
10. Update attempting to revert status from `'반환 완료'` back to `'보관중'`.
11. Update attempting to change `ownerId` or `createdAt` (immortal fields).
12. List query without `where('ownerId', '==', uid)` attempting to read another user's records.
