package api

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"github.com/danielgtaylor/huma/v2"
	"github.com/jackc/pgx/v5"

	"github.com/jschlachter/terminus/internal/auth"
	"github.com/jschlachter/terminus/internal/db"
)

// User is the account that is signed in.
type User struct {
	Username           string `json:"username" doc:"Name to sign in with. It can't be changed." example:"sam-lee"`
	Email              string `json:"email" doc:"Email address. Nothing checks that it belongs to this person." example:"sam@example.com"`
	FirstName          string `json:"firstName" doc:"First name." example:"Sam"`
	LastName           string `json:"lastName" doc:"Last name." example:"Lee"`
	Theme              string `json:"theme" enum:"system,light,dark" doc:"Color theme. System follows the device's setting." example:"dark"`
	StartPage          string `json:"startPage" enum:"today,calendar,issues" doc:"Page that the app opens with." example:"today"`
	IssueView          string `json:"issueView" enum:"all,mine" doc:"Whether the issue list starts with everyone's issues or only this person's." example:"mine"`
	SingleKeyShortcuts bool   `json:"singleKeyShortcuts" doc:"Whether the shortcuts that are a single key, such as C to create an issue, are on." example:"true"`
	TimeZone           string `json:"timeZone" doc:"Time zone that event times are entered and shown in, as an IANA name." example:"America/New_York"`
}

// UserPatch changes a profile or preferences. Nil fields stay as they are.
type UserPatch struct {
	Email              *string `json:"email,omitempty" format:"email" maxLength:"254" doc:"Email address, which also works for signing in." example:"sam@example.com"`
	FirstName          *string `json:"firstName,omitempty" pattern:"\\S" patternDescription:"non-blank" maxLength:"100" doc:"First name." example:"Sam"`
	LastName           *string `json:"lastName,omitempty" pattern:"\\S" patternDescription:"non-blank" maxLength:"100" doc:"Last name." example:"Lee"`
	Theme              *string `json:"theme,omitempty" enum:"system,light,dark" doc:"Color theme. System follows the device's setting." example:"dark"`
	StartPage          *string `json:"startPage,omitempty" enum:"today,calendar,issues" doc:"Page that the app opens with." example:"today"`
	IssueView          *string `json:"issueView,omitempty" enum:"all,mine" doc:"Whether the issue list starts with everyone's issues or only this person's." example:"mine"`
	SingleKeyShortcuts *bool   `json:"singleKeyShortcuts,omitempty" doc:"Whether the shortcuts that are a single key, such as C to create an issue, are on." example:"true"`
	TimeZone           *string `json:"timeZone,omitempty" doc:"Time zone that event times are entered and shown in, as an IANA name." example:"America/New_York"`
}

// PasswordChange replaces a password.
type PasswordChange struct {
	CurrentPassword string `json:"currentPassword" doc:"The password to replace." example:"copper lantern drifts north"`
	NewPassword     string `json:"newPassword" minLength:"12" maxLength:"128" doc:"The new password, from 12 to 128 characters." example:"seven quiet otters paint"`
}

func userFromRow(row db.User) User {
	return User{
		Username:           row.Username,
		Email:              row.Email,
		FirstName:          row.FirstName,
		LastName:           row.LastName,
		Theme:              row.Theme,
		StartPage:          row.StartPage,
		IssueView:          row.IssueView,
		SingleKeyShortcuts: row.SingleKeyShortcuts,
		TimeZone:           row.TimeZone,
	}
}

type userOutput struct {
	Body User
}

func registerMe(api huma.API, a *accounts) {
	tags := []string{"Accounts"}

	huma.Register(api, huma.Operation{
		OperationID: "get-me",
		Method:      http.MethodGet,
		Path:        "/api/me",
		Summary:     "Get your account",
		Description: "Returns the profile and preferences of whoever is signed in.",
		Tags:        tags,
	}, func(ctx context.Context, _ *struct{}) (*userOutput, error) {
		return &userOutput{userFromRow(currentSession(ctx).user)}, nil
	})

	huma.Register(api, huma.Operation{
		OperationID: "patch-me",
		Method:      http.MethodPatch,
		Path:        "/api/me",
		Summary:     "Change your profile or preferences",
		Description: "Changes only the given fields. The username can't be changed.",
		Tags:        tags,
	}, func(ctx context.Context, in *struct{ Body UserPatch }) (*userOutput, error) {
		for _, text := range []*string{in.Body.Email, in.Body.FirstName, in.Body.LastName} {
			if text != nil {
				*text = strings.TrimSpace(*text)
			}
		}
		if in.Body.TimeZone != nil {
			if _, err := loadZone(*in.Body.TimeZone); err != nil {
				return nil, invalid(&huma.ErrorDetail{Message: "unknown time zone", Location: "body.timeZone", Value: *in.Body.TimeZone})
			}
		}
		row, err := a.q.PatchUser(ctx, db.PatchUserParams{
			ID:                 currentSession(ctx).user.ID,
			Email:              in.Body.Email,
			FirstName:          in.Body.FirstName,
			LastName:           in.Body.LastName,
			Theme:              in.Body.Theme,
			StartPage:          in.Body.StartPage,
			IssueView:          in.Body.IssueView,
			SingleKeyShortcuts: in.Body.SingleKeyShortcuts,
			TimeZone:           in.Body.TimeZone,
		})
		if err != nil {
			return nil, userError(err)
		}
		return &userOutput{userFromRow(row)}, nil
	})

	huma.Register(api, huma.Operation{
		OperationID:   "change-password",
		Method:        http.MethodPost,
		Path:          "/api/me/password",
		Summary:       "Change your password",
		Description:   "Changes the password and ends your other sessions. Wrong current passwords count toward the same limit as when signing in.",
		Tags:          tags,
		DefaultStatus: http.StatusNoContent,
		Errors:        []int{http.StatusTooManyRequests},
	}, func(ctx context.Context, in *struct{ Body PasswordChange }) (*struct{}, error) {
		current := currentSession(ctx)
		wrong := invalid(&huma.ErrorDetail{Message: "This isn't your current password.", Location: "body.currentPassword"})
		if ok, err := a.checkPassword(current.user, in.Body.CurrentPassword); err != nil {
			return nil, err
		} else if !ok {
			return nil, wrong
		}
		_, err := a.q.ChangePassword(ctx, db.ChangePasswordParams{
			ID:             current.user.ID,
			CheckedHash:    current.user.PasswordHash,
			CurrentSession: current.tokenHash,
			PasswordHash:   auth.HashPassword(in.Body.NewPassword),
		})
		if errors.Is(err, pgx.ErrNoRows) { // It was changed or reset after the check.
			return nil, wrong
		}
		if err != nil {
			return nil, queryError(err, "user")
		}
		return nil, nil
	})
}
