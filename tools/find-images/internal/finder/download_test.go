package finder

import "testing"

func TestSlugify(t *testing.T) {
	tests := []struct {
		input string
		want  string
	}{
		{"Portrait of a Man", "portrait-of-a-man"},
		{"  --Hello, World!  ", "hello-world"},
		{"Berlin U-Bahn", "berlin-u-bahn"},
		{"日本語", ""},
		{"", ""},
		{"The Quick Brown Fox Jumps Over The Lazy Dog Again And Again", "the-quick-brown-fox-jumps-over-the-lazy-dog-agai"},
	}

	for _, test := range tests {
		if got := slugify(test.input); got != test.want {
			t.Errorf("slugify(%q) = %q, want %q", test.input, got, test.want)
		}
	}
}

func TestExtensionFor(t *testing.T) {
	tests := []struct {
		mediaType string
		imageURL  string
		want      string
	}{
		{"image/jpeg", "https://example.com/image", ".jpg"},
		{"image/png", "https://example.com/image", ".png"},
		{"", "https://example.com/image.png", ".png"},
		{"", "https://example.com/image?id=1", ".jpg"},
	}

	for _, test := range tests {
		if got := extensionFor(test.mediaType, test.imageURL); got != test.want {
			t.Errorf(
				"extensionFor(%q, %q) = %q, want %q",
				test.mediaType,
				test.imageURL,
				got,
				test.want,
			)
		}
	}
}

func TestCandidateFilename(t *testing.T) {
	candidate := Candidate{
		Source: SourceMet,
		ID:     "436535",
		Title:  "Portrait of a Man",
	}
	got := candidateFilename(candidate, ".jpg")
	want := "met-436535-portrait-of-a-man.jpg"
	if got != want {
		t.Fatalf("candidateFilename() = %q, want %q", got, want)
	}
}
