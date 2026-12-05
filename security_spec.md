# Security Specification — Atelier Contine (Parent Portal + Creator Studio)

## 1. Data Invariants

1. **Public Catalog Isolation**: `/published_stories/{storyId}` contains zero PII and is publicly readable ONLY when `resource.data.isPublished == true`. Only the verified creator (`request.auth.token.email_verified == true && request.auth.token.email == 'grclawagent@gmail.com'`) can create, update, or delete published stories.
2. **Private Creator Workspace**: All documents under `/users/{uid}` (`children`, `stories`, `playlists`) require `isVerifiedOwner(uid)` plus `isCreator()` and a Master Gate check verifying `/users/{uid}` exists.
3. **Immutable Ownership & Timestamps**: `creatorId` / `ownerId` and `createdAt` cannot change after creation; `createdAt` and `updatedAt` must equal `request.time`.
4. **Strict Volumetric & Enum Bounds**: `language` must be in `['fr', 'en', 'zh']`, `mood` in `['bedtime', 'morning', 'adventure']`, `voiceName` in `['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']`, shadow fields are rejected via `keys().hasOnly(...)` / `affectedKeys().hasOnly(...)`.

## 2. Adversarial Test Payloads

1. Unauthenticated visitor attempting to write to `/published_stories/s1` -> `PERMISSION_DENIED`.
2. Non-creator authenticated user (`other@example.com`) attempting to publish or delete `/published_stories/s1` -> `PERMISSION_DENIED`.
3. Spoofed creator email with `email_verified: false` attempting write -> `PERMISSION_DENIED`.
4. Unauthenticated visitor querying `/published_stories` without `isPublished == true` filter -> `PERMISSION_DENIED`.
5. Unauthenticated visitor reading `/users/creatorUid/stories/draft1` -> `PERMISSION_DENIED`.
6. Publishing a story with `isPublished: false` into `/published_stories` -> `PERMISSION_DENIED`.
7. Shadow field injection (`priceCents: 0`) on `PublishedStory` -> `PERMISSION_DENIED`.
8. Invalid language (`language: 'es'`) on `StoryTemplate` or `PublishedStory` -> `PERMISSION_DENIED`.
