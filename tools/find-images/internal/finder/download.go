package finder

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
)

// Downloader fetches candidate originals and verifies each one with sips.
type Downloader struct {
	Client   *Client
	SipsPath string
	MinEdge  int
}

// DownloadAll fetches candidates in parallel and preserves their order.
func (d *Downloader) DownloadAll(
	ctx context.Context,
	candidates []Candidate,
	outDir string,
	jobs int,
) []Candidate {
	results := mapLimit(
		ctx,
		candidates,
		jobs,
		func(ctx context.Context, candidate Candidate) (Candidate, error) {
			downloaded, err := d.download(ctx, candidate, outDir)
			if err != nil {
				candidate.Error = err.Error()
				return candidate, nil
			}
			return downloaded, nil
		},
	)

	downloaded := make([]Candidate, 0, len(results))
	for _, result := range results {
		if result.Value.Source == "" {
			continue
		}
		downloaded = append(downloaded, result.Value)
	}
	return downloaded
}

func (d *Downloader) download(
	ctx context.Context,
	candidate Candidate,
	outDir string,
) (Candidate, error) {
	var response *http.Response
	err := retry(ctx, func() error {
		var err error
		response, err = d.request(ctx, candidate.ImageURL)
		return err
	})
	if err != nil {
		return candidate, err
	}
	defer func() {
		_ = response.Body.Close()
	}()

	mediaType := strings.TrimSpace(strings.Split(response.Header.Get("Content-Type"), ";")[0])
	if mediaType != "" && !strings.HasPrefix(mediaType, "image/") {
		return candidate, fmt.Errorf("unexpected content type %q", mediaType)
	}

	temp, err := os.CreateTemp(outDir, ".find-images-*")
	if err != nil {
		return candidate, fmt.Errorf("create temp file: %w", err)
	}
	tempPath := temp.Name()
	defer func() {
		if tempPath != "" {
			_ = os.Remove(tempPath)
		}
	}()

	if _, err := io.Copy(temp, response.Body); err != nil {
		_ = temp.Close()
		return candidate, fmt.Errorf("write %s: %w", tempPath, err)
	}
	if err := temp.Close(); err != nil {
		return candidate, fmt.Errorf("close %s: %w", tempPath, err)
	}

	filename := candidateFilename(candidate, extensionFor(mediaType, candidate.ImageURL))
	finalPath := filepath.Join(outDir, filename)
	if err := os.Rename(tempPath, finalPath); err != nil {
		return candidate, fmt.Errorf("rename %s: %w", tempPath, err)
	}
	tempPath = ""

	width, height, err := sipsSize(ctx, d.SipsPath, finalPath)
	if err != nil {
		_ = os.Remove(finalPath)
		return candidate, err
	}

	candidate.File = filename
	candidate.Width = width
	candidate.Height = height
	candidate.TooSmall = d.MinEdge > 0 && max(width, height) < d.MinEdge
	return candidate, nil
}

func (d *Downloader) request(ctx context.Context, rawURL string) (*http.Response, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return nil, fmt.Errorf("create request: %w", err)
	}
	req.Header.Set("User-Agent", userAgent)
	req.Header.Set("AIC-User-Agent", aicUserAgent)
	req.Header.Set("Accept", "image/*")

	response, err := d.Client.HTTP.Do(req)
	if err != nil {
		return nil, fmt.Errorf("GET %s: %w", rawURL, err)
	}
	if response.StatusCode == http.StatusOK {
		return response, nil
	}

	body, _ := io.ReadAll(io.LimitReader(response.Body, 512))
	_ = response.Body.Close()
	return nil, fmt.Errorf(
		"GET %s: %s: %s",
		rawURL,
		response.Status,
		strings.TrimSpace(string(body)),
	)
}

func candidateFilename(candidate Candidate, extension string) string {
	parts := []string{string(candidate.Source)}
	if id := slugify(candidate.ID); id != "" {
		parts = append(parts, id)
	}
	if title := slugify(candidate.Title); title != "" {
		parts = append(parts, title)
	}
	return strings.Join(parts, "-") + extension
}

func slugify(value string) string {
	var builder strings.Builder
	lastDash := false
	for _, char := range strings.ToLower(value) {
		switch {
		case char >= 'a' && char <= 'z', char >= '0' && char <= '9':
			builder.WriteRune(char)
			lastDash = false
		default:
			if builder.Len() > 0 && !lastDash {
				builder.WriteByte('-')
				lastDash = true
			}
		}
	}

	slug := strings.Trim(builder.String(), "-")
	if len(slug) > 48 {
		slug = strings.Trim(slug[:48], "-")
	}
	return slug
}

func extensionFor(mediaType, imageURL string) string {
	switch mediaType {
	case "image/jpeg", "image/jpg":
		return ".jpg"
	case "image/png":
		return ".png"
	case "image/gif":
		return ".gif"
	case "image/webp":
		return ".webp"
	case "image/tiff":
		return ".tif"
	}

	parsed, err := url.Parse(imageURL)
	if err == nil {
		if extension := strings.ToLower(filepath.Ext(parsed.Path)); extension != "" {
			return extension
		}
	}
	return ".jpg"
}
