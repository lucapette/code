package finder

import (
	"strings"
	"testing"
)

func TestParseSipsOutput(t *testing.T) {
	tests := []struct {
		name    string
		output  string
		width   int
		height  int
		wantErr bool
	}{
		{
			name:   "one line",
			output: "/tmp/image.jpg|pixelWidth: 2400|pixelHeight: 1800|",
			width:  2400,
			height: 1800,
		},
		{
			name: "multiple lines",
			output: strings.Join([]string{
				"/tmp/image.jpg",
				"  pixelWidth: 4936",
				"  pixelHeight: 3296",
			}, "\n"),
			width:  4936,
			height: 3296,
		},
		{
			name:    "missing width",
			output:  "/tmp/image.jpg|pixelHeight: 1800|",
			wantErr: true,
		},
		{
			name:    "missing height",
			output:  "/tmp/image.jpg|pixelWidth: 2400|",
			wantErr: true,
		},
		{
			name:    "zero dimensions",
			output:  "/tmp/image.jpg|pixelWidth: 0|pixelHeight: 1800|",
			wantErr: true,
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			width, height, err := parseSipsOutput(test.output)
			if test.wantErr {
				if err == nil {
					t.Fatalf("expected an error, got %dx%d", width, height)
				}
				return
			}
			if err != nil {
				t.Fatalf("parseSipsOutput() error = %v", err)
			}
			if width != test.width || height != test.height {
				t.Fatalf("got %dx%d, want %dx%d", width, height, test.width, test.height)
			}
		})
	}
}
