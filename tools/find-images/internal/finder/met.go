package finder

import (
	"context"
	"fmt"
	"net/url"
	"strconv"
)

const (
	metSearchEndpoint = "https://collectionapi.metmuseum.org/public/collection/v1.1/search"
	metObjectEndpoint = "https://collectionapi.metmuseum.org/public/collection/v1/objects/"
)

type metSearchResponse struct {
	ObjectIDs []int `json:"objectIDs"`
}

type metObject struct {
	ObjectID          int    `json:"objectID"`
	Title             string `json:"title"`
	ArtistDisplayName string `json:"artistDisplayName"`
	ObjectDate        string `json:"objectDate"`
	Medium            string `json:"medium"`
	IsPublicDomain    bool   `json:"isPublicDomain"`
	PrimaryImage      string `json:"primaryImage"`
	PrimaryImageSmall string `json:"primaryImageSmall"`
	ObjectURL         string `json:"objectURL"`
}

func searchMet(
	ctx context.Context,
	client *Client,
	query string,
	limit int,
	jobs int,
) ([]Candidate, error) {
	params := url.Values{}
	params.Set("q", query)
	params.Set("hasImages", "true")
	params.Set("limit", strconv.Itoa(min(limit*2, 40)))

	var search metSearchResponse
	endpoint := metSearchEndpoint + "?" + params.Encode()
	if err := client.getJSON(ctx, endpoint, &search); err != nil {
		return nil, fmt.Errorf("search: %w", err)
	}

	ids := search.ObjectIDs
	if len(ids) > limit*2 {
		ids = ids[:limit*2]
	}

	results := mapLimit(ctx, ids, jobs, func(ctx context.Context, id int) (*Candidate, error) {
		var object metObject
		objectEndpoint := metObjectEndpoint + strconv.Itoa(id)
		if err := client.getJSON(ctx, objectEndpoint, &object); err != nil {
			return nil, fmt.Errorf("object %d: %w", id, err)
		}
		if !object.IsPublicDomain {
			return nil, nil
		}

		imageURL := firstNonEmpty(
			cleanText(object.PrimaryImage),
			cleanText(object.PrimaryImageSmall),
		)
		if imageURL == "" {
			return nil, nil
		}

		objectID := object.ObjectID
		if objectID == 0 {
			objectID = id
		}
		pageURL := cleanText(object.ObjectURL)
		if pageURL == "" {
			pageURL = fmt.Sprintf("https://www.metmuseum.org/art/collection/search/%d", objectID)
		}

		return &Candidate{
			Source:   SourceMet,
			ID:       strconv.Itoa(objectID),
			Title:    cleanText(object.Title),
			Artist:   cleanText(object.ArtistDisplayName),
			Date:     cleanText(object.ObjectDate),
			Medium:   cleanText(object.Medium),
			License:  "CC0",
			PageURL:  pageURL,
			ImageURL: imageURL,
		}, nil
	})

	candidates := make([]Candidate, 0, limit)
	for _, result := range results {
		if result.Err != nil || result.Value == nil {
			continue
		}
		candidates = append(candidates, *result.Value)
		if len(candidates) >= limit {
			break
		}
	}
	return candidates, nil
}
