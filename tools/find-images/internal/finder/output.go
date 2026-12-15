package finder

import (
	"bytes"
	"encoding/json"
	"fmt"
	"html/template"
	"os"
	"strings"
	"time"
)

// Result is the metadata written next to the downloaded images.
type Result struct {
	Query       string      `json:"query"`
	GeneratedAt time.Time   `json:"generatedAt"`
	Sources     []Source    `json:"sources"`
	MinEdge     int         `json:"minEdge"`
	Candidates  []Candidate `json:"candidates"`
}

// WriteMetadata writes candidates.json.
func WriteMetadata(path string, result Result) error {
	data, err := json.MarshalIndent(result, "", "  ")
	if err != nil {
		return fmt.Errorf("marshal metadata: %w", err)
	}
	data = append(data, '\n')
	if err := os.WriteFile(path, data, 0o644); err != nil {
		return fmt.Errorf("write %s: %w", path, err)
	}
	return nil
}

// CandidateGroup is one contact-sheet section.
type CandidateGroup struct {
	Kind       Kind
	Label      string
	Detail     string
	Candidates []Candidate
}

// groupCandidates splits candidates into the fixed group order. Both groups are
// always present, even when one is empty: a missing modern group is a useful
// answer, not something to hide.
func groupCandidates(candidates []Candidate) []CandidateGroup {
	byKind := make(map[Kind][]Candidate, len(Kinds))
	for _, candidate := range candidates {
		kind := KindOf(candidate)
		byKind[kind] = append(byKind[kind], candidate)
	}

	groups := make([]CandidateGroup, 0, len(Kinds))
	for _, kind := range Kinds {
		groups = append(groups, CandidateGroup{
			Kind:       kind,
			Label:      kind.Label(),
			Detail:     kind.Detail(),
			Candidates: byKind[kind],
		})
	}
	return groups
}

// WriteContactSheet writes index.html, a static grid for looking at the
// candidates in a browser. No shortlist UI yet: this is the "look at the pics"
// stage.
func WriteContactSheet(path string, result Result) error {
	labels := make([]string, 0, len(result.Sources))
	for _, source := range result.Sources {
		labels = append(labels, source.Label())
	}

	tmpl, err := template.New("contact-sheet").Parse(contactSheetTemplate)
	if err != nil {
		return fmt.Errorf("parse contact sheet template: %w", err)
	}

	groups := groupCandidates(result.Candidates)
	counts := CountByKind(result.Candidates)

	var output bytes.Buffer
	data := struct {
		Result
		SourceLabels string
		Generated    string
		Groups       []CandidateGroup
		Photographs  int
		Artworks     int
	}{
		Result:       result,
		SourceLabels: strings.Join(labels, ", "),
		Generated:    result.GeneratedAt.Format("2 Jan 2006 15:04"),
		Groups:       groups,
		Photographs:  counts[KindPhotograph],
		Artworks:     counts[KindArtwork],
	}
	if err := tmpl.Execute(&output, data); err != nil {
		return fmt.Errorf("render contact sheet: %w", err)
	}
	if err := os.WriteFile(path, output.Bytes(), 0o644); err != nil {
		return fmt.Errorf("write %s: %w", path, err)
	}
	return nil
}

const contactSheetTemplate = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="icon" href="data:,">
  <title>Image candidates — {{.Query}}</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 2rem 2rem 3rem;
      background: #fffdf8;
      color: #232830;
      font-family: "Iowan Old Style", "Palatino Linotype", Charter, Georgia, serif;
      line-height: 1.45;
    }
    header, main, footer { max-width: 92rem; margin: 0 auto; }
    header { margin-bottom: 1.5rem; }
    h1 { margin: 0 0 0.3rem; font-size: 1.7rem; font-weight: 400; }
    header p { margin: 0.2rem 0; color: #5b6470; font-size: 0.9rem; }
    .note { max-width: 52rem; }
    .group + .group {
      margin-top: 2.75rem;
      padding-top: 2rem;
      border-top: 1px solid #e7e1d6;
    }
    .section-title { margin: 0 0 0.15rem; font-size: 1.1rem; font-weight: 400; }
    .section-title span { color: #6b7280; font-size: 0.85rem; }
    .section-detail { margin: 0 0 1rem; color: #6b7280; font-size: 0.82rem; }
    .empty { margin: 0; color: #6b7280; font-size: 0.9rem; font-style: italic; }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr));
      gap: 1.25rem;
    }
    .card {
      display: flex;
      flex-direction: column;
      overflow: hidden;
      border: 1px solid #e7e1d6;
      border-radius: 8px;
      background: #fff;
    }
    .image {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 15rem;
      padding: 0.6rem;
      background: #f6f1e8;
    }
    .image img { max-width: 100%; max-height: 100%; object-fit: contain; }
    .image.error {
      padding: 1.5rem;
      color: #8a2f2f;
      font-family: ui-monospace, "SF Mono", Menlo, monospace;
      font-size: 0.75rem;
      overflow-wrap: anywhere;
      text-align: center;
    }
    .meta { padding: 0.7rem 0.8rem 0.9rem; }
    .badge {
      margin: 0 0 0.35rem;
      color: #5b6470;
      font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 0.7rem;
      letter-spacing: 0.02em;
      text-transform: uppercase;
    }
    h2 { margin: 0 0 0.3rem; font-size: 1rem; font-weight: 400; line-height: 1.3; }
    .meta h2 a { color: inherit; text-decoration: none; }
    .meta h2 a:hover { text-decoration: underline; }
    p { margin: 0.2rem 0; }
    .meta p { color: #4b5563; font-size: 0.82rem; }
    .size { font-variant-numeric: tabular-nums; }
    .id {
      margin-top: 0.5rem;
      color: #6b7280;
      font-family: ui-monospace, "SF Mono", Menlo, monospace;
      font-size: 0.72rem;
    }
    footer {
      margin-top: 2rem;
      color: #6b7280;
      font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 0.75rem;
    }
  </style>
</head>
<body>
  <header>
    <h1>Image candidates: {{.Query}}</h1>
    <p>{{len .Candidates}} candidates from {{.SourceLabels}} · {{.Photographs}} photographs, {{.Artworks}} artworks · public domain / CC0 only · measured with sips</p>
    <p class="note">Minimum {{.MinEdge}}px on the long edge for a cover. Open the object page and confirm the licence before using anything.</p>
  </header>
  <main>
    {{range .Groups}}
    <section class="group">
      <h2 class="section-title">{{.Label}} <span>{{len .Candidates}}</span></h2>
      <p class="section-detail">{{.Detail}}</p>
      {{if .Candidates}}
      <div class="grid">
        {{range .Candidates}}
        <article class="card">
          {{if .File}}
          <a class="image" href="{{.File}}"><img src="{{.File}}" alt="{{.DisplayTitle}}" loading="lazy"></a>
          {{else}}
          <div class="image error">{{if .Error}}{{.Error}}{{else}}No image downloaded{{end}}</div>
          {{end}}
          <div class="meta">
            <p class="badge">{{.SourceLabel}} · {{.License}}</p>
            <h2>{{if .PageURL}}<a href="{{.PageURL}}" target="_blank" rel="noreferrer">{{.DisplayTitle}}</a>{{else}}{{.DisplayTitle}}{{end}}</h2>
            <p>{{.DisplayArtist}}{{if .Date}} · {{.Date}}{{end}}</p>
            {{if .Medium}}<p>{{.Medium}}</p>{{end}}
            {{if .Width}}<p class="size">{{.Width}} × {{.Height}}{{if .TooSmall}} · below {{$.MinEdge}}px{{end}}</p>{{end}}
            <p class="id">{{.Source}}:{{.ID}}</p>
          </div>
        </article>
        {{end}}
      </div>
      {{else}}
      <p class="empty">Nothing from these sources for this query.</p>
      {{end}}
    </section>
    {{end}}
  </main>
  <footer>Generated {{.Generated}} by tools/find-images.</footer>
</body>
</html>
`
