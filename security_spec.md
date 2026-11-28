# Smart Study Hub — Security Specification (Phase 0)

## 1. Data Invariants

1. **Owner Exclusivity**: Only the verified Owner (`request.auth.token.email == 'mistertech9999999@gmail.com'` with `email_verified == true`, or a trusted document in `/admins/{uid}`) may create, update, publish, unpublish, or delete curriculum metadata, materials, tests, questions, and upload logs.
2. **Draft Isolation**: Materials, tests, and test questions with `status == 'draft'` are unreadable (`get` and `list`) by non-Owner users, including authenticated students.
3. **Self-Role Escalation Block**: On `/users/{userId}`, non-Owner users can only create profiles with `role == 'student'` and cannot modify `role` on update.
4. **PII Isolation**: User email addresses reside exclusively under `/users/{userId}/private/{docId}` and are readable/writable only by the owning user or the Owner.
5. **Student Progress Isolation**: Student progress, completed chapters, and test attempts under `/users/{userId}/...` can only be read or modified by that exact `userId` (or read by the Owner).
6. **Temporal & Identity Integrity**: All `createdAt`, `updatedAt`, `submittedAt`, and `completedAt` fields must equal `request.time` on creation/update, and `ownerId`/`uid`/`createdAt` remain immutable after creation.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Self-Role Escalation**: Student sends `role: 'owner'` when creating `/users/{uid}`. -> `PERMISSION_DENIED`.
2. **Role Mutation Update**: Student updates `/users/{uid}` changing `role` from `'student'` to `'owner'`. -> `PERMISSION_DENIED`.
3. **Unverified Email Spoof**: User with `email: 'mistertech9999999@gmail.com'` and `email_verified: false` attempts to write `/materials/mat1`. -> `PERMISSION_DENIED`.
4. **Draft Material Scrape**: Student calls `list` or `get` on `/materials` where `status == 'draft'`. -> `PERMISSION_DENIED`.
5. **Student Material Upload**: Student attempts to create `/materials/mat1` with `ownerId: studentUid`. -> `PERMISSION_DENIED`.
6. **Shadow Ghost Field Injection**: User includes `isVerifiedAdmin: true` in `/users/{uid}/progress/mat1`. -> `PERMISSION_DENIED` (`hasOnly` blocks ghost fields).
7. **Cross-Student Progress Tampering**: Student A attempts to write `/users/studentB/testAttempts/att1`. -> `PERMISSION_DENIED`.
8. **Client-Forged Timestamp**: Owner or student attempts to write `createdAt: '2020-01-01T00:00:00Z'` instead of server timestamp (`request.time`). -> `PERMISSION_DENIED`.
9. **Path ID Poisoning**: User attempts to write document ID `../../etc/passwd` or a 500-char string. -> `PERMISSION_DENIED` (`isValidId` blocks invalid IDs).
10. **PII Cross-Read**: Student A attempts to `get` `/users/studentB/private/info`. -> `PERMISSION_DENIED`.
11. **Test Attempt Mutability**: Student attempts to `update` a submitted `/users/{uid}/testAttempts/att1` score from 40 to 100. -> `PERMISSION_DENIED` (test attempts are immutable once submitted).
12. **Upload History Tampering**: Student attempts to read or write `/uploadHistory/log1`. -> `PERMISSION_DENIED`.
