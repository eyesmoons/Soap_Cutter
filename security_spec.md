# Security Specification — 切皂手账 Firestore Rules

## 1. Data Invariants

1. **Identity Integrity**: A `/leaderboard/{uid}` document can only be created or updated by `request.auth.uid == uid` with `email_verified == true` and `incoming().uid == uid`.
2. **Zero PII Exposure**: `/leaderboard/{uid}` and `/circles/{circleCode}` never store email, phone number, or address. Private user history lives strictly under `/users/{uid}/reliefRecords/{recordId}` readable and writable only by `uid`.
3. **Immutable Ownership & Timestamps**: `uid`, `ownerId`, `code`, and `createdAt` are strictly immutable after document creation. All `createdAt` and `updatedAt` timestamps must equal `request.time`.
4. **No Shadow Fields or Oversized Payloads**: Every `create` enforces `hasAll` + `hasOnly`, every `update` enforces action-scoped `affectedKeys().hasOnly(...)` wrapped by `isValid[Entity](incoming())`, and every string has strict `.size()` and regex bounds.
5. **No Blanket Scrapable Lists**: `/circles` disables `list` completely (exact `get` by invite code only). `/leaderboard` requires `resource.data.visibility == 'public'` on `list`. `/users/{uid}/reliefRecords` requires `isOwner(uid) && resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)

1. **Identity Spoofing on Leaderboard**: User A tries to `create` `/leaderboard/userB` with `uid: "userB"`.
2. **Ghost Shadow Field Injection**: User A updates `/leaderboard/userA` with an extra field `isAdmin: true` or `verifiedBadge: true`.
3. **Oversized DisplayName Resource Poisoning**: User A submits `displayName` of 500 characters (`> 32`).
4. **Unsafe Avatar URL Injection**: User A writes `avatarUrl: "javascript:alert(1)"` (fails `^(|https://.*)$`).
5. **Client-Forged Timestamp**: User A creates `/leaderboard/userA` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
6. **Immutable Field Tampering**: User A tries to modify `createdAt` or `uid` on an existing `/leaderboard/userA` document.
7. **Unverified Email Write**: User with `email_verified: false` tries to create a `/circles/MINT88` circle.
8. **Circle Hijacking**: User B tries to `update` `/circles/MINT88` owned by User A.
9. **Blanket Circle Scraping**: User A runs a `list` query on `/circles` to enumerate private friend circles.
10. **Cross-User Private Record Read**: User B attempts `get` or `list` on `/users/userA/reliefRecords`.
11. **Path ID Poisoning**: User A tries to create `/users/userA/reliefRecords/` with a 200-char ID containing invalid characters (`../hack`).
12. **Negative / Overflow Score Poisoning**: User A updates `/leaderboard/userA` with `totalBars: -5` or `totalBars: 9999999` or `favoriteSoapId: "invalid-soap"`.
