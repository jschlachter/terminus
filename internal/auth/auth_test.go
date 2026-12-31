package auth

import "testing"

func TestPassword(t *testing.T) {
	hash := HashPassword("copper lantern drifts north")
	for password, want := range map[string]bool{
		"copper lantern drifts north":  true,
		"copper lantern drifts south":  false,
		"copper lantern drifts north ": false,
		"":                             false,
	} {
		got, err := CheckPassword(password, hash)
		if err != nil {
			t.Fatal(err)
		}
		if got != want {
			t.Errorf("CheckPassword(%q) = %v, want %v", password, got, want)
		}
	}
	if HashPassword("copper lantern drifts north") == hash {
		t.Error("two hashes of one password are the same, so they aren't salted")
	}
}
