package finder

import (
	"context"
	"sync/atomic"
	"testing"
)

func TestMapLimitPreservesOrder(t *testing.T) {
	items := []int{1, 2, 3, 4, 5}
	results := mapLimit(
		context.Background(),
		items,
		3,
		func(_ context.Context, item int) (int, error) {
			return item * item, nil
		},
	)

	for index, result := range results {
		if result.Err != nil {
			t.Fatalf("result %d error = %v", index, result.Err)
		}
		if result.Value != items[index]*items[index] {
			t.Fatalf(
				"result %d = %d, want %d",
				index,
				result.Value,
				items[index]*items[index],
			)
		}
	}
}

func TestMapLimitRespectsWorkerLimit(t *testing.T) {
	var running atomic.Int32
	var peak atomic.Int32
	items := make([]int, 20)

	results := mapLimit(
		context.Background(),
		items,
		3,
		func(_ context.Context, item int) (int, error) {
			current := running.Add(1)
			for {
				previous := peak.Load()
				if current <= previous || peak.CompareAndSwap(previous, current) {
					break
				}
			}
			running.Add(-1)
			return item, nil
		},
	)

	for index, result := range results {
		if result.Err != nil {
			t.Fatalf("result %d error = %v", index, result.Err)
		}
	}
	if got := peak.Load(); got > 3 {
		t.Fatalf("peak concurrency = %d, want at most 3", got)
	}
}
