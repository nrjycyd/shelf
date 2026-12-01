package main

import (
	"context"
	"flag"
	"fmt"
	"golang.org/x/term"
	"io"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"shelf/backend/internal/app"
	"strings"
	"syscall"
	"time"
)

func main() {
	if e := run(); e != nil {
		slog.Error("shelf stopped", "error", e)
		os.Exit(1)
	}
}
func run() error {
	c, e := app.LoadConfig()
	if e != nil {
		return e
	}
	command := "serve"
	if len(os.Args) > 1 {
		command = os.Args[1]
	}
	if command == "version" {
		fmt.Println(app.Version)
		return nil
	}
	if command == "healthcheck" {
		addr := c.Address
		if strings.HasPrefix(addr, ":") {
			addr = "127.0.0.1" + addr
		}
		client := http.Client{Timeout: 3 * time.Second}
		r, e := client.Get("http://" + addr + "/api/healthz")
		if e != nil {
			return e
		}
		defer r.Body.Close()
		if r.StatusCode != 200 {
			return fmt.Errorf("healthcheck: %d", r.StatusCode)
		}
		return nil
	}
	if command != "serve" && command != "admin" && command != "backup" {
		return fmt.Errorf("usage: shelf [serve|admin|backup|healthcheck|version]")
	}
	s, e := app.Open(c.DataDir)
	if e != nil {
		return e
	}
	defer s.DB.Close()
	switch command {
	case "admin":
		args := flag.NewFlagSet("admin", flag.ContinueOnError)
		username := args.String("username", "admin", "administrator username")
		reset := args.Bool("reset", false, "reset an existing administrator password and revoke sessions")
		stdin := args.Bool("password-stdin", false, "read password from standard input")
		if e = args.Parse(os.Args[2:]); e != nil {
			return e
		}
		var password []byte
		if *stdin {
			password, e = io.ReadAll(io.LimitReader(os.Stdin, 74))
			password = []byte(strings.TrimRight(string(password), "\r\n"))
		} else {
			fmt.Fprint(os.Stderr, "Password (12–72 bytes): ")
			password, e = term.ReadPassword(int(os.Stdin.Fd()))
			fmt.Fprintln(os.Stderr)
		}
		if e != nil {
			return e
		}
		if *reset {
			e = s.ResetAdmin(*username, string(password))
		} else {
			e = s.CreateAdmin(*username, string(password))
		}
		if e != nil {
			return e
		}
		if *reset {
			fmt.Println("Administrator password reset; sessions revoked")
		} else {
			fmt.Println("Administrator created")
		}
		return nil
	case "backup":
		args := flag.NewFlagSet("backup", flag.ContinueOnError)
		dest := args.String("output", "", "new backup file path")
		if e = args.Parse(os.Args[2:]); e != nil {
			return e
		}
		if *dest == "" {
			return fmt.Errorf("--output is required")
		}
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
		defer cancel()
		if e = s.Backup(ctx, *dest); e != nil {
			return e
		}
		fmt.Println("Backup created:", *dest)
		return nil
	}
	if _, e = os.Stat(filepath.Join(c.WebDir, "index.html")); e != nil {
		return fmt.Errorf("frontend build unavailable in %s: run npm run build or set SHELF_WEB_DIR", c.WebDir)
	}
	if e = s.ConfigureAdmin(os.Getenv("SHELF_ADMIN_USERNAME"), os.Getenv("SHELF_ADMIN_PASSWORD")); e != nil {
		return e
	}
	server := &http.Server{Addr: c.Address, Handler: app.NewServer(s, c).Handler(), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 15 * time.Second, WriteTimeout: 5 * time.Minute, IdleTimeout: 60 * time.Second, MaxHeaderBytes: 1 << 20}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	errCh := make(chan error, 1)
	go func() {
		slog.Info("Shelf listening", "address", c.Address, "version", app.Version)
		errCh <- server.ListenAndServe()
	}()
	select {
	case e = <-errCh:
		if e != http.ErrServerClosed {
			return e
		}
		return nil
	case <-ctx.Done():
		shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		return server.Shutdown(shutdown)
	}
}
