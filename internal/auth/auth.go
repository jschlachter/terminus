// Package auth hashes, checks and resets passwords.
package auth

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/argon2"

	"github.com/jschlachter/terminus/internal/db"
)

const (
	memory     = 19 * 1024 // KiB
	iterations = 2
	threads    = 1
	keyLength  = 32
)

// slots limits how many hashes run at once, as each one needs 19 MiB.
var slots = make(chan struct{}, 4)

func hash(password string, salt []byte, memory, iterations uint32, threads uint8, keyLength uint32) []byte {
	slots <- struct{}{}
	defer func() { <-slots }()
	return argon2.IDKey([]byte(password), salt, iterations, memory, threads, keyLength)
}

// HashPassword returns an Argon2id hash with its salt and parameters.
func HashPassword(password string) string {
	salt := make([]byte, 16)
	rand.Read(salt) // Never fails.
	key := hash(password, salt, memory, iterations, threads, keyLength)
	return fmt.Sprintf("$argon2id$v=%d$m=%d,t=%d,p=%d$%s$%s", argon2.Version, memory, iterations, threads,
		base64.RawStdEncoding.EncodeToString(salt), base64.RawStdEncoding.EncodeToString(key))
}

// CheckPassword reports whether a password matches a hash from HashPassword.
func CheckPassword(password, encoded string) (bool, error) {
	var version int
	var memory, iterations uint32
	var threads uint8
	var rest string
	if _, err := fmt.Sscanf(encoded, "$argon2id$v=%d$m=%d,t=%d,p=%d$%s", &version, &memory, &iterations, &threads, &rest); err != nil {
		return false, fmt.Errorf("read password hash: %w", err)
	}
	encodedSalt, encodedKey, _ := strings.Cut(rest, "$")
	salt, saltErr := base64.RawStdEncoding.DecodeString(encodedSalt)
	key, keyErr := base64.RawStdEncoding.DecodeString(encodedKey)
	if err := errors.Join(saltErr, keyErr); err != nil {
		return false, fmt.Errorf("read password hash: %w", err)
	}
	return subtle.ConstantTimeCompare(hash(password, salt, memory, iterations, threads, uint32(len(key))), key) == 1, nil
}

// ResetPassword gives a user a random password, ends all of their sessions and
// returns the password.
func ResetPassword(ctx context.Context, conn db.DBTX, username string) (string, error) {
	password := rand.Text()
	_, err := db.New(conn).ResetPassword(ctx, db.ResetPasswordParams{
		Username:     strings.ToLower(username),
		PasswordHash: HashPassword(password),
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return "", fmt.Errorf("no user named %q", username)
	}
	return password, err
}
