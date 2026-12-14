package finder

import (
	"context"
	"fmt"
	"net/url"
	"strconv"
)

const articSearchEndpoint = "https://api.artic.edu/api/v1/artworks/search"

type articResponse struct {
	Data []struct {
		ID             int    `json:"id"`
		Title          string `json:"title"`
		ImageID        string `json:"image_id"`
		ArtistDisplay  string `json:"artist_display"`
		DateDisplay    string `json:"date_display"`
		MediumDisplay  string `json:"medium_display"`
		IsPublicDomain bool   `json:"is_public_domain"`
	} `json:"data"`
}

func searchArtic(
	ctx context.Context,
	client *Client,
	query string,
	limit int,
	_ int,
) ([]Candidate, error) {
	params := url.Values{}
	params.Set("q", query)
	params.Set("limit", strconv.Itoa(min(limit*2, 40)))
	params.Set(
		"fields",
		"id,title,image_id,artist_display,date_display,medium_display,is_public_domain",
	)

	var response articResponse
	endpoint := articSearchEndpoint + "?" + params.Encode()
	if err := client.getJSON(ctx, endpoint, &response); err != nil {
		return nil, fmt.Errorf("search: %w", err)
	}

	candidates := make([]Candidate, 0, limit)
	for _, item := range response.Data {
		if !item.IsPublicDomain || item.ImageID == "" || item.ID == 0 {
			continue
		}
		candidates = append(candidates, Candidate{
			Source:  SourceArtic,
			ID:      strconv.Itoa(item.ID),
			Title:   cleanText(item.Title),
			Artist:  cleanText(item.ArtistDisplay),
			Date:    cleanText(item.DateDisplay),
			Medium:  cleanText(item.MediumDisplay),
			License: "CC0",
			PageURL: fmt.Sprintf("https://www.artic.edu/artworks/%d", item.ID),
			// AIC's IIIF allowlist blocks `full/full`; `!3000,3000` is an
			// allowed fit-within size and leaves smaller originals untouched.
			ImageURL: fmt.Sprintf(
				"https://www.artic.edu/iiif/2/%s/full/!3000,3000/0/default.jpg",
				item.ImageID,
			),
		})
		if len(candidates) >= limit {
			break
		}
	}
	return candidates, nil
}
