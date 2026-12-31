# Plan: light theme

- **Status:** Done
- **Decision:** [ADR 0006](0006-light-theme.md)
- **Issue:** [#19](https://github.com/jschlachter/terminus/issues/19)

## Goal

Every page is readable in a light and a dark theme, with text at 4.5:1 or better in both. The app follows the system setting unless someone picks a theme in the header menu.

**Out of scope:** API changes, page titles (the rest of [#15](https://github.com/jschlachter/terminus/issues/15)), the menu's other placeholder items, more themes, layout changes.

## Design

| Name | Light | Dark | Used for |
| --- | --- | --- | --- |
| `page` | gray-50 | gray-950 | page, header and field backgrounds |
| `surface` | white | gray-900 | cards, dialogs, menus |
| `raised` | gray-200 | gray-800 | selected tab, hover, tags, icon tiles |
| `line` | gray-200 | gray-800 | card borders and dividers |
| `line-strong` | gray-300 | gray-700 | field, button and menu borders |
| `ink-strong` | gray-950 | white | headings, hovered text |
| `ink` | gray-800 | gray-200 | normal text |
| `ink-muted` | gray-600 | gray-400 | hints, labels, times, placeholders |
| `<hue>-ink` | 800 shade | 300 shade | colored text and icons |

The hues are the 11 in use: red, orange, amber, yellow, emerald, teal, cyan, blue, indigo, violet and rose.

These shades come from measuring Tailwind's palette:

- **Gray text:** gray-500 fails on the dark page (4.16:1) and gray-400 fails on white (2.60:1), so muted text needs a different shade in each theme.
- **Colored text:** on its own 20% tint, the 700 shade fails in light for 7 of the 11 hues. The 800 shade is at least 5.6:1, and 300 on dark is at least 7.1:1.
- **Solid buttons:** white text fails on amber-600 (3.19:1) and emerald-600 (3.67:1), so solid buttons use the 700 shade and 800 on hover.

A trial build with this project's Tailwind and Vite confirmed that `light-dark()` works in `@theme`, including with opacity such as `bg-page/90`. It compiles to plain variables, so it adds no browser requirement.

## Tasks

Tasks 1 to 3 ship together. Until task 2 is finished, light mode is unreadable, so the root stays `color-scheme: dark` until task 3.

### 1. Define the colors
- [x] **Change:** in `web/src/index.css`, add the table above to `@theme` with `light-dark()`, and set `color-scheme: dark` on `:root`. Use `bg-page` for the body.
- **Verify:** `pnpm build` passes and the app looks the same as before.

### 2. Use them everywhere
- [x] **Change:** replace the gray, white and colored text classes, starting with the shared code: `styles.ts`, `fields.tsx`, `page.tsx`, `Modal.tsx`, `Menu.tsx` and `Layout.tsx`. Then do the remaining components and pages.
- Keep `text-white` only on solid colored backgrounds. Move solid buttons to the 700 and 800 shades.
- Replace the dark one-offs: `bg-indigo-950/*` for today on the calendar and `bg-emerald-950/20` and `bg-emerald-900/40` on the resolution card become tints of the 500 shade. The message at the bottom of the window needs an opaque background, so it uses `surface`. The hover `bg-white/2` in `EventRow.tsx` uses `raised`.
- Remove the `glow` styles and `scheme-dark`. Date and time fields follow the root's color scheme.
- In `Menu.tsx`, replace `hover:brightness-125`, which washes out text on light badges, with a hover that works in both themes.
- In `Markdown.tsx`, drop `prose-invert` and set the typography plugin's `--tw-prose-*` colors from the named ones, including quotes, bullets and table borders. Code blocks stay dark in both themes.
- **Verify:** existing tests pass. Search `web/src` for `gray-`, `text-white`, `-950` and `scheme-dark`, and account for each one left outside `index.css`.

### 3. Choose a theme
- [x] **Change:** in `index.css`, set `color-scheme: light dark` on `:root`, with `[data-theme=light]` and `[data-theme=dark]` narrowing it to one.
- Add `web/src/theme.ts`, modeled on `myName.ts`: a `useTheme` hook and a `setTheme` that saves the choice under `terminus.theme`, or removes it for System. Ignore any other stored value.
- In `UserMenu.tsx`, replace the "Appearance" placeholder with a labelled group of three `menuitemradio` buttons: System, Light and Dark. `UserMenu` also keeps `data-theme` on `<html>` in step with the choice, so other open tabs follow.
- In `index.html`, add an inline script that sets `data-theme` from the saved choice before the first paint.
- **Verify:** tests cover choosing Dark, the choice surviving a reload, returning to System (nothing stored, no attribute), and a change made in another tab.

### 4. Final check
- [x] **Change:** add the themes to the README's feature list. Add a rule to `CLAUDE.md`: use the named colors in `web/src/index.css`, not gray shades or colored text shades. Comment on #15 that only page titles remain, once the pull request is open.
- **Verify:** `pnpm test` and `pnpm build` pass in `web/`. In a real browser with a separate test database, go through every page, form, dialog and menu in both themes, and run an automated contrast check on each. Include badges of every kind, an issue with a Markdown table and code, field errors, and the header at 390 pixels wide.
- Check that a saved Light on a dark system, and the reverse, doesn't flash the other theme on reload, and that System follows a change made while the app is open. Choose a theme using only the keyboard.

## Notes from implementation

- The small weekday labels on the calendar were also dimmed by `opacity-80`, which failed in both themes, so it was removed.
- Colored text has one shade per theme, so links that got lighter on hover are now underlined instead.
- `gray-` remains in `styles.ts` only, for tints, dots, bars and borders. `text-white` remains only on solid buttons and today's date.

## Open questions

None. Approving the ADR settles moving the contrast half of #15 here and the small changes to the dark theme.
