package app

import (
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strings"
)

const Version = "0.2.0"

type Config struct {
	Address, DataDir, WebDir, PublicURL string
	SecureCookie                        bool
}

func LoadConfig() (Config, error) {
	c := Config{Address: env("SHELF_ADDR", ":8080"), DataDir: env("SHELF_DATA_DIR", "./data"), WebDir: env("SHELF_WEB_DIR", "../dist"), PublicURL: strings.TrimRight(os.Getenv("SHELF_PUBLIC_URL"), "/"), SecureCookie: os.Getenv("SHELF_COOKIE_SECURE") == "true"}
	if c.PublicURL != "" {
		u, e := url.Parse(c.PublicURL)
		if e != nil || u.Host == "" || (u.Scheme != "http" && u.Scheme != "https") || u.Path != "" || u.RawQuery != "" || u.Fragment != "" || u.User != nil {
			return c, fmt.Errorf("SHELF_PUBLIC_URL must be an http(s) origin without path")
		}
		if u.Scheme == "https" {
			c.SecureCookie = true
		}
	}
	var e error
	c.DataDir, e = filepath.Abs(c.DataDir)
	return c, e
}
func env(k, d string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return d
}
