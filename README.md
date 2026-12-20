# IdeasAndExecution — Web

IdeasAndExecution is a responsive web application for sharing ideas and collaborating on their implementation. This repository contains **one web application**: there are no separate Android or desktop application builds.

## Web-only scope

- One HTML/CSS/JavaScript codebase.
- Responsive layout for desktop browsers, tablets and mobile browsers.
- Firebase Authentication and Cloud Firestore.
- No Android package, native desktop wrapper, Electron or Capacitor build.

## Current web functionality

- Email/password registration and sign-in.
- Live ideas feed from Firestore.
- Idea publishing with title, description, category, technologies, desired outcome and tags.
- Search, category filtering, status filtering and sorting.
- Likes, comments, joining an idea and notifications.
- Multiple implementation submissions per idea, stored separately under `ideas/{ideaId}/implementations`.
- Legacy `solution` field remains readable for compatibility with existing posts.
- User profiles and profile editing.
- Light/dark theme.

## Run locally

Serve the project through an HTTPS-capable static host or a local web server. ES modules do not work reliably from `file://`.

The project intentionally does not use a Node.js build pipeline. Firebase SDK modules are loaded from Google's CDN.

## Firebase configuration

Check `js/firebase.js` before deployment. It contains the existing Firebase web configuration. Keep the same Firebase project to preserve current users and data.

Enable:
1. Firebase Authentication → Email/Password.
2. Cloud Firestore.
3. Firebase Storage only when the file-upload phase is implemented.

## Firestore data model — current and planned

### Existing collections

- `users/{uid}` — display name, email, bio, createdAt.
- `ideas/{ideaId}` — author fields, title, description, tags, likes, takers, comments count, legacy solution.
- `ideas/{ideaId}/comments/{commentId}` — comment content and author.
- `notifications/{notificationId}` — recipient, actor, type, text, related idea and read state.

### Added in this web phase

`ideas/{ideaId}` also supports:
- `category`: `programming | web | mobile | games | 3d | design | other`
- `technologies`: free-text technology/tool list
- `desiredOutcome`: expected result
- `implementationCount`: number of submitted implementations
- `status`: `open | in-progress | has-implementations | completed`

Each implementation is a separate document:

`ideas/{ideaId}/implementations/{implementationId}`

Fields:
- `byUid`
- `byName`
- `url` (HTTP/HTTPS only)
- `note`
- `createdAt`

This avoids overwriting the result when several contributors implement the same idea. Existing `solution` objects remain visible as legacy data.

## Security notes

Do not deploy permissive Firestore rules. Existing production rules are not included in this archive and must be reviewed before enabling the new implementation writes. Rules should enforce:
- authenticated reads/writes according to the product's visibility policy;
- author-only edits/deletes for ideas;
- author-only deletion of comments;
- implementation documents can only be created by the authenticated contributor named in `byUid`;
- implementation URLs must be HTTP/HTTPS;
- counters and project status cannot be arbitrarily edited by clients;
- profile updates are limited to the authenticated user's own document.

For production-grade integrity, move counter updates and reputation awards to trusted Cloud Functions rather than trusting client-supplied values.

## Development roadmap

1. **Foundation and core ideas** — categories, project metadata, multiple implementation records, compatibility with existing data.
2. **Project detail pages** — dedicated project route, progress timeline, reviews and owner selection of a preferred implementation.
3. **Profiles and discovery** — skills, links, follow/unfollow and saved ideas.
4. **Teams and task board** — invitations, roles, tasks and progress.
5. **Messaging and notification center** — conversations, read states and event notifications.
6. **Reputation and competitions** — verified contribution events, achievements, leaderboards and contests.
7. **Moderation and security** — reports, blocks, admin workflows, Storage rules and abuse controls.
8. **Personalization** — profile-synced themes, accent palettes, density and card preferences.

Features listed in the roadmap are not represented as completed until their data model, UI and authorization rules are implemented and tested.

## Validation performed for this phase

- JavaScript syntax checked with `node --check`.
- Direct DOM IDs referenced by `feed.js` checked against `index.html`.
- Archive structure and relative stylesheet/script paths checked.
- Live Firebase behavior still requires testing against the owner's Firebase project and its actual Security Rules.
