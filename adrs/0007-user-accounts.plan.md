# Plan: user accounts

- **Status:** Done
- **Decision:** [ADR 0007](0007-user-accounts.md)

## Goal

People create an account, sign in and out, and set their profile and preferences. Nobody can read or change events and issues without signing in.

**Out of scope:** roles, email of any kind, deleting accounts, changing usernames, linking issues to accounts, @mentions, time zones ([#34](https://github.com/jschlachter/terminus/issues/34)), setting up the reverse proxy, and the menu's "Keyboard shortcuts" and "Help & feedback" placeholders.

## Design

### Data

A new migration, `00002_accounts.sql`, adds two tables:

- **`users`:** `id`, `username`, `email`, `first_name`, `last_name`, `password_hash`, `theme` (`system`, `light`, `dark`), `start_page` (`today`, `calendar`, `issues`), `issue_view` (`all`, `mine`), `created_at` and `updated_at`. `username` is unique, as is `lower(email)`. Checks limit the three preferences to their values, as for issue status.
- **`sessions`:** `token_hash` (primary key), `user_id` (deleted with the user), `password_hash` and `expires_at`. The hash is the user's when the session started, and the session is only valid while they match. Otherwise a sign-in that overlaps a password reset could leave a session open.

### API

| Operation | Purpose | Sign-in |
| --- | --- | --- |
| `POST /api/auth/register` | Create an account and start a session | No |
| `POST /api/auth/login` | Start a session, with `login` (username or email) and `password` | No |
| `POST /api/auth/logout` | End this session and clear the cookie | Yes |
| `GET /api/me` | Your profile and preferences | Yes |
| `PATCH /api/me` | Change some of them, but not the username | Yes |
| `POST /api/me/password` | Change your password, given the current one | Yes |

- Every operation requires the session cookie by default, through the OpenAPI document's `Security`. A public operation has an empty `Security` list. One Huma middleware reads the same setting, so the documentation and the check can't disagree. A trial confirmed this works, and that `/api/docs` and `/api/openapi.json` stay public.
- A missing or expired session gets 401. So does a failed sign-in, with the same message for an unknown account and a wrong password.
- A taken username or email address, a wrong sign-up code and a wrong current password get 422 with the field's location, so that the forms can show the error beside the field.

### Pages

- `/login` and `/register` have no app header. `/profile` holds the profile, preferences and password.
- Today moves from `/` to `/today`, and `/` sends people to their start page. Otherwise the Today tab would be unreachable for anyone who starts elsewhere.

## Tasks

All tasks ship in one pull request. Between tasks 2 and 4 the web app can't load any data.

### 1. Accounts and passwords
- [x] **Change:** add the migration and the queries in `internal/db/queries.sql`, then run `go generate ./internal/db`.
- Add `internal/auth` with functions to hash and check a password, using `golang.org/x/crypto/argon2` with 19 MiB of memory, 2 iterations and 1 thread. Store the parameters and salt with the hash. Run at most 4 hashes at once, so that many sign-ins can't use up the server's memory.
- Add `terminus reset-password <username>` in `cmd/terminus/main.go`. It sets a random password, ends all of that user's sessions in the same SQL statement, and prints the password.
- **Verify:** tests cover a right and a wrong password. A database test covers the reset: the old password and sessions stop working, the new password works, and an unknown username is an error.

### 2. Sessions and required sign-in
- [x] **Change:** add `internal/api/auth.go` with the register, login and logout operations and the middleware, which puts the signed-in user in the request context. Pass the sign-up code from `SIGNUP_CODE` in `cmd/terminus/main.go` to `api.New`, and compare it in constant time.
- Lowercase the username before saving it. Find a taken username or email address from the database's unique constraint error, not a separate query, so that two people registering at once can't both succeed.
- Generate a 32-byte token and store its SHA-256 hash. Delete expired sessions whenever someone signs in.
- After 5 wrong passwords in a row for an account, refuse more attempts for a minute with 429. Count in memory by account, as every address will look the same behind the proxy. A restart clears the counts.
- Never log passwords, tokens or the sign-up code.
- **Verify:** give the existing API tests a signed-in handler. New tests cover:
  - Every operation in the OpenAPI document returns 401 without a session, except register and login. This catches a future operation left public by mistake.
  - Registering and signing in, by username and by email address in a different case.
  - Taken usernames and email addresses, and a missing or wrong sign-up code when one is set.
  - Signing out makes the old cookie useless, and an expired session is refused.
  - The limit on wrong passwords, and that a right password works again afterward.
  - The cookie's attributes, with and without `X-Forwarded-Proto: https`.

### 3. Profile and preferences API
- [x] **Change:** add `internal/api/me.go` with the three `/api/me` operations. `PATCH` leaves out fields that don't change, as for issues ([ADR 0003](0003-partial-issue-updates.md)). Changing the password ends the user's other sessions in the same SQL statement and keeps the current one. Wrong current passwords count toward the same limit as sign-ins.
- Add the new types to `TestOperationsAreDocumented`, then run `pnpm generate:api`.
- **Verify:** tests cover changing one field without affecting the others, refusing blank names and a taken email address, that one user's change doesn't affect another, and changing the password with a second session open.

### 4. Sign in, register and sign out
- [x] **Change:** add `LoginPage` and `RegisterPage`, using the fields in `web/src/components/fields.tsx` and `autocomplete` values that password managers understand. Don't trim passwords.
- The sign-up code field is always shown on the registration form, as optional, with the hint "if your team uses one".
- Add a `PasswordField` component for choosing a new password, used here and on the profile page in task 5. It has:
  - The hint "At least 12 characters. A few unrelated words work well."
  - A second field to confirm the password. The form isn't sent until both match.
  - A "Show password" button for both fields, so people can check a long one.
  - A strength bar with a word beside it, from "Very weak" to "Strong", so it doesn't rely on color. Below it are the library's warning and suggestions. Screen readers hear changes once typing pauses. Under 12 characters, it says that the password is too short instead of rating it.
- Rate the password with `@zxcvbn-ts/core`, `language-common` and `language-en`, loaded with a dynamic import when the field first gets focus. Pass it the names, username and email address, plus "terminus", so that passwords built from them score low. If the library fails to load, leave out the meter; the form still works.
- Add a `meQuery` to `web/src/api.ts`. `Layout.tsx` waits for it, and sends people who aren't signed in to `/login?next=<page>`. After signing in they return to that page. Accept `next` only if it stays on this site.
- If a session ends while the app is open, keep the page and show "You've been signed out" with a link that opens sign-in in a new tab. Redirecting would lose a half-written issue. Any 401 from another request refetches `meQuery`, which decides whether to show this.
- Make "Sign out" in `UserMenu.tsx` work. It also clears the query cache, so the next person on that browser doesn't see the last one's data. It opens a small `/sign-out` page that ends the session, so that the warning about unsaved changes comes while the person is still signed in.
- **Verify:** tests cover the redirect and return, a `next` pointing to another site, errors beside the right fields, a weak and a strong password in the meter, a password containing the username, registering with a weak password of 12 characters, registering when the library fails to load, signing out, and a session ending while a form has unsaved text.

### 5. Profile and preferences page
- [x] **Change:** add `ProfilePage` at `/profile`, with one form for the profile and preferences and another for the password, with the same `PasswordField`. Show the username as fixed text. Replace the menu's "Profile" and "Settings" placeholders with one "Profile and preferences" link.
- After registering, open this page with a short welcome and "Skip for now", which goes to the start page. `FormCard` needs a way to change its "Cancel" label. It also needs one to leave out its warning about unsaved changes, because React Router supports only one per page: the profile form has it and the password form doesn't.
- **Theme:** the account's theme updates the browser's copy when it loads or changes. The header menu's theme choice stays, and now also saves to the account. If that fails, go back to the account's theme and say so. Registering sends the browser's current theme, so that nobody loses the one they already chose. Move the code that applies the theme out of `UserMenu`, so that it also works on pages without the menu.
- **Start page:** add `/today` and the redirect from `/`. Update the links to `/` in `Layout.tsx` and `TodayPage.tsx`. Old calendar links such as `/?date=2026-07-16` must keep working.
- **Default issue view:** for "My issues", the Issues tab and the start page open `/issues?assignee=<full name>`. Plain `/issues` still shows everyone's, so clearing the filter and shared links work as they do now.
- **Verify:** tests cover saving preferences, skipping, the theme following the account to another browser and surviving a failed save, each start page, an old calendar link, and both issue views.

### 6. Replace the remembered name
- [x] **Change:** use the account's full name wherever `useMyName` is used: quick add, the issue form, the issue list and Today. Remove `myName.ts`, `MyName.tsx`, the header button and the code for having no name.
- **Verify:** update the existing tests that call `setMyName`, and remove those that only cover setting a name.

### 7. Documentation and final check
- [x] **Change:** update the README: the warning at the top, the feature list, `SIGNUP_CODE`, resetting a password, and what the reverse proxy must do (serve HTTPS, pass on the original `Host` and set `X-Forwarded-Proto`). State clearly that Terminus must stay on a trusted network until HTTPS is in place.
- In `deploy/quadlet/terminus.container`, replace the "There is no login" comment, and add a commented-out Podman secret for `SIGNUP_CODE`.
- Add a rule to `CLAUDE.md` and `AGENTS.md`: every operation requires signing in unless it has an empty `Security` list.
- Mark ADR 0004 as superseded by 0007.
- **Verify:** `go vet ./...`, `go test ./...` with `TEST_DATABASE_URL`, `pnpm test` and `pnpm build` pass. The build puts the strength library in its own file, which the sign-in page and the rest of the app don't load.
- In a real browser with a separate test database, register, skip and complete the profile page, sign out and back in, and change the password. Check the new pages in both themes, at 390 pixels wide, and with only the keyboard. Reload with a saved theme and check that the other one doesn't flash.
- Build the container image, and run `reset-password` in it with the command given in the README.

## Open questions

None.
