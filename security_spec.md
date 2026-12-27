# Security Specification (Phase 0)

## Data Invariants
1. A `/users/{userId}` document belongs strictly to `request.auth.uid == userId`, contains zero PII (`email`/`phone`/`address`), and cannot be listed by any user.
2. A `/clubs/{clubId}` document can only be created by a verified user setting `ownerUid == request.auth.uid` and `id == clubId` with valid server timestamps.
3. Access to `/clubs/{clubId}/players/{playerId}` and `/clubs/{clubId}/matches/{matchId}` requires verified membership in `/clubs/{clubId}/members/{request.auth.uid}`.
4. A user creating `/clubs/{clubId}/members/{memberUid}` may only create their own doc (`memberUid == request.auth.uid`) and may only claim `role == 'owner'` if the parent club's `ownerUid == request.auth.uid`.
5. `/clubs/{clubId}/matches/{matchId}` documents are append-only (`update: false`), must stamp `recordedByUid == request.auth.uid` and `createdAt == request.time`, and enforce bounded sizes on arrays/maps.

## Dirty Dozen Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/u1` -> denied (no auth).
2. Cross-user read/write to `/users/otherUid` or `list /users` -> denied (owner-only get, list disabled).
3. Unverified email (`email_verified: false`) writing to `/clubs/WICK42` -> denied (`isVerifiedUser()` gate).
4. Ghost field injection (`isAdmin: true` or `extra: 1`) on `/clubs/WICK42/players/p1` -> denied (`hasOnly` check).
5. Role escalation: non-owner creating `/clubs/WICK42/members/attackerUid` with `role: 'owner'` -> denied (`getAfter` club `ownerUid` check).
6. Reading `/clubs/WICK42/players/p1` or listing `/clubs/WICK42/matches` as a non-member -> denied (`isClubMember` Master Gate).
7. Poisoned long document ID (`'a'.repeat(500)`) on `/clubs/{clubId}/players/{playerId}` -> denied (`isValidId` check).
8. Spoofed `createdByUid` or `recordedByUid` pointing to another UID -> denied (`== request.auth.uid`).
9. Client-forged `createdAt` or `updatedAt` timestamp (not `request.time`) -> denied (`== request.time`).
10. Overriding immutable `createdAt` or `ownerUid` on `/clubs/WICK42` update -> denied (immutability + `affectedKeys().hasOnly()`).
11. Mutating or tampering with a completed `/clubs/WICK42/matches/m1` record via `update` -> denied (`allow update: if false`).
12. Deleting another member's match when caller is not the recorder and not the club owner -> denied (`recordedByUid == uid || isClubOwner`).
