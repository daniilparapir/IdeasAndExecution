# Product and technical architecture

## Product rule

IdeasAndExecution is a **web-only** product. Desktop and mobile are responsive breakpoints of the same website, not separate applications.

## Core entities

- User: identity, profile, skills, links, preferences, reputation.
- Idea / Project: original proposal, owner, category, technology needs, desired outcome, status and progress.
- Implementation: one contributor's independent result for one project.
- Comment: discussion item linked to an idea/project.
- Team: project membership, roles and invitations.
- Task: work item linked to a project and optionally assigned to a team member.
- Follow: directed user-to-user relationship.
- Bookmark: user-to-idea relationship.
- Conversation / Message: private communication.
- Notification: event delivered to a user.
- Report / Block: trust and safety records.
- Achievement / ReputationEvent: auditable contribution history.
- Contest / Submission / Vote: time-bounded challenge and community selection.

## Recommended Firestore layout

```text
users/{uid}
  preferences/{...} (or preferences map on user document)
  followers/{uid}
  following/{uid}
  bookmarks/{ideaId}

ideas/{ideaId}
  comments/{commentId}
  implementations/{implementationId}
  members/{uid}
  tasks/{taskId}
  events/{eventId}
  invitations/{invitationId}
  reports/{reportId}

conversations/{conversationId}
  members/{uid}
  messages/{messageId}

notifications/{notificationId}
reputationEvents/{eventId}
achievements/{achievementId}
contests/{contestId}
  submissions/{submissionId}
  votes/{uid}
```

## Data integrity

Client-side UI is not an authorization boundary. Every write must be constrained by Firestore/Storage Rules. High-trust operations (reputation awards, contest winner selection, counters, moderation actions and invitation acceptance) should be validated by trusted Cloud Functions or another server-side environment.

## Compatibility and migration

The current application has a legacy `ideas/{id}.solution` object. New implementations are stored as independent documents in `ideas/{id}/implementations/{implementationId}`. Existing posts are not rewritten automatically. A later migration can import each legacy solution into the subcollection after verifying its shape and author identity.

## Delivery sequence

Deliver one coherent vertical slice at a time: data model → UI → authorization → error handling → regression checks. Do not expose a navigation item as functional until its workflow is implemented end-to-end.
