package finder

import (
	"context"
	"fmt"
	"net/url"
	"strconv"
	"strings"
)

const openverseEndpoint = "https://api.openverse.org/v1/images/"

type openverseResponse struct {
	Results []openverseResult `json:"results"`
}

type openverseResult struct {
	ID                string `json:"id"`
	Title             string `json:"title"`
	Creator           string `json:"creator"`
	URL               string `json:"url"`
	ForeignLandingURL string `json:"foreign_landing_url"`
	License           string `json:"license"`
	LicenseVersion    string `json:"license_version"`
	Source            string `json:"source"`
	Width             int    `json:"width"`
	Height            int    `json:"height"`
}

func searchOpenverse(
	ctx context.Context,
	client *Client,
	query string,
	limit int,
	_ int,
) ([]Candidate, error) {
	params := url.Values{}
	params.Set("q", query)
	// CC0 and the public domain mark are the only marks the covers may use.
	params.Set("license", "cc0,pdm")
	params.Set("page_size", strconv.Itoa(limit))
	// Stock photography is the one thing the covers never look like.
	params.Set("excluded_source", "stocksnap")
	params.Set("mature", "false")

	var response openverseResponse
	endpoint := openverseEndpoint + "?" + params.Encode()
	err := retry(ctx, func() error {
		var attempt openverseResponse
		if err := client.getJSON(ctx, endpoint, &attempt); err != nil {
			return fmt.Errorf("search: %w", err)
		}
		response = attempt
		return nil
	})
	if err != nil {
		return nil, err
	}

	candidates := make([]Candidate, 0, limit)
	for _, item := range response.Results {
		license, ok := openverseLicense(item.License)
		if !ok || item.URL == "" || item.ForeignLandingURL == "" {
			continue
		}
		candidates = append(candidates, Candidate{
			Source:   SourceOpenverse,
			ID:       item.ID,
			Title:    cleanText(item.Title),
			Artist:   cleanText(item.Creator),
			License:  license,
			PageURL:  item.ForeignLandingURL,
			ImageURL: item.URL,
		})
		if len(candidates) >= limit {
			break
		}
	}
	return candidates, nil
}

func openverseLicense(value string) (string, bool) {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "cc0":
		return "CC0", true
	case "pdm":
		return "Public Domain Mark", true
	default:
		return "", false
	}
}
