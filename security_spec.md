# Silicon Age — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **User Profile Ownership**: `/users/{userId}` can only be read, created, updated, or deleted by the authenticated verified user whose `request.auth.uid == userId`. No user can read another user's email or profile (PII isolation).
2. **Save Slot Relational Integrity**: `/users/{userId}/saves/{slotId}` belongs strictly to `/users/{userId}`. Its `ownerId` must equal `userId` and `request.auth.uid`, and the parent `/users/{userId}` document must exist on create (`exists()`).
3. **Strict Schema & Bounds**: Every string has an explicit `.size()` upper bound; every array (`activeAbilities`, `unlockedAbilities`, `inventoryKeys`, `inventoryCounts`) has bounded length and element type checks; numeric fields have realistic RPG bounds (`level` 1..99, `hp >= 0`, etc.); `createdAt` is immutable and strictly equal to `request.time` on creation; `updatedAt == request.time` on every write.
4. **No Shadow Fields**: `hasAll` + `hasOnly` on create, and `affectedKeys().hasOnly(...)` on update.

## 2. The Dirty Dozen Adversarial Payloads
1. Unauthenticated read of `/users/u1` -> PERMISSION_DENIED
2. Cross-user read of `/users/u2` by `u1` -> PERMISSION_DENIED
3. Unverified email (`email_verified: false`) writing `/users/u1` -> PERMISSION_DENIED
4. Creating `/users/u1` with spoofed `uid: "u2"` -> PERMISSION_DENIED
5. Creating `/users/u1` with ghost field `role: "admin"` -> PERMISSION_DENIED
6. Updating `/users/u1` with forged `createdAt` -> PERMISSION_DENIED
7. Creating `/users/u1/saves/slot_1` without parent `/users/u1` existing -> PERMISSION_DENIED
8. Creating `/users/u1/saves/../../evil` (invalid ID) -> PERMISSION_DENIED
9. Creating `/users/u1/saves/slot_1` with `ownerId: "u2"` -> PERMISSION_DENIED
10. Creating `/users/u1/saves/slot_1` with 100KB `slotName` -> PERMISSION_DENIED
11. Updating `/users/u1/saves/slot_1` with `activeAbilities` of length 50 -> PERMISSION_DENIED
12. Listing `/users/u2/saves` as `u1` -> PERMISSION_DENIED
