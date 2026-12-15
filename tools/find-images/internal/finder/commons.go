package finder

import (
	"context"
	"encoding/json"
	"fmt"
	"html"
	"net/url"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
)

const (
	commonsEndpoint = "https://commons.wikimedia.org/w/api.php"
	// Commons originals are often much larger than a cover needs, and some are
	// hundreds of megabytes. Skip the monsters instead of filling the temp
	// directory with them.
	maxCommonsBytes = 60 << 20
)

type commonsResponse struct {
	Error *struct {
		Code string `json:"code"`
		Info string `json:"info"`
	} `json:"error"`
	Query struct {
		Pages map[string]commonsPage `json:"pages"`
	} `json:"query"`
}

type commonsPage struct {
	PageID    int                `json:"pageid"`
	Title     string             `json:"title"`
	Index     int                `json:"index"`
	ImageInfo []commonsImageInfo `json:"imageinfo"`
}

type commonsImageInfo struct {
	URL            string          `json:"url"`
	DescriptionURL string          `json:"descriptionurl"`
	Width          int             `json:"width"`
	Height         int             `json:"height"`
	Size           int64           `json:"size"`
	Mime           string          `json:"mime"`
	ExtMetadata    commonsMetadata `json:"extmetadata"`
}

type commonsMetadata map[string]struct {
	Value json.RawMessage `json:"value"`
}

func searchCommons(
	ctx context.Context,
	client *Client,
	query string,
	limit int,
	_ int,
) ([]Candidate, error) {
	response, err := commonsSearch(ctx, client, query, limit)
	if err != nil {
		return nil, err
	}

	pages := make([]commonsPage, 0, len(response.Query.Pages))
	for _, page := range response.Query.Pages {
		pages = append(pages, page)
	}
	sort.Slice(pages, func(i, j int) bool {
		return pages[i].Index < pages[j].Index
	})

	candidates := make([]Candidate, 0, limit)
	for _, page := range pages {
		candidate, ok := commonsCandidate(page)
		if !ok {
			continue
		}
		candidates = append(candidates, candidate)
		if len(candidates) >= limit {
			break
		}
	}
	return candidates, nil
}

func commonsSearch(
	ctx context.Context,
	client *Client,
	query string,
	limit int,
) (commonsResponse, error) {
	var response commonsResponse
	err := retry(ctx, func() error {
		attempt, err := commonsSearchOnce(ctx, client, query, limit)
		if err != nil {
			return err
		}
		response = attempt
		return nil
	})
	if err != nil {
		return commonsResponse{}, err
	}
	return response, nil
}

func commonsSearchOnce(
	ctx context.Context,
	client *Client,
	query string,
	limit int,
) (commonsResponse, error) {
	params := url.Values{}
	params.Set("action", "query")
	params.Set("format", "json")
	params.Set("generator", "search")
	params.Set("gsrsearch", query+" filetype:bitmap")
	params.Set("gsrnamespace", "6")
	params.Set("gsrlimit", strconv.Itoa(min(limit*8, 50)))
	params.Set("prop", "imageinfo")
	params.Set("iiprop", "url|size|mime|extmetadata")

	var response commonsResponse
	endpoint := commonsEndpoint + "?" + params.Encode()
	if err := client.getJSON(ctx, endpoint, &response); err != nil {
		return commonsResponse{}, fmt.Errorf("search: %w", err)
	}
	if response.Error != nil {
		return commonsResponse{}, fmt.Errorf(
			"search: %s: %s",
			response.Error.Code,
			response.Error.Info,
		)
	}
	return response, nil
}

func commonsCandidate(page commonsPage) (Candidate, bool) {
	if page.PageID == 0 || len(page.ImageInfo) == 0 {
		return Candidate{}, false
	}

	info := page.ImageInfo[0]
	if info.Width == 0 || info.Height == 0 || info.URL == "" {
		return Candidate{}, false
	}
	if info.Size > maxCommonsBytes {
		return Candidate{}, false
	}
	switch info.Mime {
	case "image/jpeg", "image/png", "image/webp":
	default:
		return Candidate{}, false
	}

	license, ok := commonsLicense(
		commonsRawString(info.ExtMetadata["LicenseShortName"].Value),
	)
	if !ok {
		return Candidate{}, false
	}

	return Candidate{
		Source:   SourceCommons,
		ID:       strconv.Itoa(page.PageID),
		Title:    commonsTitle(page.Title),
		Artist:   commonsField(info.ExtMetadata, "Artist"),
		Date:     commonsField(info.ExtMetadata, "DateTimeOriginal"),
		License:  license,
		PageURL:  cleanURL(info.DescriptionURL),
		ImageURL: cleanURL(info.URL),
	}, true
}

// commonsLicense accepts only the licence marks the covers may use: CC0 and
// public domain. Everything else, including the CC BY variants, is dropped.
func commonsLicense(value string) (string, bool) {
	short := strings.ToLower(cleanText(value))
	switch {
	case short == "cc0", strings.HasPrefix(short, "cc0 "), strings.HasPrefix(short, "cc0-"):
		return "CC0", true
	case short == "pd", strings.HasPrefix(short, "public domain"), strings.HasPrefix(short, "pd-"):
		return "Public domain", true
	default:
		return "", false
	}
}

func commonsTitle(title string) string {
	title = strings.TrimPrefix(title, "File:")
	title = strings.ReplaceAll(title, "_", " ")
	if extension := filepath.Ext(title); extension != "" && len(extension) <= 5 {
		title = strings.TrimSuffix(title, extension)
	}
	return cleanText(title)
}

func commonsField(metadata commonsMetadata, key string) string {
	return cleanText(stripHTML(commonsRawString(metadata[key].Value)))
}

// commonsRawString reads an extmetadata value. Most are JSON strings, but some
// fields, CommonsMetadataExtension for one, are numbers.
func commonsRawString(raw json.RawMessage) string {
	if len(raw) == 0 {
		return ""
	}
	var text string
	if err := json.Unmarshal(raw, &text); err == nil {
		return text
	}
	return string(raw)
}

var htmlTagPattern = regexp.MustCompile(`<[^>]*>`)

func stripHTML(value string) string {
	return html.UnescapeString(htmlTagPattern.ReplaceAllString(value, " "))
}

func cleanURL(raw string) string {
	parsed, err := url.Parse(raw)
	if err != nil {
		return raw
	}
	parsed.RawQuery = ""
	return parsed.String()
}
