package finder

import (
	"context"
	"fmt"
	"sync"
)

// SearchResult is the combined result of all requested adapters.
type SearchResult struct {
	Candidates []Candidate
	Counts     map[Source]int
	Errors     []error
}

type sourceResult struct {
	candidates []Candidate
	err        error
}

// SearchAll queries every source in parallel and merges the results in the
// requested source order. A failing source does not discard the others.
func SearchAll(
	ctx context.Context,
	client *Client,
	query string,
	sources []Source,
	limit int,
	jobs int,
) SearchResult {
	results := make([]sourceResult, len(sources))
	var wg sync.WaitGroup

	for index, source := range sources {
		wg.Add(1)
		go func(index int, source Source) {
			defer wg.Done()

			var (
				candidates []Candidate
				err        error
			)
			switch source {
			case SourceMet:
				candidates, err = searchMet(ctx, client, query, limit, jobs)
			case SourceArtic:
				candidates, err = searchArtic(ctx, client, query, limit, jobs)
			case SourceCleveland:
				candidates, err = searchCleveland(ctx, client, query, limit, jobs)
			case SourceCommons:
				candidates, err = searchCommons(ctx, client, query, limit, jobs)
			case SourceOpenverse:
				candidates, err = searchOpenverse(ctx, client, query, limit, jobs)
			default:
				err = fmt.Errorf("unknown source %q", source)
			}
			results[index] = sourceResult{candidates: candidates, err: err}
		}(index, source)
	}
	wg.Wait()

	combined := SearchResult{
		Counts: make(map[Source]int, len(sources)),
	}
	for index, result := range results {
		source := sources[index]
		if result.err != nil {
			combined.Errors = append(
				combined.Errors,
				fmt.Errorf("%s: %w", source, result.err),
			)
			continue
		}
		combined.Counts[source] = len(result.candidates)
		combined.Candidates = append(combined.Candidates, result.candidates...)
	}
	return combined
}
