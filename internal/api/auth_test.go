package api

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"testing/synctest"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/jschlachter/terminus/internal/auth"
	"github.com/jschlachter/terminus/internal/db"
	"github.com/jschlachter/terminus/internal/db/dbtest"
)

const testPassword = "copper lantern drifts north"

func registerJSON(username, email string) string {
	return fmt.Sprintf(`{"username":%q,"email":%q,"firstName":"Sam","lastName":"Lee","password":%q}`, username, email, testPassword)
}

func loginJSON(login, password string) string {
	return fmt.Sprintf(`{"login":%q,"password":%q}`, login, password)
}

// startSession registers or signs in, and returns the session cookie.
func startSession(t *testing.T, h http.Handler, path, body string, headers ...string) *http.Cookie {
	t.Helper()
	rec := send(h, "POST", path, body, headers...)
	cookies := rec.Result().Cookies()
	if rec.Code >= 300 || len(cookies) != 1 {
		t.Fatalf("POST %s: status %d with %d cookies: %s", path, rec.Code, len(cookies), rec.Body)
	}
	return cookies[0]
}

// withSession adds a session cookie to every request.
func withSession(h http.Handler, cookie *http.Cookie) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		r.AddCookie(cookie)
		h.ServeHTTP(w, r)
	})
}

// signedIn returns a handler whose requests come from a new user.
func signedIn(t *testing.T, pool *pgxpool.Pool) http.Handler {
	t.Helper()
	h := New(pool, testDist, "")
	return withSession(h, startSession(t, h, "/api/auth/register", registerJSON("tester", "tester@example.com")))
}

// refused checks for a 422 about one field.
func refused(t *testing.T, h http.Handler, method, path, body, location string) {
	t.Helper()
	problem := call[huma.ErrorModel](t, h, method, path, body, 422)
	if len(problem.Errors) != 1 || problem.Errors[0].Location != location {
		t.Fatalf("%s %s %s: errors = %+v, want one at %s", method, path, body, problem.Errors, location)
	}
}

func TestOnlyRegisterAndLoginArePublic(t *testing.T) {
	h := New(dbtest.New(t), testDist, "")
	public := map[string]bool{"register": true, "login": true}
	for path, item := range register(http.NewServeMux(), nil, "").OpenAPI().Paths {
		for _, op := range []*huma.Operation{item.Get, item.Post, item.Put, item.Delete, item.Patch} {
			if op == nil {
				continue
			}
			target := strings.ReplaceAll(path, "{id}", "1")
			for _, cookie := range []string{"", sessionCookie + "=made-up"} {
				code := send(h, op.Method, target, "", "Cookie", cookie).Code
				if (code == http.StatusUnauthorized) == public[op.OperationID] {
					t.Errorf("%s %s with cookie %q: status %d", op.Method, path, cookie, code)
				}
			}
		}
	}
	for _, path := range []string{"/", "/api/docs", "/api/openapi.json"} {
		if code := send(h, "GET", path, "").Code; code != 200 {
			t.Errorf("GET %s: status %d", path, code)
		}
	}
}

func TestRegisterAndLogin(t *testing.T) {
	h := New(dbtest.New(t), testDist, "")
	cookie := startSession(t, h, "/api/auth/register", `{"username":"Sam-Lee","email":" Sam@Example.com ","firstName":" Sam ","lastName":"Lee","password":"`+testPassword+`","theme":"dark"}`)
	want := User{Username: "sam-lee", Email: "Sam@Example.com", FirstName: "Sam", LastName: "Lee", Theme: "dark", StartPage: "today", IssueView: "all", SingleKeyShortcuts: true, TimeZone: Central}
	if got := call[User](t, withSession(h, cookie), "GET", "/api/me", "", 200); got != want {
		t.Fatalf("registered %+v, want %+v", got, want)
	}

	for _, login := range []string{"sam-lee", "SAM-LEE", "sam@example.COM"} {
		cookie := startSession(t, h, "/api/auth/login", loginJSON(login, testPassword))
		if got := call[User](t, withSession(h, cookie), "GET", "/api/me", "", 200); got != want {
			t.Errorf("signed in with %s as %+v, want %+v", login, got, want)
		}
	}

	wrong := send(h, "POST", "/api/auth/login", loginJSON("sam-lee", "not the password"))
	unknown := send(h, "POST", "/api/auth/login", loginJSON("nobody", testPassword))
	if wrong.Code != 401 || unknown.Code != 401 || wrong.Body.String() != unknown.Body.String() {
		t.Errorf("a wrong password and an unknown account differ: %d %s, %d %s", wrong.Code, wrong.Body, unknown.Code, unknown.Body)
	}
}

func TestRegisterWithATimeZone(t *testing.T) {
	pool := dbtest.New(t)
	for username, tt := range map[string]struct{ sent, want string }{
		"known":   {"Asia/Kolkata", "Asia/Kolkata"},
		"unknown": {"Mars/Olympus", Central},
		"local":   {"Local", Central},
	} {
		if got := call[User](t, inZone(t, pool, username, tt.sent), "GET", "/api/me", "", 200).TimeZone; got != tt.want {
			t.Errorf("registering with %s gave %s, want %s", tt.sent, got, tt.want)
		}
	}
}

func TestRegisterRefusesTakenAndInvalidValues(t *testing.T) {
	h := New(dbtest.New(t), testDist, "")
	const path = "/api/auth/register"
	startSession(t, h, path, registerJSON("sam", "sam@example.com"))
	refused(t, h, "POST", path, registerJSON("SAM", "other@example.com"), "body.username")
	refused(t, h, "POST", path, registerJSON("other", "Sam@Example.com"), "body.email")

	refused(t, h, "POST", path, registerJSON("-sam", "other@example.com"), "body.username")
	refused(t, h, "POST", path, registerJSON("sam@example.com", "other@example.com"), "body.username")
	refused(t, h, "POST", path, registerJSON("other", "not an address"), "body.email")
	refused(t, h, "POST", path, strings.Replace(registerJSON("other", "other@example.com"), testPassword, "elevenchars", 1), "body.password")
}

func TestSignupCode(t *testing.T) {
	h := New(dbtest.New(t), testDist, "blue-harbor")
	const path = "/api/auth/register"
	withCode := func(code string) string {
		return strings.Replace(registerJSON("sam", "sam@example.com"), "{", fmt.Sprintf(`{"signupCode":%q,`, code), 1)
	}
	refused(t, h, "POST", path, registerJSON("sam", "sam@example.com"), "body.signupCode")
	refused(t, h, "POST", path, withCode("blue"), "body.signupCode")
	startSession(t, h, path, withCode("blue-harbor"))
}

func TestSessionsEnd(t *testing.T) {
	pool := dbtest.New(t)
	h := New(pool, testDist, "")
	first := withSession(h, startSession(t, h, "/api/auth/register", registerJSON("sam", "sam@example.com")))
	second := withSession(h, startSession(t, h, "/api/auth/login", loginJSON("sam", testPassword)))

	rec := send(first, "POST", "/api/auth/logout", "")
	if cookies := rec.Result().Cookies(); rec.Code != 204 || len(cookies) != 1 || cookies[0].MaxAge >= 0 {
		t.Fatalf("signing out: status %d, cookies %v", rec.Code, cookies)
	}
	call[huma.ErrorModel](t, first, "GET", "/api/me", "", 401)
	call[User](t, second, "GET", "/api/me", "", 200)

	if _, err := pool.Exec(t.Context(), "UPDATE sessions SET expires_at = now()"); err != nil {
		t.Fatal(err)
	}
	call[huma.ErrorModel](t, second, "GET", "/api/me", "", 401)

	startSession(t, h, "/api/auth/login", loginJSON("sam", testPassword))
	var sessions int
	if err := pool.QueryRow(t.Context(), "SELECT count(*) FROM sessions").Scan(&sessions); err != nil {
		t.Fatal(err)
	}
	if sessions != 1 {
		t.Errorf("%d sessions after signing in again, want the expired one deleted", sessions)
	}
}

func TestSessionCookie(t *testing.T) {
	h := New(dbtest.New(t), testDist, "")
	cookie := startSession(t, h, "/api/auth/register", registerJSON("sam", "sam@example.com"))
	if !cookie.HttpOnly || cookie.SameSite != http.SameSiteLaxMode || cookie.Path != "/" || cookie.MaxAge != 30*24*60*60 {
		t.Errorf("cookie = %v", cookie)
	}
	if cookie.Secure {
		t.Error("the cookie is Secure over HTTP, so browsers would drop it")
	}
	if !startSession(t, h, "/api/auth/login", loginJSON("sam", testPassword), "X-Forwarded-Proto", "https").Secure {
		t.Error("the cookie is not Secure behind an HTTPS proxy")
	}
}

func TestTooManyWrongPasswords(t *testing.T) {
	h := New(dbtest.New(t), testDist, "")
	sam := withSession(h, startSession(t, h, "/api/auth/register", registerJSON("sam", "sam@example.com")))
	startSession(t, h, "/api/auth/register", registerJSON("ana", "ana@example.com"))
	login := func(password string, status int) {
		t.Helper()
		call[any](t, h, "POST", "/api/auth/login", loginJSON("sam", password), status)
	}

	for range 4 {
		login("wrong", 401)
	}
	login(testPassword, 200) // Starts the count again.
	for range 4 {
		login("wrong", 401)
	}
	// The fifth in a row, from the profile page.
	refused(t, sam, "POST", "/api/me/password", `{"currentPassword":"wrong","newPassword":"seven quiet otters paint"}`, "body.currentPassword")
	login(testPassword, 429)
	call[any](t, sam, "POST", "/api/me/password", `{"currentPassword":"`+testPassword+`","newPassword":"seven quiet otters paint"}`, 429)

	call[User](t, sam, "GET", "/api/me", "", 200)
	startSession(t, h, "/api/auth/login", loginJSON("ana", testPassword))
}

func TestAttemptsAreAllowedAgainAfterAMinute(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		var a attempts
		for range 2 {
			for i := range maxWrongPasswords {
				if !a.allow(1) {
					t.Fatalf("attempt %d was refused", i+1)
				}
			}
			time.Sleep(time.Minute - time.Second)
			if a.allow(1) {
				t.Fatal("an attempt was allowed within the minute")
			}
			time.Sleep(time.Second)
		}
	})
}

func TestPatchMe(t *testing.T) {
	h := New(dbtest.New(t), testDist, "")
	sam := withSession(h, startSession(t, h, "/api/auth/register", registerJSON("sam", "sam@example.com")))
	ana := withSession(h, startSession(t, h, "/api/auth/register", registerJSON("ana", "ana@example.com")))
	anaBefore := call[User](t, ana, "GET", "/api/me", "", 200)

	want := call[User](t, sam, "GET", "/api/me", "", 200)
	patch := func(body string) {
		t.Helper()
		call[User](t, sam, "PATCH", "/api/me", body, 200)
		if got := call[User](t, sam, "GET", "/api/me", "", 200); got != want {
			t.Fatalf("after %s: %+v, want %+v", body, got, want)
		}
	}
	want.SingleKeyShortcuts = false
	patch(`{"singleKeyShortcuts":false}`)
	want.StartPage = "issues"
	patch(`{"startPage":"issues"}`)
	want.LastName = "Park"
	patch(`{"lastName":" Park "}`)
	want.Theme, want.IssueView = "light", "mine"
	patch(`{"theme":"light","issueView":"mine"}`)
	want.Email = "Sam@example.com"
	patch(`{"email":"Sam@example.com"}`)
	want.TimeZone = "Asia/Kolkata"
	patch(`{"timeZone":"Asia/Kolkata"}`)

	refused(t, sam, "PATCH", "/api/me", `{"firstName":"  "}`, "body.firstName")
	refused(t, sam, "PATCH", "/api/me", `{"email":"ANA@example.com"}`, "body.email")
	refused(t, sam, "PATCH", "/api/me", `{"theme":"pink"}`, "body.theme")
	for _, zone := range []string{"Mars/Olympus", "", "Local"} {
		refused(t, sam, "PATCH", "/api/me", fmt.Sprintf(`{"timeZone":%q}`, zone), "body.timeZone")
	}
	call[huma.ErrorModel](t, sam, "PATCH", "/api/me", `{"username":"other"}`, 422)
	if got := call[User](t, sam, "GET", "/api/me", "", 200); got != want {
		t.Errorf("a refused change was stored: %+v, want %+v", got, want)
	}
	if got := call[User](t, ana, "GET", "/api/me", "", 200); got != anaBefore {
		t.Errorf("one user's changes affected another: %+v, want %+v", got, anaBefore)
	}
}

func TestChangePassword(t *testing.T) {
	h := New(dbtest.New(t), testDist, "")
	here := withSession(h, startSession(t, h, "/api/auth/register", registerJSON("sam", "sam@example.com")))
	elsewhere := withSession(h, startSession(t, h, "/api/auth/login", loginJSON("sam", testPassword)))
	ana := withSession(h, startSession(t, h, "/api/auth/register", registerJSON("ana", "ana@example.com")))

	const newPassword = "seven quiet otters paint"
	call[any](t, here, "POST", "/api/me/password", fmt.Sprintf(`{"currentPassword":%q,"newPassword":%q}`, testPassword, newPassword), 204)
	call[User](t, here, "GET", "/api/me", "", 200)
	call[huma.ErrorModel](t, elsewhere, "GET", "/api/me", "", 401)
	call[User](t, ana, "GET", "/api/me", "", 200)
	call[huma.ErrorModel](t, h, "POST", "/api/auth/login", loginJSON("sam", testPassword), 401)
	startSession(t, h, "/api/auth/login", loginJSON("sam", newPassword))
}

func TestResetPassword(t *testing.T) {
	pool := dbtest.New(t)
	h := New(pool, testDist, "")
	sam := withSession(h, startSession(t, h, "/api/auth/register", registerJSON("sam", "sam@example.com")))
	ana := withSession(h, startSession(t, h, "/api/auth/register", registerJSON("ana", "ana@example.com")))

	password, err := auth.ResetPassword(t.Context(), pool, "Sam")
	if err != nil {
		t.Fatal(err)
	}
	call[huma.ErrorModel](t, sam, "GET", "/api/me", "", 401)
	call[User](t, ana, "GET", "/api/me", "", 200)
	call[huma.ErrorModel](t, h, "POST", "/api/auth/login", loginJSON("sam", testPassword), 401)
	startSession(t, h, "/api/auth/login", loginJSON("sam", password))

	if _, err := auth.ResetPassword(t.Context(), pool, "nobody"); err == nil {
		t.Error("resetting an unknown username is not an error")
	}
}

// A request can check the old password just before a reset and finish after it.
func TestResetWinsOverRequestsInFlight(t *testing.T) {
	pool := dbtest.New(t)
	h := New(pool, testDist, "")
	startSession(t, h, "/api/auth/register", registerJSON("sam", "sam@example.com"))
	q := db.New(pool)
	checked, err := q.GetUserByLogin(t.Context(), "sam")
	if err != nil {
		t.Fatal(err)
	}
	password, err := auth.ResetPassword(t.Context(), pool, "sam")
	if err != nil {
		t.Fatal(err)
	}

	a := &accounts{q: q}
	late, err := a.start(context.WithValue(t.Context(), secureKey, false), checked)
	if err != nil {
		t.Fatal(err)
	}
	call[huma.ErrorModel](t, withSession(h, &late.SetCookie), "GET", "/api/me", "", 401)

	_, err = q.ChangePassword(t.Context(), db.ChangePasswordParams{
		ID:             checked.ID,
		CheckedHash:    checked.PasswordHash,
		CurrentSession: hashToken(late.SetCookie.Value),
		PasswordHash:   auth.HashPassword("seven quiet otters paint"),
	})
	if !errors.Is(err, pgx.ErrNoRows) {
		t.Errorf("a late password change returned %v, want no row", err)
	}
	startSession(t, h, "/api/auth/login", loginJSON("sam", password))
}
