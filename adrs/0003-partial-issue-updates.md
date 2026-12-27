# 0003: Partial issue updates and conflict checks

- **Status:** Accepted
- **Date:** 2026-12-27

## Context

Changing an issue's status, priority or assignee means opening the full edit form. We want to change them in place.

The only way to update an issue is `PUT /api/issues/{id}`, which replaces every field without checking whether the issue has changed. If two people edit the same issue, the second save silently undoes the first. Quick edits would make this more common, because someone could change a status while another person has the form open.

## Decision

- **Quick edits:** add `PATCH /api/issues/{id}`, accepting only `status`, `priority` and `assignee`. Fields left out stay as they are. If two people change the same field, the last one wins.
- **Full saves:** `PUT` must include the `updatedAt` value the edit started from. If the issue has changed since, it is refused with status 409 and nothing is saved.
- **Status meanings:** Resolved means handled, with an outcome recorded. Closed means no further action, with no details needed. In the UI, choosing Resolved opens the existing resolve dialog, and every other status saves immediately.
- **Reopened issues:** keep the old resolution fields, but show them only while the issue is resolved or closed.

## Alternatives

- **Send quick edits through the existing `PUT`.** The simplest option, with no API change. Not chosen because each quick edit would rewrite the whole issue from a copy that could be a minute old.
- **Add only the check to `PUT`.** One update path, but a status change would be refused because someone fixed a typo in the description.
- **Use only `PATCH`, with no check.** Two people editing the details would still overwrite each other, and that is the text that is hardest to recreate.
- **Use `If-Match` and ETags.** The standard HTTP mechanism, but `updatedAt` is already in every response and does the same job with less code.
- **Clear the resolution when reopening.** Leaves cleaner data, but one misclick would destroy the record.

## Consequences

- Any script that calls `PUT /api/issues/{id}` must start sending `updatedAt`. We know of no such callers besides the frontend.
- Someone whose save is refused has to reapply their edit to the latest version. There is no merge tool.
- No migration is needed, because every update already sets `updated_at`.
- Events keep the same overwrite problem. They have no quick edits, so this decision doesn't cover them.
