# Plan: keyboard shortcuts and a command menu

- **Status:** Done
- **Decision:** [ADR 0009](0009-keyboard-shortcuts.md)
- **Issue:** [#13](https://github.com/jschlachter/terminus/issues/13)

## Goal

From any page, people can create an issue, search issues, go to another page and see the available shortcuts without a mouse. Single-key shortcuts can be turned off, and stay off in other browsers.

**Out of scope:** remapping keys, shortcuts for single issues or events, moving through lists by key, finding issues or events by title in the command menu, shortcuts on the sign-in pages.

## Design

| Key | Does | While typing or in a dialog | Can be turned off |
| --- | --- | --- | --- |
| `C` | Opens the "New issue" dialog | Ignored | Yes |
| `/` | Goes to the issue search box | Ignored | Yes |
| `T` | Goes to Today | Ignored | Yes |
| `L` | Goes to the calendar, as `C` is taken | Ignored | Yes |
| `I` | Goes to the issue list, in the account's preferred view | Ignored | Yes |
| `?` | Lists the shortcuts | Ignored | Yes |
| `⌘K` or `Ctrl+K` | Opens the command menu | Works in fields, ignored in dialogs | No |

The command menu lists: New issue, New event, Search issues, Today, Calendar, Issues, My issues, Profile and preferences, Keyboard shortcuts, Sign out.

## Tasks

### 1. Store the preference
- [x] **Change:** add a migration with `single_key_shortcuts boolean NOT NULL DEFAULT true` on `users`. Add it to `PatchUser` in `internal/db/queries.sql`, and as `singleKeyShortcuts` to `User` and `UserPatch` in `internal/api/me.go`. Regenerate the sqlc code and `web/src/api-types.ts`, and add the field to `sam` in `web/src/testing.ts`.
- `internal/db/sqlc.yaml` maps an optional boolean to `*bool`, as it does for text.
- The migration is `00004`, because the time zone work (ADR 0008) merged first with `00003`.
- **Verify:** extend the existing test for changing preferences: the value is on for a new account, false is saved, and changing something else leaves it alone.

### 2. Shortcuts and the list of them
- [x] **Change:** handle the keys in one `keydown` listener in `App` in `web/src/components/Layout.tsx`, or a component next to it. Match `event.key`, so the layout doesn't matter. Ignore an event that is already handled, repeats, has another modifier, comes from an input, textarea, select or editable element, or happens while a `dialog[open]` exists. Only `⌘K`/`Ctrl+K` skips the field check. On a Mac only `⌘K` counts, as `Ctrl+K` deletes text there.
- The single keys are also ignored while focus is in an open menu, where a letter looks like a way to choose an item and the item would be gone when focus returns.
- `C` goes through the same code as the "New issue" button in `QuickAdd.tsx`, including clearing an old error, and keeps the draft.
- `/` focuses the search box if the issue list is open, keeping its filters. Elsewhere it opens `issuesPath(me)` and focuses the box there. Going back to the list later must not take focus. Prevent the key's default action, so `/` isn't typed.
- Add a dialog that lists the shortcuts, with the switch for single keys. It saves right away with `usePatchMe` and shows an error in the dialog if that fails. Replace the "Keyboard shortcuts" placeholder in `UserMenu.tsx` with a button that opens it, so it can be reached when the keys are off.
- **Verify:** tests through the real routes: each key does its job; typing `c`, `/` and `?` in a field only types; keys do nothing behind an open dialog; turning the switch off stops the single keys but not the command menu, and it can be turned on again from the header menu.

### 3. Command menu
- [x] **Change:** add a component on top of `Modal.tsx`: a text field (`role="combobox"`) above a `listbox`, with `aria-activedescendant` for the selected command. Typing narrows the list to names that contain every word. Up and Down move and wrap, Enter runs, Escape closes, and a click runs. Show each command's key beside it while single keys are on, and say so when nothing matches.
- Close the menu before running a command, so focus returns to the page before another dialog opens.
- Add "Command menu" to the header menu.
- **Verify:** tests: open it, type part of a name, press Enter and land on the page; "New issue" opens its dialog; on a form with unsaved changes, choosing a page still asks first.

### 4. Final check
- [x] **Change:** add the shortcuts and the command menu to the README's feature list.
- **Verify:** `go vet ./... && go test ./...` with `TEST_DATABASE_URL` set, and `pnpm test && pnpm build` in `web/`. In a real browser with a separate test database, use every shortcut and command with only the keyboard, and check where focus goes after closing each dialog. Turn single keys off, reload, and check that they stay off. Check both dialogs in both themes and at 390 pixels wide.

## Open questions

None.
