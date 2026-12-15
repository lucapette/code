package finder

import "testing"

func TestOpenverseLicense(t *testing.T) {
	tests := []struct {
		input  string
		want   string
		wantOK bool
	}{
		{"cc0", "CC0", true},
		{"CC0", "CC0", true},
		{"pdm", "Public Domain Mark", true},
		{"by", "", false},
		{"by-sa", "", false},
		{"", "", false},
	}

	for _, test := range tests {
		got, ok := openverseLicense(test.input)
		if ok != test.wantOK || got != test.want {
			t.Errorf(
				"openverseLicense(%q) = %q, %v; want %q, %v",
				test.input,
				got,
				ok,
				test.want,
				test.wantOK,
			)
		}
	}
}
