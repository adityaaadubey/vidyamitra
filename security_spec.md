# VidyaMitra AI Security Specification

## 1. Data Invariants
1. Every user document (`/users/{userId}`) and all subcollections (`conversations`, `messages`, `notes`, `quizAttempts`, `studyTasks`) are strictly private to the authenticated owner (`request.auth.uid == userId`) with verified email (`request.auth.token.email_verified == true`).
2. `userId` and `createdAt` are immutable after document creation.
3. Timestamps (`createdAt`, `updatedAt`) must match server `request.time`.
4. All IDs match `^[a-zA-Z0-9_\-]+$` and are at most 128 characters.
5. Every string and array field enforces explicit size bounds.
6. Messages inside `/users/{userId}/conversations/{convId}/messages/{msgId}` require the parent conversation to exist and belong to `userId`.
7. Completed quiz attempts are append-only historical records (no client mutation after creation; owner may delete).

## 2. The "Dirty Dozen" Attack Payloads
1. Unauthenticated read of `/users/alice`. -> DENIED
2. Authenticated user `bob` reading `/users/alice`. -> DENIED
3. Authenticated user `alice` writing `/users/alice` with `email_verified: false`. -> DENIED
4. Creating `/users/alice/notes/n1` with spoofed `userId: "bob"`. -> DENIED
5. Shadow field injection: adding `isAdmin: true` on `/users/alice`. -> DENIED
6. Mutating immutable `createdAt` or `userId` on `/users/alice/notes/n1`. -> DENIED
7. Client-forged timestamp `createdAt` != `request.time` on `/users/alice/studyTasks/t1`. -> DENIED
8. Oversized string poisoning: `content` > 20000 chars on `/users/alice/notes/n1`. -> DENIED
9. Oversized array poisoning: `subjects` > 16 entries on `/users/alice`. -> DENIED
10. Invalid document ID poisoning: `noteId` containing spaces or > 128 chars. -> DENIED
11. Orphaned message creation: creating message under nonexistent `convId`. -> DENIED
12. Mutating a terminal `quizAttempts` record after submission. -> DENIED
