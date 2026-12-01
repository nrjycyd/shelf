package app

import "testing"

func TestConfigureAdmin(t *testing.T) {
	s := testStore(t)
	if err := s.ConfigureAdmin("", ""); err != nil {
		t.Fatal(err)
	}
	for _, credentials := range [][2]string{{"admin", ""}, {"", "long-password-123"}, {"bad name", "long-password-123"}, {"admin", "short"}} {
		if err := s.ConfigureAdmin(credentials[0], credentials[1]); err == nil {
			t.Fatal("invalid credentials accepted")
		}
	}
	if err := s.ConfigureAdmin("admin", "long-password-123"); err != nil {
		t.Fatal(err)
	}
	var id, hash string
	if err := s.DB.QueryRow("SELECT id,password_hash FROM users WHERE username='admin'").Scan(&id, &hash); err != nil {
		t.Fatal(err)
	}
	if _, err := s.DB.Exec("INSERT INTO sessions(token_hash,user_id,csrf,expires_at) VALUES('test',?,'csrf',9999999999)", id); err != nil {
		t.Fatal(err)
	}
	if err := s.ConfigureAdmin("admin", "long-password-123"); err != nil {
		t.Fatal(err)
	}
	var count int
	s.DB.QueryRow("SELECT COUNT(*) FROM sessions").Scan(&count)
	if count != 1 {
		t.Fatal("unchanged credentials revoked session")
	}
	if err := s.ConfigureAdmin("admin", "changed-password-456"); err != nil {
		t.Fatal(err)
	}
	var updated string
	s.DB.QueryRow("SELECT password_hash FROM users WHERE id=?", id).Scan(&updated)
	s.DB.QueryRow("SELECT COUNT(*) FROM sessions").Scan(&count)
	if updated == hash || count != 0 {
		t.Fatal("password change must update hash and revoke sessions")
	}
	if err := s.ConfigureAdmin("second", "long-password-123"); err != nil {
		t.Fatal(err)
	}
	s.DB.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if count != 2 {
		t.Fatal("existing administrator lost")
	}
}
