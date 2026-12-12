# Security Specification — Cairn Focus Tracker

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document in `/users/{userId}`, `/users/{userId}/tags/{tagId}`, and `/users/{userId}/sessions/{sessionId}` is exclusively readable and writable by the verified authenticated user whose `request.auth.uid == userId` and `data.ownerId == request.auth.uid`.
2. **Master Gate Parent Existence**: Subcollection writes (`/tags/{tagId}` and `/sessions/{sessionId}`) require the parent `/users/{userId}` document to exist.
3. **Verified Identity**: All writes require `request.auth.token.email_verified == true`.
4. **Immutable Outcome & Audit Fields**: Once a `FocusSession` is created with terminal `status` (`completed` or `abandoned`), `ownerId`, `status`, `durationMinutes`, `targetMinutes`, `stoneType`, `dateKey`, `startedAtMs`, and `createdAt` are immutable. Updates may only modify `taskTitle`, `tags`, and `updatedAt`.
5. **Bounded Strings & Arrays**: Every string enforces explicit `.size()` min/max bounds; `session.tags` is strictly bounded to `<= 5` items with first-element type and length checks.
6. **Server Temporal Integrity**: `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.
7. **ID Poisoning Prevention**: Every single-document path ID (`userId`, `tagId`, `sessionId`) must match `^[a-zA-Z0-9_\\-]+$` and `<= 128` chars.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Session Read**: Anonymous client attempts `get` on `/users/alice/sessions/s1`.
2. **Cross-User Spoofed Owner**: Authenticated `bob` attempts `create` on `/users/alice/sessions/s2` with `ownerId: "alice"`.
3. **Mismatched Owner Field**: Authenticated `alice` attempts `create` on `/users/alice/sessions/s3` with `ownerId: "bob"`.
4. **Unverified Email Write**: Authenticated `alice` with `email_verified: false` attempts `create` on `/users/alice`.
5. **Shadow Ghost Field Injection**: Authenticated `alice` sends extra field `isAdmin: true` on `/users/alice` create.
6. **Orphaned Subcollection Write**: Authenticated `alice` creates `/users/alice/tags/t1` before `/users/alice` exists.
7. **ID Poisoning**: Authenticated `alice` creates `/users/alice/tags/bad$id..with..spaces` (invalid regex / oversized ID).
8. **Tag Array Overflow**: Authenticated `alice` creates session with 6 tags (`tags.size() > 5`).
9. **Value Poisoning on Update**: Authenticated `alice` updates `taskTitle` on a session with a 500-character string or non-string boolean.
10. **Terminal Outcome Tampering**: Authenticated `alice` attempts to update `status` from `"abandoned"` to `"completed"` or inflate `durationMinutes`.
11. **Backdated Timestamp**: Authenticated `alice` creates a session with a client-supplied past timestamp instead of `request.time`.
12. **Blanket List Query Scraping**: Authenticated `bob` attempts `list` on `/users/alice/sessions`.
