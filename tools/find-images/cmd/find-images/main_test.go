package main

import (
	"reflect"
	"testing"

	"github.com/lucapette/find-images/internal/finder"
)

func TestParseSources(t *testing.T) {
	tests := []struct {
		name    string
		input   string
		want    []finder.Source
		wantErr bool
	}{
		{
			name:  "all",
			input: "all",
			want:  finder.AllSources,
		},
		{
			name:  "empty means all",
			input: "",
			want:  finder.AllSources,
		},
		{
			name:  "list",
			input: "met, cleveland",
			want:  []finder.Source{finder.SourceMet, finder.SourceCleveland},
		},
		{
			name:  "deduplicates",
			input: "met,met,artic",
			want:  []finder.Source{finder.SourceMet, finder.SourceArtic},
		},
		{
			name:    "unknown",
			input:   "met,rijksmuseum",
			wantErr: true,
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			got, err := parseSources(test.input)
			if test.wantErr {
				if err == nil {
					t.Fatalf("expected an error, got %v", got)
				}
				return
			}
			if err != nil {
				t.Fatalf("parseSources() error = %v", err)
			}
			if !reflect.DeepEqual(got, test.want) {
				t.Fatalf("parseSources() = %v, want %v", got, test.want)
			}
		})
	}
}
