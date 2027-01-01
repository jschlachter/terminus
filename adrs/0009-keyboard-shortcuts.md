# 0009: Add keyboard shortcuts and a command menu

- **Status:** Accepted
- **Date:** 2026-12-31
- **Issue:** [#13](https://github.com/jschlachter/terminus/issues/13)

## Context

People who use Terminus all day reach for the mouse to do common things, such as adding an issue or searching.

Single-key shortcuts can be triggered by accident, especially with speech input. [WCAG 2.1.4](https://www.w3.org/WAI/WCAG21/Understanding/character-key-shortcuts) requires a way to turn them off or remap them.

## Decision

- **Single keys:** `C` creates an issue, `/` searches issues, `T`, `L` and `I` open Today, the calendar and the issue list, and `?` lists the shortcuts. They do nothing while someone is typing in a field or has a dialog open.
- **Command menu:** `⌘K` on a Mac and `Ctrl+K` elsewhere opens a menu of pages and actions that narrows as you type. It isn't a single-key shortcut, so it works in fields and can't be turned off.
- **Turning them off:** the list of shortcuts has one switch for all single keys. They are on by default.
- **What we store:** the switch, on the account, like the other preferences ([ADR 0007](0007-user-accounts.md)).
- **Without a keyboard:** the header menu opens both the command menu and the list of shortcuts.
- **No library:** the menu is built on the existing `Modal`.

## Alternatives

- **Shortcuts only, with no command menu.** The simplest option, but each new action would need its own key to remember.
- **Only shortcuts with a modifier key.** Needs no switch, but browsers already use most of these combinations.
- **Let people remap each key.** Also meets WCAG, but needs a settings screen and conflict checks for six keys.
- **Keep the switch in the browser.** Needs no API or database change. Not chosen because someone who uses speech input would have to find it again in every browser.
- **Use a library such as `cmdk`.** Saves some keyboard and screen reader code, but adds dependencies for a short, fixed list.

## Consequences

- The API and the `users` table get one new field.
- The keys follow the letters typed, not their position, so they work on any layout that can type them.
- The command menu doesn't search issues or events by title. `/` leads to the issue search.
