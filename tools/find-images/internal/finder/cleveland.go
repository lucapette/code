package finder

import (
	"context"
	"fmt"
	"net/url"
	"strconv"
	"strings"
)

const clevelandSearchEndpoint = "https://openaccess-api.clevelandart.org/api/artworks/"

type clevelandResponse struct {
	Data []clevelandArtwork `json:"data"`
}

type clevelandArtwork struct {
	ID                 int    `json:"id"`
	AccessionNumber    string `json:"accession_number"`
	Title              string `json:"title"`
	CreationDate       string `json:"creation_date"`
	Technique          string `json:"technique"`
	ShareLicenseStatus string `json:"share_license_status"`
	URL                string `json:"url"`
	Creators           []struct {
		Description string `json:"description"`
	} `json:"creators"`
	Images struct {
		Web struct {
			URL string `json:"url"`
		} `json:"web"`
		Print struct {
			URL string `json:"url"`
		} `json:"print"`
	} `json:"images"`
}

func searchCleveland(
	ctx context.Context,
	client *Client,
	query string,
	limit int,
	_ int,
) ([]Candidate, error) {
	params := url.Values{}
	params.Set("q", query)
	params.Set("cc0", "1")
	params.Set("has_image", "1")
	params.Set("limit", strconv.Itoa(min(limit*2, 40)))

	var response clevelandResponse
	endpoint := clevelandSearchEndpoint + "?" + params.Encode()
	if err := client.getJSON(ctx, endpoint, &response); err != nil {
		return nil, fmt.Errorf("search: %w", err)
	}

	candidates := make([]Candidate, 0, limit)
	for _, item := range response.Data {
		if item.ShareLicenseStatus != "CC0" || item.ID == 0 {
			continue
		}
		imageURL := firstNonEmpty(
			cleanText(item.Images.Print.URL),
			cleanText(item.Images.Web.URL),
		)
		if imageURL == "" {
			continue
		}

		creators := make([]string, 0, len(item.Creators))
		for _, creator := range item.Creators {
			if description := cleanText(creator.Description); description != "" {
				creators = append(creators, description)
			}
		}

		pageURL := cleanText(item.URL)
		if pageURL == "" {
			pageURL = fmt.Sprintf(
				"https://www.clevelandart.org/art/%s",
				firstNonEmpty(item.AccessionNumber, strconv.Itoa(item.ID)),
			)
		}

		candidates = append(candidates, Candidate{
			Source:   SourceCleveland,
			ID:       strconv.Itoa(item.ID),
			Title:    cleanText(item.Title),
			Artist:   strings.Join(creators, ", "),
			Date:     cleanText(item.CreationDate),
			Medium:   cleanText(item.Technique),
			License:  "CC0",
			PageURL:  pageURL,
			ImageURL: imageURL,
		})
		if len(candidates) >= limit {
			break
		}
	}
	return candidates, nil
}
