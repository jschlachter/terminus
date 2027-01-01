# 0010: Mark what changed since you last saw it

- **Status:** Accepted
- **Date:** 2027-01-01
- **Issue:** [#11](https://github.com/jschlachter/terminus/issues/11)

## Context

Pages refresh every minute and say when they last did, but nothing points out which issues and events are new or different. People have to spot changes themselves.

The issue asks to mark changes "since the last visit". Terminus is often left open on a second monitor, so a visit has no clear end. Items store when they last changed, but not who changed them.

## Decision

- **Seen per item:** an item is marked until you open it. If it changes again after that, it is marked again.
- **Mark all as seen:** one action clears every mark, including those on other pages.
- **Your own changes:** creating or changing an item counts as seeing it, so your own work is never marked for you.
- **What we store:** on the server, for each account, the version of each item it last saw, and a time before which everything counts as seen. That time starts at registration, or at the upgrade for existing accounts, so nobody starts with everything marked.
- **API:** a separate operation returns the IDs of unseen items. Issues and events themselves stay the same for everyone.
- **Where:** a "New" or "Updated" badge on the issue list, the calendar and Today.

## Alternatives

- **One "last visit" time in the browser.** The simplest option, with no API or database change. Not chosen because a page that stays open never ends its visit, so marks would either never clear or clear before anyone looked. Each browser would also show different marks.
- **One "last seen" time per account, with only "Mark all as seen".** Needs no new tables. Not chosen because opening an item wouldn't clear its mark.
- **An `unseen` field on each issue and event.** Saves a request, but every query and response for an item would then depend on who asks, and clearing one mark would reload whole lists.
- **Record who made each change.** Would also allow "Updated by Sam", but needs more than marks do. Saving can mark the item as seen instead.

## Consequences

- Two new tables hold up to one row per account and item. Rows go away with the account or the item.
- Pages make one more small request every minute.
- Changing an issue's status from the list clears its mark, even if someone else's earlier change to it wasn't opened.
- A mark says that something changed, not what or by whom.
- Deleted items disappear without a mark.
