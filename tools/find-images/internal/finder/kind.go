package finder

import "strings"

// Kind is the cover-facing split: camera-made photographs and artworks
// (paintings, prints, drawings, objects). They take different treatments, so
// the contact sheet never mixes them.
type Kind string

const (
	KindPhotograph Kind = "photograph"
	KindArtwork    Kind = "artwork"
)

// Kinds is the order the contact sheet uses.
var Kinds = []Kind{KindPhotograph, KindArtwork}

// Label returns the heading for a kind.
func (k Kind) Label() string {
	switch k {
	case KindPhotograph:
		return "Photographs"
	case KindArtwork:
		return "Artworks"
	default:
		return string(k)
	}
}

// Detail returns the short explanation printed under a kind heading.
func (k Kind) Detail() string {
	switch k {
	case KindPhotograph:
		return "modern subjects, camera-made images"
	case KindArtwork:
		return "paintings, prints, drawings and objects"
	default:
		return ""
	}
}

// photographicMediums are the words that mark a record as a photograph. The
// check runs before the artwork fallback because photographic print processes
// are full of print words: a salted paper print is a photograph, not a print.
var photographicMediums = []string{
	"photograph",
	"albumen",
	"gelatin silver",
	"gelatin-silver",
	"salted paper",
	"daguerreotype",
	"ambrotype",
	"tintype",
	"ferrotype",
	"cyanotype",
	"calotype",
	"collodion",
	"platinum print",
	"palladium print",
	"chromogenic",
	"c-print",
	"dye transfer",
	"inkjet",
	"digital print",
	"pigment print",
}

// KindOf classifies a candidate from its medium. Museum records state a
// medium, so anything that is not photographic is an artwork. Commons and
// Openverse do not return one, and both are the modern-photography sources, so
// they default to photographs.
func KindOf(candidate Candidate) Kind {
	medium := strings.ToLower(candidate.Medium)
	for _, marker := range photographicMediums {
		if strings.Contains(medium, marker) {
			return KindPhotograph
		}
	}
	if strings.TrimSpace(medium) != "" {
		return KindArtwork
	}

	switch candidate.Source {
	case SourceCommons, SourceOpenverse:
		return KindPhotograph
	default:
		return KindArtwork
	}
}

// CountByKind counts candidates per group, for the terminal summary.
func CountByKind(candidates []Candidate) map[Kind]int {
	counts := make(map[Kind]int, len(Kinds))
	for _, candidate := range candidates {
		counts[KindOf(candidate)]++
	}
	return counts
}
