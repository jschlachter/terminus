# Plan: remember who I am in this browser

- **Status:** Done
- **Decision:** [ADR 0004](0004-remembered-name.md)
- **Issue:** [#12](https://github.com/jschlachter/terminus/issues/12)

## Goal

People set their name once per browser. After that, new issues have a reporter without typing it, and one click shows the issues assigned to them. The full issue form suggests names and tags already in use.

**Out of scope:** login, API changes, the placeholder menu, issues you reported as a view, the "Resolved by" default (it stays the assignee), the "Today" page.

## Tasks

### 1. Set and change the name
- [x] **Change:** store the trimmed name in `localStorage` and share it with the app through a `useMyName` hook. Clearing the name removes it.
- Add a button to the header's top row in `web/src/components/Layout.tsx`, beside the placeholder menu. It reads "Set your name", or shows the name once it's set, shortened if it's long.
- The button opens a small dialog with one field, suggesting names already used as reporter or assignee. Explain in one sentence that the name is saved in this browser only and isn't a login.
- **Verify:** tests cover setting, changing and clearing the name, and the name surviving a reload. Check the header at 390 pixels wide with a long name.

### 2. Fill in Reporter
- [x] **Change:** start Reporter with the name in the new issue form, where it can be edited. Editing an existing issue never fills it in.
- Until someone edits it, Reporter follows a name changed from the header.
- In quick add, save the name as the reporter and show "Reported by <name>" in the dialog, so it isn't a surprise. Without a name, quick add works as it does today. "More details" carries on to the form, where the reporter can be changed.
- **Verify:** tests cover quick add with and without a name, the new issue form, and editing an issue that has no reporter.

### 3. My issues
- [x] **Change:** add a "My issues" button to the toolbar in `web/src/pages/IssueListPage.tsx`. It sets the `assignee` parameter to the name, and pressing it again clears that filter. It appears pressed whenever the filter matches the name, ignoring case.
- If no name is set, open the name dialog, then apply the filter once a name is saved.
- **Verify:** tests cover turning it on and off, the pressed state from a bookmarked URL, and pressing it without a name.

### 4. Suggest names and tags in the full form
- [x] **Change:** in `web/src/components/IssueForm.tsx`, suggest known names for Reporter and Assignee, and known tags in `TagInput`, leaving out tags already added. Use `<datalist>`, as quick add does. Choosing a tag adds it right away, without a second Enter.
- Everywhere tags or names are suggested, including quick add, the assignee on the issue page and the name dialog, show at most 5: those starting with the typed text, then those containing it, most used first within each group. With nothing typed, show the 5 most used. The assignee filter on the issue list still lists everyone.
- **Verify:** extend the tag input tests to cover adding a suggested tag, and test the limit and order. In a browser, confirm that choosing a suggestion works with both mouse and keyboard.

### 5. Final check
- [x] **Change:** mention the remembered name and "My issues" in the README's feature list, and say that the name is not a login.
- **Verify:** `pnpm test` and `pnpm build` pass in `web/`. Go through setting a name, adding an issue and opening "My issues" with only the keyboard.

## Open questions

None.
