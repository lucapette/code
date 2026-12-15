package finder

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

const (
	userAgent    = "lucapette-me-image-research (+https://lucapette.me)"
	aicUserAgent = "lucapette-me-image-research (https://lucapette.me)"
)

// Source identifies a collection adapter.
type Source string

const (
	SourceMet       Source = "met"
	SourceArtic     Source = "artic"
	SourceCleveland Source = "cleveland"
	SourceCommons   Source = "commons"
	SourceOpenverse Source = "openverse"
)

// AllSources is the default source order.
var AllSources = []Source{
	SourceMet,
	SourceArtic,
	SourceCleveland,
	SourceCommons,
	SourceOpenverse,
}

// Label returns the human-readable collection name.
func (s Source) Label() string {
	switch s {
	case SourceMet:
		return "The Met"
	case SourceArtic:
		return "Art Institute of Chicago"
	case SourceCleveland:
		return "Cleveland Museum of Art"
	case SourceCommons:
		return "Wikimedia Commons"
	case SourceOpenverse:
		return "Openverse"
	default:
		return string(s)
	}
}

// Candidate is one work, downloaded and measured.
type Candidate struct {
	Source   Source `json:"source"`
	ID       string `json:"id"`
	Title    string `json:"title"`
	Artist   string `json:"artist"`
	Date     string `json:"date"`
	Medium   string `json:"medium"`
	License  string `json:"license"`
	PageURL  string `json:"pageUrl"`
	ImageURL string `json:"imageUrl"`
	File     string `json:"file,omitempty"`
	Width    int    `json:"width,omitempty"`
	Height   int    `json:"height,omitempty"`
	TooSmall bool   `json:"tooSmall,omitempty"`
	Error    string `json:"error,omitempty"`
}

// SourceLabel returns the collection label for templates.
func (c Candidate) SourceLabel() string {
	return c.Source.Label()
}

// DisplayTitle falls back to a stable label for untitled works.
func (c Candidate) DisplayTitle() string {
	if c.Title != "" {
		return c.Title
	}
	return "Untitled"
}

// DisplayArtist falls back to a stable label for unattributed works.
func (c Candidate) DisplayArtist() string {
	if c.Artist != "" {
		return c.Artist
	}
	return "Unknown maker"
}

// Client wraps the HTTP client used by the adapters.
type Client struct {
	HTTP *http.Client
}

// NewClient returns a client with a timeout long enough for large originals.
func NewClient() *Client {
	return &Client{
		HTTP: &http.Client{Timeout: 60 * time.Second},
	}
}

func (c *Client) getJSON(ctx context.Context, endpoint string, dst any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return fmt.Errorf("create request: %w", err)
	}
	req.Header.Set("User-Agent", userAgent)
	req.Header.Set("AIC-User-Agent", aicUserAgent)
	req.Header.Set("Accept", "application/json")

	resp, err := c.HTTP.Do(req)
	if err != nil {
		return fmt.Errorf("GET %s: %w", endpoint, err)
	}
	defer func() {
		_ = resp.Body.Close()
	}()

	if resp.StatusCode < http.StatusOK || resp.StatusCode >= http.StatusMultipleChoices {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return fmt.Errorf(
			"GET %s: %s: %s",
			endpoint,
			resp.Status,
			strings.TrimSpace(string(body)),
		)
	}
	if err := json.NewDecoder(resp.Body).Decode(dst); err != nil {
		return fmt.Errorf("decode %s: %w", endpoint, err)
	}
	return nil
}

func cleanText(value string) string {
	return strings.Join(strings.Fields(value), " ")
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if value != "" {
			return value
		}
	}
	return ""
}
