package finder

import (
	"context"
	"sync"
)

type mapResult[T any] struct {
	Value T
	Err   error
}

// mapLimit runs fn over items with at most workers goroutines and keeps the
// result slice in the input order. It is deliberately small: the adapters need
// bounded parallelism, not a job system.
func mapLimit[T, R any](
	ctx context.Context,
	items []T,
	workers int,
	fn func(context.Context, T) (R, error),
) []mapResult[R] {
	results := make([]mapResult[R], len(items))
	if len(items) == 0 {
		return results
	}
	if workers < 1 {
		workers = 1
	}
	if workers > len(items) {
		workers = len(items)
	}

	indices := make(chan int)
	var wg sync.WaitGroup
	wg.Add(workers)

	for range workers {
		go func() {
			defer wg.Done()
			for index := range indices {
				if ctx.Err() != nil {
					return
				}
				value, err := fn(ctx, items[index])
				results[index] = mapResult[R]{Value: value, Err: err}
			}
		}()
	}

send:
	for index := range items {
		select {
		case indices <- index:
		case <-ctx.Done():
			break send
		}
	}
	close(indices)
	wg.Wait()

	return results
}
