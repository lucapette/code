package finder

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestWriteContactSheetSplitsKinds(t *testing.T) {
	result := Result{
		Query:       "hiring",
		GeneratedAt: time.Date(2026, 12, 15, 10, 0, 0, 0, time.UTC),
		Sources:     AllSources,
		MinEdge:     2000,
		Candidates: []Candidate{
			{Source: SourceCommons, ID: "1", Title: "Interview"},
			{Source: SourceMet, ID: "2", Title: "The Etching", Medium: "Etching"},
		},
	}

	path := filepath.Join(t.TempDir(), "index.html")
	if err := WriteContactSheet(path, result); err != nil {
		t.Fatalf("WriteContactSheet() error = %v", err)
	}
	sheet := readSheet(t, path)

	photographs := strings.Index(sheet, ">Photographs <")
	artworks := strings.Index(sheet, ">Artworks <")
	if photographs < 0 || artworks < 0 {
		t.Fatalf("both group headings must render, got %d and %d", photographs, artworks)
	}
	if photographs > artworks {
		t.Fatal("photographs must come before artworks")
	}
	if !strings.Contains(sheet, "2 candidates") {
		t.Fatal("header must count all candidates")
	}
	if !strings.Contains(sheet, "1 photographs, 1 artworks") {
		t.Fatal("header must break the count down by kind")
	}
	if got := strings.Count(sheet, `<article class="card">`); got != 2 {
		t.Fatalf("cards = %d, want 2", got)
	}
}

func TestWriteContactSheetKeepsEmptyGroup(t *testing.T) {
	result := Result{
		Query:      "hiring",
		Sources:    AllSources,
		Candidates: []Candidate{{Source: SourceMet, ID: "1", Medium: "Engraving"}},
	}

	path := filepath.Join(t.TempDir(), "index.html")
	if err := WriteContactSheet(path, result); err != nil {
		t.Fatalf("WriteContactSheet() error = %v", err)
	}
	sheet := readSheet(t, path)

	if !strings.Contains(sheet, ">Photographs <") {
		t.Fatal("the empty photograph group must still render")
	}
	if !strings.Contains(sheet, "Nothing from these sources for this query.") {
		t.Fatal("the empty group must say so")
	}
}

func readSheet(t *testing.T, path string) string {
	t.Helper()

	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read %s: %v", path, err)
	}
	return string(data)
}
