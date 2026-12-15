package finder

import (
	"errors"
	"testing"
)

func TestTransient(t *testing.T) {
	tests := []struct {
		err   error
		want  bool
		label string
	}{
		{errors.New("search: cirrussearch-too-busy-error: Search is currently too busy"), true, "commons"},
		{errors.New("GET https://example.com: 504 Gateway Timeout"), true, "gateway"},
		{errors.New("GET https://example.com: 429 Too Many Requests"), true, "rate limit"},
		{errors.New("decode response: invalid character"), false, "bad payload"},
		{errors.New("unknown source"), false, "programming error"},
	}

	for _, test := range tests {
		if got := transient(test.err); got != test.want {
			t.Errorf("transient(%q) = %v, want %v (%s)", test.err, got, test.want, test.label)
		}
	}
}
