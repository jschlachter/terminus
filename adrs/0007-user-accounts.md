# 0007: Add accounts with a username and password

- **Status:** Accepted
- **Date:** 2026-12-31
- **Related:** supersedes [ADR 0004](0004-remembered-name.md), changes where [ADR 0006](0006-light-theme.md) stores the theme, and comes before [#34](https://github.com/jschlachter/terminus/issues/34)

## Context

Terminus has no login. Anyone who can reach it can read, change and delete everything, and it only knows people by a name saved in their browser. We want people to create their own accounts and keep their preferences on them.

Three things limit the design:

- Terminus can't send email, so it can't verify addresses or send reset links.
- It is served over plain HTTP today. An HTTPS reverse proxy is planned, but isn't there yet.
- Only the web app calls the API.

## Decision

- **Accounts:** people register with a first name, last name, username, email address and password, and are signed in right away. Either the username or the email address works for signing in.
- **Usernames:** 3 to 30 lowercase letters, numbers, hyphens and underscores, starting with a letter or number. They can't be changed, so that future @mentions keep working.
- **Who can register:** anyone, unless the server has a `SIGNUP_CODE`. Then they need the code too.
- **What needs signing in:** every API operation, unless it is explicitly marked public. Only registering and signing in are. The app's own files and the API reference stay public, as they contain no data.
- **Permissions:** everyone who is signed in can do the same things. There are no roles.
- **Passwords:** 12 to 128 characters, hashed with Argon2id. Length is the only rule.
- **Password strength:** a meter shows how easy a new password is to guess, and how to improve it. It advises and never blocks. The check runs in the browser with [zxcvbn-ts](https://github.com/zxcvbn-ts/zxcvbn), so the password isn't sent anywhere for it.
- **Sessions:** a random token in an `HttpOnly`, `SameSite=Lax` cookie, with only its hash stored in PostgreSQL. A session ends after 30 days or on signing out. The cookie is also `Secure` when the request came over HTTPS, directly or through a proxy that sets `X-Forwarded-Proto`.
- **Forgotten passwords:** whoever runs the server uses `terminus reset-password <username>`, which prints a temporary password.
- **Preferences:** theme, start page and default issue view, stored on the account. The browser keeps a copy of the theme, so that pages open in the right one.
- **Names on issues:** reporter and assignee stay free text. The account's full name replaces the remembered name for filling in Reporter and for "My issues".

## Alternatives

- **Sign in at the reverse proxy.** The least code, as the proxy would handle passwords. Not chosen because there is no proxy yet, and people should be able to register themselves.
- **One shared password.** The simplest way to keep others out, but it can't tell people apart or hold their preferences.
- **Signed tokens (JWT) instead of stored sessions.** Saves a database lookup per request, but signing out or changing a password wouldn't end a session that is already open.
- **Require capitals, numbers and symbols.** Needs no library, but it accepts "Password123!" and refuses "copper lantern drifts north". The strength library rates them 1 and 4 out of 4.
- **Link reporter and assignee to accounts.** Makes renames and "My issues" reliable. Not chosen for now because assignees can be teams, and existing issues name people who may never have an account.

## Consequences

- Until HTTPS is in place, passwords and session cookies cross the network unencrypted. Terminus must stay on a trusted network until then.
- Without a `SIGNUP_CODE`, signing in shows who someone is but keeps nobody out.
- Nothing proves that an email address belongs to the person who entered it, so it must not be used to grant access.
- Names on issues are still not proof of who made a change, because anyone can edit them.
- "My issues" matches the full name. Issues assigned to "Sam" don't show up for "Sam Lee", and changing a name doesn't update existing issues.
- Registering reveals whether a username or email address is taken, and too many failed sign-ins reveals that an account exists. We accept this for a team tool.
- Someone can keep an account from signing in by repeatedly entering wrong passwords for it. This lasts a minute at a time and doesn't affect sessions that are already open.
- The strength library is about 1.7 MB because it includes lists of common passwords and words. Only the forms that set a password load it.
- Someone can ignore the meter and choose a weak password of 12 characters or more.
- Everyone has to register after the update, and anything that calls the API without signing in stops working.
