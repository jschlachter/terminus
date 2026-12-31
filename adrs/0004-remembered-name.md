# 0004: Remember a name in the browser, without a login

- **Status:** Superseded by [ADR 0007](0007-user-accounts.md)
- **Date:** 2026-12-27
- **Issue:** [#12](https://github.com/jschlachter/terminus/issues/12)

## Context

Terminus has no login, so it doesn't know who is using it. People type their name each time they report an issue in the full form. Issues added with quick add have no reporter at all. Seeing your own issues means finding your name in the assignee filter or keeping a bookmark.

Reporter and assignee are free text, and an assignee can be a team as well as a person.

## Decision

- **What we store:** one name per browser, chosen by the person using it, in `localStorage`. The server doesn't know about it.
- **What it does:** fills in Reporter on new issues and provides a "My issues" view. It is a default that people can change, and nothing requires it.
- **What it isn't:** proof of who someone is. It must never decide what a person can see or do, and nothing should present it as a verified record of who made a change.
- **"My issues":** the existing assignee filter set to that name. The URL holds the name itself, so a shared link shows everyone the same issues.

## Alternatives

- **Remember the last reporter typed.** The simplest option, with nothing to set up. Not chosen because reporting an issue for a colleague would silently change who you are.
- **A list of people in the database.** Gives consistent spelling and one place to rename someone, but adds a table, an API and upkeep. Suggesting names already in use covers most of the need.
- **Add a login.** The only real way to know who someone is. That is a much larger change, and convenience alone doesn't justify it.
- **Read the user from a reverse proxy.** Little work where a proxy already signs people in, but Terminus doesn't require one.

## Consequences

- No API or database change is needed.
- The name doesn't follow someone to another browser or device. On a shared computer, everyone gets the same name until someone changes it.
- "My issues" only finds the exact name, ignoring case. "Sam" doesn't match "Sam Lee". Suggesting names already in use makes a mismatch less likely.
- Changing the name doesn't update existing issues.
- If a login is added later, it replaces this name, and the stored value can be dropped.
