package finder

import (
	"context"
	"strings"
	"time"
)

const (
	retryAttempts  = 4
	retryBaseDelay = 2 * time.Second
)

// retry runs fn until it succeeds, a non-transient error occurs, or the
// attempts run out. The public APIs produce these failures often enough that a
// single attempt is not worth reporting: rate limits, gateway errors, and
// Commons' "search is currently too busy".
func retry(ctx context.Context, fn func() error) error {
	var err error
	for attempt := range retryAttempts {
		if attempt > 0 {
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(time.Duration(attempt) * retryBaseDelay):
			}
		}

		if err = fn(); err == nil {
			return nil
		}
		if !transient(err) {
			return err
		}
	}
	return err
}

func transient(err error) bool {
	message := strings.ToLower(err.Error())
	for _, needle := range []string{
		"too busy",
		"429",
		"500",
		"502",
		"503",
		"504",
		"timeout",
		"connection reset",
	} {
		if strings.Contains(message, needle) {
			return true
		}
	}
	return false
}
