# Silicon Age 2.5D — Firestore Security Specification

## 1. Data Invariants
1. **PII Isolation**: `/users/{userId}` holds `email` and `displayName` and is strictly readable/writable ONLY by `request.auth.uid == userId`; `allow list: if false`.
2. **Account Ownership & Master Gate**: `/users/{userId}/characters/{slotId}` and `/users/{userId}/saves/{slotId}` require `ownerId == request.auth.uid == userId` and `exists(/databases/$(database)/documents/users/$(userId))`.
3. **Multiplayer Non-PII Isolation**: `/world_presence/{userId}` contains zero PII (only avatar transform, animation state, and gear IDs). Authenticated players can list active players (`resource.data.active == true`), and only `request.auth.uid == userId` can create, update, or delete their own presence record.
4. **Immutable Ownership & Timestamps**: `ownerId`, `uid`, `slotIndex`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. **Strict Schema & Bounds**: Every string validates `.size()`, every enum validates `in [...]`, every numeric coordinate/level validates range, and shadow fields are blocked via `hasOnly(...)`.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated read of `/world_presence`**: `request.auth == null` -> DENIED.
2. **Cross-user PII read on `/users/{otherUid}`**: authenticated user reading another UID's profile -> DENIED.
3. **List scraping `/users`**: `list /users` -> DENIED (`allow list: if false`).
4. **Identity spoofing on character create**: `ownerId: "victimUid"` inside `/users/attackerUid/characters/slot_0` -> DENIED.
5. **Orphaned character write**: creating `/users/{uid}/characters/slot_0` before `/users/{uid}` exists -> DENIED (Master Gate `exists(...)`).
6. **Shadow field injection on character update**: adding `isAdmin: true` -> DENIED (`affectedKeys().hasOnly(...)` + `isValidCharacterSlot`).
7. **Immutable field mutation**: changing `slotIndex` or `createdAt` during character update -> DENIED.
8. **Invalid enum poisoning**: setting `armorId: "god_mode_armor"` or `region: "admin_room"` -> DENIED.
9. **ID poisoning**: document ID `slotId` containing 500 junk characters or spaces -> DENIED (`isValidId`).
10. **Presence spoofing**: User A updating `/world_presence/userB` -> DENIED (`isOwner(userId)`).
11. **Unscoped presence list**: querying `/world_presence` without `where('active', '==', true)` -> DENIED (`resource.data.active == true`).
12. **Client timestamp forgery**: passing a backdated client timestamp instead of `serverTimestamp()` -> DENIED (`incoming().updatedAt == request.time`).
