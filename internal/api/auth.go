package api

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/jschlachter/terminus/internal/auth"
	"github.com/jschlachter/terminus/internal/db"
)

const (
	sessionCookie   = "terminus_session"
	sessionLifetime = 30 * 24 * time.Hour

	maxWrongPasswords = 5
	blockedFor        = time.Minute
)

// Registration is what someone enters to create an account.
type Registration struct {
	Username   string `json:"username" minLength:"3" maxLength:"30" pattern:"^[A-Za-z0-9][A-Za-z0-9_-]*$" patternDescription:"letters, numbers, hyphens and underscores, starting with a letter or number" doc:"Name to sign in with. Saved in lowercase, and can't be changed." example:"sam-lee"`
	Email      string `json:"email" format:"email" maxLength:"254" doc:"Email address, which also works for signing in." example:"sam@example.com"`
	FirstName  string `json:"firstName" pattern:"\\S" patternDescription:"non-blank" maxLength:"100" doc:"First name." example:"Sam"`
	LastName   string `json:"lastName" pattern:"\\S" patternDescription:"non-blank" maxLength:"100" doc:"Last name." example:"Lee"`
	Password   string `json:"password" minLength:"12" maxLength:"128" doc:"Password, from 12 to 128 characters." example:"copper lantern drifts north"`
	SignupCode string `json:"signupCode,omitempty" doc:"The team's sign-up code. Only needed if the server has one." example:"blue-harbor"`
	Theme      string `json:"theme,omitempty" enum:"system,light,dark" default:"system" doc:"Color theme to start with." example:"dark"`
	TimeZone   string `json:"timeZone,omitempty" doc:"IANA time zone to start with, usually the browser's. US Central (America/Chicago) is used if it is left out or unknown." example:"America/New_York"`
}

// Credentials are what someone signs in with.
type Credentials struct {
	Login    string `json:"login" doc:"Username or email address, in any case." example:"sam-lee"`
	Password string `json:"password" doc:"Password." example:"copper lantern drifts north"`
}

type sessionOutput struct {
	SetCookie http.Cookie `header:"Set-Cookie" doc:"The session cookie."`
	Body      User
}

type accounts struct {
	q          *db.Queries
	signupCode string
	attempts   attempts
}

type contextKey int

const (
	sessionKey contextKey = iota
	secureKey
)

// session is the one that a request was made with.
type session struct {
	user      db.User
	tokenHash []byte
}

// zone is the time zone that the user sees event times in.
func (s session) zone() *time.Location {
	return zoneOrCentral(s.user.TimeZone)
}

// currentSession must only be used in operations that require signing in.
func currentSession(ctx context.Context) session {
	return ctx.Value(sessionKey).(session)
}

// requireSession refuses requests without a session, unless the operation's
// Security list is empty. Operations without a list have the document's.
func (a *accounts) requireSession(api huma.API) func(huma.Context, func(huma.Context)) {
	return func(ctx huma.Context, next func(huma.Context)) {
		ctx = huma.WithValue(ctx, secureKey, ctx.TLS() != nil || ctx.Header("X-Forwarded-Proto") == "https")
		security := ctx.Operation().Security
		if security == nil {
			security = api.OpenAPI().Security
		}
		if len(security) == 0 {
			next(ctx)
			return
		}
		cookie, err := huma.ReadCookie(ctx, sessionCookie)
		if err != nil {
			huma.WriteErr(api, ctx, http.StatusUnauthorized, "You're signed out. Sign in and try again.")
			return
		}
		tokenHash := hashToken(cookie.Value)
		user, err := a.q.GetSessionUser(ctx.Context(), tokenHash)
		if errors.Is(err, pgx.ErrNoRows) {
			huma.WriteErr(api, ctx, http.StatusUnauthorized, "You're signed out. Sign in and try again.")
			return
		}
		if err != nil {
			slog.Error("session lookup failed", "error", err)
			huma.WriteErr(api, ctx, http.StatusInternalServerError, "something went wrong")
			return
		}
		next(huma.WithValue(ctx, sessionKey, session{user, tokenHash}))
	}
}

func hashToken(token string) []byte {
	sum := sha256.Sum256([]byte(token))
	return sum[:]
}

// start creates a session for a user and returns its cookie.
func (a *accounts) start(ctx context.Context, user db.User) (*sessionOutput, error) {
	random := make([]byte, 32)
	rand.Read(random) // Never fails.
	token := base64.RawURLEncoding.EncodeToString(random)
	err := a.q.CreateSession(ctx, db.CreateSessionParams{
		TokenHash:    hashToken(token),
		UserID:       user.ID,
		PasswordHash: user.PasswordHash,
		ExpiresAt:    time.Now().Add(sessionLifetime),
	})
	if err != nil {
		return nil, queryError(err, "session")
	}
	return &sessionOutput{newCookie(ctx, token, int(sessionLifetime.Seconds())), userFromRow(user)}, nil
}

func newCookie(ctx context.Context, value string, maxAge int) http.Cookie {
	return http.Cookie{
		Name:     sessionCookie,
		Value:    value,
		Path:     "/",
		MaxAge:   maxAge,
		HttpOnly: true,
		Secure:   ctx.Value(secureKey).(bool),
		SameSite: http.SameSiteLaxMode,
	}
}

// checkPassword checks a user's password, and refuses after too many wrong ones.
func (a *accounts) checkPassword(user db.User, password string) (bool, error) {
	if !a.attempts.allow(user.ID) {
		return false, huma.Error429TooManyRequests("Too many wrong passwords. Wait a minute and try again.")
	}
	ok, err := auth.CheckPassword(password, user.PasswordHash)
	if err != nil {
		slog.Error("password check failed", "error", err)
		return false, huma.Error500InternalServerError("something went wrong")
	}
	if ok {
		a.attempts.clear(user.ID)
	}
	return ok, nil
}

// attempts counts wrong passwords in a row by user ID.
type attempts struct {
	mu     sync.Mutex
	byUser map[int64]attempt
}

type attempt struct {
	count        int
	blockedUntil time.Time
}

// allow reports whether a user's password may be checked now. It counts the
// check as wrong until clear is called, so that parallel guesses count too.
func (a *attempts) allow(userID int64) bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	last := a.byUser[userID]
	if time.Now().Before(last.blockedUntil) {
		return false
	}
	next := attempt{count: last.count + 1}
	if next.count == maxWrongPasswords {
		next = attempt{blockedUntil: time.Now().Add(blockedFor)}
	}
	if a.byUser == nil {
		a.byUser = map[int64]attempt{}
	}
	a.byUser[userID] = next
	return true
}

func (a *attempts) clear(userID int64) {
	a.mu.Lock()
	defer a.mu.Unlock()
	delete(a.byUser, userID)
}

// userError turns a taken username or email address into a field error.
func userError(err error) error {
	if pgErr, ok := errors.AsType[*pgconn.PgError](err); ok {
		switch pgErr.ConstraintName {
		case "users_username_key":
			return invalid(&huma.ErrorDetail{Message: "This username is taken.", Location: "body.username"})
		case "users_email_key":
			return invalid(&huma.ErrorDetail{Message: "This email address already has an account.", Location: "body.email"})
		}
	}
	return queryError(err, "user")
}

func registerAuth(api huma.API, a *accounts) {
	tags := []string{"Accounts"}
	public := []map[string][]string{}

	huma.Register(api, huma.Operation{
		OperationID:   "register",
		Method:        http.MethodPost,
		Path:          "/api/auth/register",
		Summary:       "Create an account",
		Description:   "Creates an account and signs in to it by setting the session cookie. If the server has a sign-up code, it is required.",
		Tags:          tags,
		Security:      public,
		DefaultStatus: http.StatusCreated,
	}, func(ctx context.Context, in *struct{ Body Registration }) (*sessionOutput, error) {
		if a.signupCode != "" && subtle.ConstantTimeCompare([]byte(in.Body.SignupCode), []byte(a.signupCode)) != 1 {
			return nil, invalid(&huma.ErrorDetail{Message: "This isn't the team's sign-up code.", Location: "body.signupCode"})
		}
		user, err := a.q.CreateUser(ctx, db.CreateUserParams{
			Username:     strings.ToLower(in.Body.Username),
			Email:        strings.TrimSpace(in.Body.Email),
			FirstName:    strings.TrimSpace(in.Body.FirstName),
			LastName:     strings.TrimSpace(in.Body.LastName),
			PasswordHash: auth.HashPassword(in.Body.Password),
			Theme:        in.Body.Theme,
			TimeZone:     zoneOrCentral(in.Body.TimeZone).String(),
		})
		if err != nil {
			return nil, userError(err)
		}
		return a.start(ctx, user)
	})

	huma.Register(api, huma.Operation{
		OperationID: "login",
		Method:      http.MethodPost,
		Path:        "/api/auth/login",
		Summary:     "Sign in",
		Description: "Starts a session of 30 days by setting the session cookie. After 5 wrong passwords in a row, the account can't sign in for a minute.",
		Tags:        tags,
		Security:    public,
		Errors:      []int{http.StatusUnauthorized, http.StatusTooManyRequests},
	}, func(ctx context.Context, in *struct{ Body Credentials }) (*sessionOutput, error) {
		wrong := huma.Error401Unauthorized("Wrong username, email address or password.")
		user, err := a.q.GetUserByLogin(ctx, strings.TrimSpace(in.Body.Login))
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, wrong
		}
		if err != nil {
			return nil, queryError(err, "user")
		}
		if ok, err := a.checkPassword(user, in.Body.Password); err != nil {
			return nil, err
		} else if !ok {
			return nil, wrong
		}
		return a.start(ctx, user)
	})

	huma.Register(api, huma.Operation{
		OperationID: "logout",
		Method:      http.MethodPost,
		Path:        "/api/auth/logout",
		Summary:     "Sign out",
		Description: "Ends this session and clears its cookie. Other sessions of the same user stay open.",
		Tags:        tags,
	}, func(ctx context.Context, _ *struct{}) (*struct {
		SetCookie http.Cookie `header:"Set-Cookie" doc:"Clears the session cookie."`
	}, error) {
		if err := a.q.DeleteSession(ctx, currentSession(ctx).tokenHash); err != nil {
			return nil, queryError(err, "session")
		}
		return &struct {
			SetCookie http.Cookie `header:"Set-Cookie" doc:"Clears the session cookie."`
		}{newCookie(ctx, "", -1)}, nil
	})
}
