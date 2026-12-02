package app

import (
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"strings"
)

const Version = "0.2.1"

// DockerVersion may be injected at build time via -ldflags.
var DockerVersion = ""

func ResolveDockerVersion() (string, bool) {
	platform := runtime.GOOS + "/" + runtime.GOARCH
	v := strings.TrimSpace(os.Getenv("SHELF_DOCKER_VERSION"))
	if v == "" {
		v = strings.TrimSpace(DockerVersion)
	}
	_, statErr := os.Stat("/.dockerenv")
	inDocker := statErr == nil || v != ""
	if v != "" {
		if strings.Contains(v, "(") {
			return v, true
		}
		return fmt.Sprintf("%s (%s)", v, platform), true
	}
	if inDocker {
		return fmt.Sprintf("Docker (%s)", platform), true
	}
	return fmt.Sprintf("非容器运行 (%s)", platform), false
}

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
