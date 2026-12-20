package app

import (
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	_ "golang.org/x/image/webp"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
)

const (
	maxIconBytes         = 2 << 20
	maxIconHTMLBytes     = 512 << 10
	maxIconManifestBytes = 128 << 10
	maxICOBytes          = 512 << 10
)

var (
	iconifyPattern = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*:[a-z0-9]+(?:-[a-z0-9]+)*$`)
	assetPattern   = regexp.MustCompile(`^/api/v1/icons/([a-f0-9]{64})$`)
	linkTagPattern = regexp.MustCompile(`(?is)<link\b[^>]*>`)
	attrPattern    = regexp.MustCompile(`(?i)\b([a-z][a-z0-9_-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>` + "`" + `]+))`)
	pngSignature   = []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'}
)

func validateSiteIcon(tx *sql.Tx, v *Site) error {
	v.IconValue = strings.TrimSpace(v.IconValue)
	if v.IconType == "" {
		v.IconType = "favicon"
		if v.Icon != "" {
			v.IconType = "builtin"
		}
	}
	switch v.IconType {
	case "builtin":
		if v.Icon == "" {
			return bad("请选择内置图标", "icon")
		}
		v.IconValue = ""
	case "text", "favicon":
		v.IconValue = ""
	case "iconify":
		v.IconValue = strings.ToLower(v.IconValue)
		if len(v.IconValue) > 150 || !iconifyPattern.MatchString(v.IconValue) || !regexp.MustCompile(`[a-z]`).MatchString(strings.SplitN(v.IconValue, ":", 2)[1]) {
			return bad("请输入 Iconify 图标名，例如 simple-icons:github", "iconValue")
		}
	case "image":
		if match := assetPattern.FindStringSubmatch(v.IconValue); match != nil {
			var count int
			if e := tx.QueryRow("SELECT COUNT(*) FROM icon_assets WHERE id=?", match[1]).Scan(&count); e != nil {
				return e
			}
			if count == 0 {
				return bad("上传的图标不存在，请重新上传", "iconValue")
			}
			return nil
		}
		u, e := url.Parse(v.IconValue)
		if e != nil || u.Hostname() == "" || u.User != nil || (u.Scheme != "http" && u.Scheme != "https") || len(v.IconValue) > 2048 {
			return bad("请输入 http(s) 图片链接，或上传本地图片", "iconValue")
		}
	default:
		return bad("请选择有效的图标来源", "iconType")
	}
	return nil
}

func validateCategoryIcon(tx *sql.Tx, c *Category) error {
	c.IconValue = strings.TrimSpace(c.IconValue)
	if c.IconType == "" {
		c.IconType = "builtin"
	}
	switch c.IconType {
	case "builtin":
		if c.Icon == "" {
			c.Icon = "Compass"
		}
		if !icons[c.Icon] {
			return bad("请选择内置图标", "icon")
		}
		c.IconValue = ""
	case "iconify":
		c.IconValue = strings.ToLower(c.IconValue)
		if len(c.IconValue) > 150 || !iconifyPattern.MatchString(c.IconValue) || !regexp.MustCompile(`[a-z]`).MatchString(strings.SplitN(c.IconValue, ":", 2)[1]) {
			return bad("请输入 Iconify 图标名，例如 lucide:rocket 或 mdi:robot", "iconValue")
		}
		if !icons[c.Icon] {
			c.Icon = "Compass"
		}
	case "image":
		if !icons[c.Icon] {
			c.Icon = "Compass"
		}
		if match := assetPattern.FindStringSubmatch(c.IconValue); match != nil {
			var count int
			if e := tx.QueryRow("SELECT COUNT(*) FROM icon_assets WHERE id=?", match[1]).Scan(&count); e != nil {
				return e
			}
			if count == 0 {
				return bad("上传的图标不存在，请重新上传", "iconValue")
			}
			return nil
		}
		u, e := url.Parse(c.IconValue)
		if e != nil || u.Hostname() == "" || u.User != nil || (u.Scheme != "http" && u.Scheme != "https") || len(c.IconValue) > 2048 {
			return bad("请输入 http(s) 图片链接，或上传本地图片", "iconValue")
		}
	default:
		return bad("请选择有效的图标来源", "iconType")
	}
	return nil
}

func decodeRasterIcon(body []byte) (mime string, width, height int, ok bool) {
	config, format, e := image.DecodeConfig(bytes.NewReader(body))
	mime = map[string]string{"png": "image/png", "jpeg": "image/jpeg", "gif": "image/gif", "webp": "image/webp"}[format]
	if e != nil || mime == "" || config.Width < 1 || config.Height < 1 || config.Width > 2048 || config.Height > 2048 {
		return "", 0, 0, false
	}
	if _, _, e = image.Decode(bytes.NewReader(body)); e != nil {
		return "", 0, 0, false
	}
	return mime, config.Width, config.Height, true
}

func decodeFetchedIcon(body []byte) (mime string, stored []byte, width, height int, ok bool) {
	if m, w, h, valid := decodeRasterIcon(body); valid {
		return m, body, w, h, true
	}
	if len(body) < 22 || len(body) > maxICOBytes {
		return "", nil, 0, 0, false
	}
	// ICO header: reserved(0), type(1=icon), image count(1..32)
	if binary.LittleEndian.Uint16(body[0:2]) != 0 || binary.LittleEndian.Uint16(body[2:4]) != 1 {
		return "", nil, 0, 0, false
	}
	count := int(binary.LittleEndian.Uint16(body[4:6]))
	if count < 1 || count > 32 || 6+count*16 > len(body) {
		return "", nil, 0, 0, false
	}
	var bestPNG []byte
	bestPNGW, bestPNGH := 0, 0
	bestICOW, bestICOH := 0, 0
	validEntries := 0
	for i := 0; i < count; i++ {
		entry := body[6+i*16 : 6+(i+1)*16]
		w := int(entry[0])
		if w == 0 {
			w = 256
		}
		h := int(entry[1])
		if h == 0 {
			h = 256
		}
		size := int(binary.LittleEndian.Uint32(entry[8:12]))
		offset := int(binary.LittleEndian.Uint32(entry[12:16]))
		if size <= 0 || offset < 6+count*16 || offset+size > len(body) {
			continue
		}
		validEntries++
		if w*h > bestICOW*bestICOH {
			bestICOW, bestICOH = w, h
		}
		frame := body[offset : offset+size]
		if bytes.HasPrefix(frame, pngSignature) {
			if m, pw, ph, valid := decodeRasterIcon(frame); valid && m == "image/png" && pw*ph >= bestPNGW*bestPNGH {
				bestPNG = append([]byte(nil), frame...)
				bestPNGW, bestPNGH = pw, ph
			}
		}
	}
	if len(bestPNG) > 0 {
		return "image/png", bestPNG, bestPNGW, bestPNGH, true
	}
	if validEntries > 0 && bestICOW > 0 && bestICOH > 0 {
		return "image/x-icon", body, bestICOW, bestICOH, true
	}
	return "", nil, 0, 0, false
}

func (s *Store) saveIconAsset(ctx context.Context, mime string, content []byte) (string, error) {
	sum := sha256.Sum256(content)
	id := hex.EncodeToString(sum[:])
	if _, e := s.DB.ExecContext(ctx, "INSERT INTO icon_assets(id,content_type,content) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING", id, mime, content); e != nil {
		return "", e
	}
	return "/api/v1/icons/" + id, nil
}

func isPublicIP(ip netip.Addr) bool {
	ip = ip.Unmap()
	if !ip.IsValid() || ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsMulticast() || ip.IsUnspecified() || ip.IsInterfaceLocalMulticast() {
		return false
	}
	// Block CGNAT 100.64.0.0/10 and benchmark/documentation ranges
	if ip.Is4() {
		b := ip.As4()
		if b[0] == 100 && b[1] >= 64 && b[1] <= 127 {
			return false
		}
		if b[0] == 0 {
			return false
		}
	}
	return true
}

func safeIconHTTPClient() *http.Client {
	dialer := &net.Dialer{Timeout: 4 * time.Second, KeepAlive: 15 * time.Second}
	transport := &http.Transport{
		Proxy: nil,
		DialContext: func(ctx context.Context, network, addr string) (net.Conn, error) {
			host, port, e := net.SplitHostPort(addr)
			if e != nil {
				return nil, e
			}
			ips, e := net.DefaultResolver.LookupNetIP(ctx, "ip", host)
			if e != nil {
				return nil, e
			}
			for _, ip := range ips {
				if isPublicIP(ip) {
					return dialer.DialContext(ctx, network, net.JoinHostPort(ip.String(), port))
				}
			}
			return nil, fmt.Errorf("blocked non-public host")
		},
		TLSHandshakeTimeout:   4 * time.Second,
		ResponseHeaderTimeout: 5 * time.Second,
		MaxIdleConns:          8,
		IdleConnTimeout:       15 * time.Second,
	}
	return &http.Client{
		Transport: transport,
		Timeout:   8 * time.Second,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= 4 {
				return fmt.Errorf("too many redirects")
			}
			if req.URL.Scheme != "http" && req.URL.Scheme != "https" {
				return fmt.Errorf("unsupported redirect scheme")
			}
			return nil
		},
	}
}

type iconCandidate struct {
	url   string
	score int
}

func parseIconLinks(base *url.URL, html string) []iconCandidate {
	var out []iconCandidate
	for _, tag := range linkTagPattern.FindAllString(html, 64) {
		attrs := map[string]string{}
		for _, m := range attrPattern.FindAllStringSubmatch(tag, -1) {
			val := m[2]
			if val == "" {
				val = m[3]
			}
			if val == "" {
				val = m[4]
			}
			attrs[strings.ToLower(m[1])] = strings.TrimSpace(val)
		}
		rel := strings.ToLower(attrs["rel"])
		href := attrs["href"]
		if href == "" || rel == "" {
			continue
		}
		tokens := strings.Fields(rel)
		hasIcon := false
		isApple := false
		for _, tok := range tokens {
			if tok == "apple-touch-icon" || tok == "apple-touch-icon-precomposed" {
				hasIcon = true
				isApple = true
			} else if tok == "icon" {
				hasIcon = true
			}
		}
		if !hasIcon {
			continue
		}
		ref, e := url.Parse(href)
		if e != nil {
			continue
		}
		resolved := base.ResolveReference(ref)
		if (resolved.Scheme != "http" && resolved.Scheme != "https") || resolved.Hostname() == "" || resolved.User != nil {
			continue
		}
		lowerPath := strings.ToLower(resolved.Path)
		lowerType := strings.ToLower(attrs["type"])
		if strings.HasSuffix(lowerPath, ".svg") || strings.Contains(lowerType, "svg") {
			continue
		}
		score := 100
		if isApple {
			score += 200
		}
		if strings.HasSuffix(lowerPath, ".png") || strings.Contains(lowerType, "png") {
			score += 40
		} else if strings.HasSuffix(lowerPath, ".webp") || strings.Contains(lowerType, "webp") {
			score += 35
		}
		for _, sizeTok := range strings.Fields(strings.ToLower(attrs["sizes"])) {
			parts := strings.Split(sizeTok, "x")
			if len(parts) == 2 {
				if n, err := strconv.Atoi(parts[0]); err == nil && n > 0 {
					if n >= 180 {
						score += 80
					} else if n >= 64 {
						score += 60
					} else if n >= 32 {
						score += 30
					}
				}
			}
		}
		out = append(out, iconCandidate{url: resolved.String(), score: score})
	}
	sort.SliceStable(out, func(i, j int) bool { return out[i].score > out[j].score })
	return out
}

func parseManifestLink(base *url.URL, html string) string {
	for _, tag := range linkTagPattern.FindAllString(html, 64) {
		attrs := map[string]string{}
		for _, m := range attrPattern.FindAllStringSubmatch(tag, -1) {
			val := m[2]
			if val == "" {
				val = m[3]
			}
			if val == "" {
				val = m[4]
			}
			attrs[strings.ToLower(m[1])] = strings.TrimSpace(val)
		}
		href := attrs["href"]
		if href == "" {
			continue
		}
		isManifest := false
		for _, tok := range strings.Fields(strings.ToLower(attrs["rel"])) {
			if tok == "manifest" {
				isManifest = true
				break
			}
		}
		if !isManifest {
			continue
		}
		ref, e := url.Parse(href)
		if e != nil {
			continue
		}
		resolved := base.ResolveReference(ref)
		if (resolved.Scheme == "http" || resolved.Scheme == "https") && resolved.Hostname() != "" && resolved.User == nil {
			return resolved.String()
		}
	}
	return ""
}

func parseManifestIcons(base *url.URL, body []byte) []iconCandidate {
	var manifest struct {
		Icons []struct {
			Src     string `json:"src"`
			Sizes   string `json:"sizes"`
			Type    string `json:"type"`
			Purpose string `json:"purpose"`
		} `json:"icons"`
	}
	if e := json.Unmarshal(body, &manifest); e != nil {
		return nil
	}
	var out []iconCandidate
	for _, ic := range manifest.Icons {
		if strings.TrimSpace(ic.Src) == "" {
			continue
		}
		ref, e := url.Parse(strings.TrimSpace(ic.Src))
		if e != nil {
			continue
		}
		resolved := base.ResolveReference(ref)
		if (resolved.Scheme != "http" && resolved.Scheme != "https") || resolved.Hostname() == "" || resolved.User != nil {
			continue
		}
		lowerPath := strings.ToLower(resolved.Path)
		lowerType := strings.ToLower(ic.Type)
		if strings.HasSuffix(lowerPath, ".svg") || strings.Contains(lowerType, "svg") {
			continue
		}
		score := 150
		if strings.Contains(strings.ToLower(ic.Purpose), "maskable") {
			score += 25
		}
		if strings.HasSuffix(lowerPath, ".png") || strings.Contains(lowerType, "png") {
			score += 40
		} else if strings.HasSuffix(lowerPath, ".webp") || strings.Contains(lowerType, "webp") {
			score += 35
		}
		for _, sizeTok := range strings.Fields(strings.ToLower(ic.Sizes)) {
			parts := strings.Split(sizeTok, "x")
			if len(parts) == 2 {
				if n, err := strconv.Atoi(parts[0]); err == nil && n > 0 {
					if n >= 180 && n <= 512 {
						score += 95
					} else if n >= 96 {
						score += 70
					} else if n >= 64 {
						score += 45
					}
				}
			}
		}
		out = append(out, iconCandidate{url: resolved.String(), score: score})
	}
	sort.SliceStable(out, func(i, j int) bool { return out[i].score > out[j].score })
	return out
}

func (a *Server) fetchRemote(ctx context.Context, client *http.Client, target string, maxBytes int64) (*url.URL, []byte, error) {
	req, e := http.NewRequestWithContext(ctx, http.MethodGet, target, nil)
	if e != nil {
		return nil, nil, e
	}
	req.Header.Set("User-Agent", "Shelf/"+Version+" (+https://github.com/nrjycyd/shelf)")
	req.Header.Set("Accept", "image/avif,image/webp,image/png,image/jpeg,image/gif,image/x-icon,text/html;q=0.8,*/*;q=0.5")
	resp, e := client.Do(req)
	if e != nil {
		return nil, nil, e
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return resp.Request.URL, nil, fmt.Errorf("status %d", resp.StatusCode)
	}
	body, e := io.ReadAll(io.LimitReader(resp.Body, maxBytes+1))
	if e != nil {
		return resp.Request.URL, nil, e
	}
	if int64(len(body)) > maxBytes {
		return resp.Request.URL, nil, fmt.Errorf("response too large")
	}
	return resp.Request.URL, body, nil
}

func (a *Server) fetchIconFromURL(w http.ResponseWriter, r *http.Request) {
	var in struct {
		URL string `json:"url"`
	}
	if e := decode(w, r, &in); e != nil {
		a.fail(w, e)
		return
	}
	raw := strings.TrimSpace(in.URL)
	parsed, e := url.Parse(raw)
	if e != nil || parsed.Hostname() == "" || parsed.User != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || len(raw) > 2048 {
		a.fail(w, bad("请输入有效的 http:// 或 https:// 网址", "url"))
		return
	}
	parsed.Host = strings.ToLower(parsed.Host)
	if parsed.Path == "" {
		parsed.Path = "/"
	}

	client := a.IconClient
	if client == nil {
		client = safeIconHTTPClient()
	}
	ctx, cancel := context.WithTimeout(r.Context(), 12*time.Second)
	defer cancel()

	var candidates []iconCandidate
	seen := map[string]bool{}
	addCandidate := func(u string, score int) {
		if u == "" || seen[u] {
			return
		}
		seen[u] = true
		candidates = append(candidates, iconCandidate{url: u, score: score})
	}

	baseURL := parsed
	if finalURL, htmlBytes, err := a.fetchRemote(ctx, client, parsed.String(), maxIconHTMLBytes); err == nil {
		if finalURL != nil {
			baseURL = finalURL
		}
		htmlStr := string(htmlBytes)
		for _, c := range parseIconLinks(baseURL, htmlStr) {
			addCandidate(c.url, c.score)
		}
		if manifestURL := parseManifestLink(baseURL, htmlStr); manifestURL != "" {
			if mFinal, mBytes, mErr := a.fetchRemote(ctx, client, manifestURL, maxIconManifestBytes); mErr == nil {
				mBase := baseURL
				if mFinal != nil {
					mBase = mFinal
				}
				for _, c := range parseManifestIcons(mBase, mBytes) {
					addCandidate(c.url, c.score)
				}
			}
		}
	}

	originRoot := &url.URL{Scheme: baseURL.Scheme, Host: baseURL.Host}
	addCandidate(originRoot.ResolveReference(&url.URL{Path: "/apple-touch-icon.png"}).String(), 50)
	addCandidate(originRoot.ResolveReference(&url.URL{Path: "/favicon.ico"}).String(), 10)
	if baseURL.Host != parsed.Host {
		origRoot := &url.URL{Scheme: parsed.Scheme, Host: parsed.Host}
		addCandidate(origRoot.ResolveReference(&url.URL{Path: "/favicon.ico"}).String(), 5)
	}
	sort.SliceStable(candidates, func(i, j int) bool { return candidates[i].score > candidates[j].score })

	tried := 0
	for _, c := range candidates {
		if tried >= 6 {
			break
		}
		tried++
		_, body, err := a.fetchRemote(ctx, client, c.url, maxIconBytes)
		if err != nil || len(body) == 0 {
			continue
		}
		mime, stored, width, height, ok := decodeFetchedIcon(body)
		if !ok {
			continue
		}
		assetURL, err := a.Store.saveIconAsset(r.Context(), mime, stored)
		if err != nil {
			a.fail(w, err)
			return
		}
		respond(w, 200, map[string]any{
			"url":    assetURL,
			"width":  width,
			"height": height,
			"source": c.url,
		})
		return
	}

	a.fail(w, &Problem{422, "未能从该网址提取到可用图标，保存后将由浏览器自动获取或显示文字标识", "url"})
}

func (a *Server) uploadIcon(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxIconBytes+(64<<10))
	if e := r.ParseMultipartForm(maxIconBytes); e != nil {
		a.fail(w, bad("图片不得超过 2 MB，请选择 PNG、JPEG、GIF 或 WebP", "file"))
		return
	}
	if r.MultipartForm != nil {
		defer r.MultipartForm.RemoveAll()
	}
	file, _, e := r.FormFile("file")
	if e != nil {
		a.fail(w, bad("请选择需要上传的图片", "file"))
		return
	}
	defer file.Close()
	body, e := io.ReadAll(io.LimitReader(file, maxIconBytes+1))
	if e != nil {
		a.fail(w, e)
		return
	}
	if len(body) > maxIconBytes {
		a.fail(w, bad("图片不得超过 2 MB", "file"))
		return
	}
	mime, width, height, ok := decodeRasterIcon(body)
	if !ok {
		a.fail(w, bad("请选择有效的 PNG、JPEG、GIF 或 WebP，尺寸不超过 2048×2048", "file"))
		return
	}
	assetURL, e := a.Store.saveIconAsset(r.Context(), mime, body)
	if e != nil {
		a.fail(w, e)
		return
	}
	respond(w, 200, map[string]any{"url": assetURL, "width": width, "height": height})
}

func (a *Server) serveIcon(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !assetPattern.MatchString("/api/v1/icons/" + id) {
		http.NotFound(w, r)
		return
	}
	var content []byte
	var mime string
	e := a.Store.DB.QueryRowContext(r.Context(), "SELECT content_type,content FROM icon_assets WHERE id=?", id).Scan(&mime, &content)
	if errors.Is(e, sql.ErrNoRows) {
		http.NotFound(w, r)
		return
	}
	if e != nil {
		a.fail(w, e)
		return
	}
	w.Header().Set("Content-Type", mime)
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	w.Header().Set("ETag", `"`+id+`"`)
	http.ServeContent(w, r, id, time.Time{}, bytes.NewReader(content))
}
