package finder

import "testing"

func TestKindOf(t *testing.T) {
	tests := []struct {
		name      string
		candidate Candidate
		want      Kind
	}{
		{
			name:      "engraving is an artwork",
			candidate: Candidate{Source: SourceMet, Medium: "Engraving"},
			want:      KindArtwork,
		},
		{
			name:      "painting is an artwork",
			candidate: Candidate{Source: SourceMet, Medium: "Oil on canvas"},
			want:      KindArtwork,
		},
		{
			name:      "sculpture is an artwork",
			candidate: Candidate{Source: SourceCleveland, Medium: "Bronze"},
			want:      KindArtwork,
		},
		{
			name:      "albumen print is a photograph",
			candidate: Candidate{Source: SourceMet, Medium: "Albumen silver print from glass negative"},
			want:      KindPhotograph,
		},
		{
			name:      "salted paper print is a photograph, not a print",
			candidate: Candidate{Source: SourceMet, Medium: "Salted paper print from paper negative"},
			want:      KindPhotograph,
		},
		{
			name:      "daguerreotype is a photograph",
			candidate: Candidate{Source: SourceMet, Medium: "Daguerreotype"},
			want:      KindPhotograph,
		},
		{
			name:      "gelatin silver print is a photograph",
			candidate: Candidate{Source: SourceArtic, Medium: "Gelatin silver print"},
			want:      KindPhotograph,
		},
		{
			name:      "medium match ignores case",
			candidate: Candidate{Source: SourceMet, Medium: "OIL ON CANVAS"},
			want:      KindArtwork,
		},
		{
			name:      "commons without a medium is a photograph",
			candidate: Candidate{Source: SourceCommons},
			want:      KindPhotograph,
		},
		{
			name:      "openverse without a medium is a photograph",
			candidate: Candidate{Source: SourceOpenverse},
			want:      KindPhotograph,
		},
		{
			name:      "museum record without a medium is an artwork",
			candidate: Candidate{Source: SourceMet},
			want:      KindArtwork,
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			if got := KindOf(test.candidate); got != test.want {
				t.Fatalf("KindOf() = %q, want %q", got, test.want)
			}
		})
	}
}

func TestCountByKind(t *testing.T) {
	counts := CountByKind([]Candidate{
		{Source: SourceMet, Medium: "Etching"},
		{Source: SourceMet, Medium: "Oil on canvas"},
		{Source: SourceCommons},
	})

	if got := counts[KindArtwork]; got != 2 {
		t.Fatalf("artworks = %d, want 2", got)
	}
	if got := counts[KindPhotograph]; got != 1 {
		t.Fatalf("photographs = %d, want 1", got)
	}
}
