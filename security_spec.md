# HANGUL AI Private — Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document under `/users/{userId}` (including `archive` and `history` subcollections) is readable and writable **only** by the verified authenticated user whose `request.auth.uid == userId`.
2. **Identity & Immutability**: `ownerId` must always equal `request.auth.uid` and `userId`, and `ownerId` + `createdAt` are immutable after creation.
3. **Server Timestamps**: `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
4. **No Shadow Fields**: Strict `hasAll` / `hasOnly` allowlists on create and `affectedKeys().hasOnly(...)` action branches on update.
5. **No PII Leakage**: User profile documents do not store `email` or `phone`; profile reads are still restricted solely to `isOwner(userId)`.
6. **Bounded Arrays & Strings**: Every string has `.size()` caps; `tags` capped at 20 items (first element validated as string if non-empty); `examples` capped at 20 items (first element validated as map if non-empty).
7. **Immutable Review History**: `/users/{userId}/history/{attemptId}` allows `create`, `get`, `list`, and `delete` by owner only; `update` is permanently denied.
8. **Parent Gate**: Subcollection creates under `archive` and `history` require a valid owner UID match and valid document ID regex `^[a-zA-Z0-9_\-]+$`.

## 2. Dirty Dozen Payloads (Must All Return PERMISSION_DENIED)
1. **Cross-user Read**: User A attempts `get` on `/users/userB`.
2. **Cross-user List**: User A attempts `list` on `/users/userB/archive`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` writes to `/users/{uid}`.
4. **Owner Spoofing**: User A creates `/users/userA/archive/item1` with `ownerId: "userB"`.
5. **Shadow Field Injection**: User A creates `/users/userA` with extra field `isAdmin: true`.
6. **Invalid ID Poisoning**: User A creates `/users/userA/archive/bad$id/..` (fails `isValidId`).
7. **Client Timestamp Forgery**: User A creates `/users/userA` with `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()`.
8. **Oversized String DoW**: User A writes `notes` with 5,000 characters (exceeds max 2,000).
9. **Invalid Category Enum**: User A creates archive item with `category: "hacked"`.
10. **Immutable Field Mutation**: User A updates `ownerId` or `createdAt` on an existing archive item.
11. **History Tampering**: User A attempts `update` on `/users/userA/history/att1`.
12. **Unbounded Array / Wrong Type**: User A writes `tags: [123]` or 25 tags (fails total array guarding).
