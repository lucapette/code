package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"time"

	"github.com/lucapette/find-images/internal/finder"
)

type options struct {
	query   string
	sources []finder.Source
	limit   int
	jobs    int
	minEdge int
	outDir  string
}

func main() {
	if err := run(); err != nil {
		fmt.Fprintf(os.Stderr, "find-images: %v\n", err)
		os.Exit(1)
	}
}

func run() error {
	opts, err := parseOptions(os.Args[1:])
	if errors.Is(err, flag.ErrHelp) {
		return nil
	}
	if err != nil {
		return err
	}

	sipsPath, err := finder.CheckSips()
	if err != nil {
		return err
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	defer stop()

	client := finder.NewClient()
	fmt.Printf(
		"Searching %s for %q (%d per source, %d jobs)...\n",
		sourceLabels(opts.sources),
		opts.query,
		opts.limit,
		opts.jobs,
	)

	report := finder.SearchAll(
		ctx,
		client,
		opts.query,
		opts.sources,
		opts.limit,
		opts.jobs,
	)
	for _, searchErr := range report.Errors {
		fmt.Fprintf(os.Stderr, "warning: %v\n", searchErr)
	}
	if len(report.Candidates) == 0 {
		return fmt.Errorf("no public-domain candidates found for %q", opts.query)
	}

	counts := make([]string, 0, len(opts.sources))
	for _, source := range opts.sources {
		counts = append(counts, fmt.Sprintf("%s %d", source, report.Counts[source]))
	}
	fmt.Printf(
		"Found %d candidate(s) for %q (%s).\n",
		len(report.Candidates),
		opts.query,
		strings.Join(counts, ", "),
	)
	kinds := finder.CountByKind(report.Candidates)
	fmt.Printf(
		"Breakdown: %d photograph(s), %d artwork(s).\n",
		kinds[finder.KindPhotograph],
		kinds[finder.KindArtwork],
	)

	outDir, err := resolveOutDir(opts.outDir)
	if err != nil {
		return err
	}
	fmt.Printf("Downloading originals to %s...\n", outDir)

	downloader := &finder.Downloader{
		Client:   client,
		SipsPath: sipsPath,
		MinEdge:  opts.minEdge,
	}
	candidates := downloader.DownloadAll(ctx, report.Candidates, outDir, opts.jobs)

	generatedAt := time.Now().UTC()
	result := finder.Result{
		Query:       opts.query,
		GeneratedAt: generatedAt,
		Sources:     opts.sources,
		MinEdge:     opts.minEdge,
		Candidates:  candidates,
	}
	if err := finder.WriteMetadata(filepath.Join(outDir, "candidates.json"), result); err != nil {
		return err
	}
	if err := finder.WriteContactSheet(filepath.Join(outDir, "index.html"), result); err != nil {
		return err
	}

	downloaded, failed, small := 0, 0, 0
	for _, candidate := range candidates {
		if candidate.File != "" {
			downloaded++
		} else if candidate.Error != "" {
			failed++
		}
		if candidate.TooSmall {
			small++
		}
	}

	fmt.Printf(
		"Downloaded %d/%d image(s), verified with sips.\n",
		downloaded,
		len(candidates),
	)
	if failed > 0 {
		fmt.Fprintf(os.Stderr, "warning: %d candidate(s) could not be downloaded or measured\n", failed)
	}
	if small > 0 {
		fmt.Printf("%d candidate(s) are below %dpx on the long edge.\n", small, opts.minEdge)
	}
	if downloaded == 0 {
		return fmt.Errorf("no images downloaded; see %s", outDir)
	}

	fmt.Printf("Candidates:    %s\n", outDir)
	fmt.Printf("Contact sheet: %s\n", filepath.Join(outDir, "index.html"))
	fmt.Printf("Metadata:      %s\n", filepath.Join(outDir, "candidates.json"))
	return nil
}

func parseOptions(args []string) (options, error) {
	fs := flag.NewFlagSet("find-images", flag.ContinueOnError)
	fs.SetOutput(os.Stderr)
	fs.Usage = func() {
		fmt.Fprintf(
			os.Stderr,
			"Usage: find-images -q \"writing master\" [-source met,artic,cleveland,commons,openverse] [-limit 8] [-jobs 6] [-min-edge 2000] [-out DIR]\n",
		)
		fs.PrintDefaults()
	}

	query := fs.String("q", "", "search query (required)")
	sourceArg := fs.String(
		"source",
		"all",
		"comma-separated sources: met, artic, cleveland, commons, openverse, or all",
	)
	limit := fs.Int("limit", 8, "candidates per source (1-20)")
	jobs := fs.Int("jobs", 6, "maximum concurrent requests (1-32)")
	minEdge := fs.Int("min-edge", 2000, "warn below this many pixels on the long edge")
	outDir := fs.String("out", "", "output directory (default: a new temp directory)")

	if err := fs.Parse(args); err != nil {
		return options{}, err
	}
	if strings.TrimSpace(*query) == "" {
		return options{}, errors.New(`-q is required, for example -q "writing master"`)
	}
	if *limit < 1 || *limit > 20 {
		return options{}, errors.New("-limit must be between 1 and 20")
	}
	if *jobs < 1 || *jobs > 32 {
		return options{}, errors.New("-jobs must be between 1 and 32")
	}
	if *minEdge < 0 {
		return options{}, errors.New("-min-edge cannot be negative")
	}

	sources, err := parseSources(*sourceArg)
	if err != nil {
		return options{}, err
	}

	return options{
		query:   strings.TrimSpace(*query),
		sources: sources,
		limit:   *limit,
		jobs:    *jobs,
		minEdge: *minEdge,
		outDir:  *outDir,
	}, nil
}

func parseSources(value string) ([]finder.Source, error) {
	if strings.TrimSpace(value) == "" || strings.EqualFold(strings.TrimSpace(value), "all") {
		return finder.AllSources, nil
	}

	seen := make(map[finder.Source]bool)
	sources := make([]finder.Source, 0, len(finder.AllSources))
	for _, part := range strings.Split(value, ",") {
		source := finder.Source(strings.ToLower(strings.TrimSpace(part)))
		valid := false
		for _, candidate := range finder.AllSources {
			if source == candidate {
				valid = true
				break
			}
		}
		if !valid {
			return nil, fmt.Errorf(
				"unknown source %q; use met, artic, cleveland, commons, openverse, or all",
				source,
			)
		}
		if !seen[source] {
			seen[source] = true
			sources = append(sources, source)
		}
	}
	if len(sources) == 0 {
		return nil, errors.New("no sources selected")
	}
	return sources, nil
}

func resolveOutDir(requested string) (string, error) {
	if strings.TrimSpace(requested) == "" {
		outDir, err := os.MkdirTemp("", "find-images-*")
		if err != nil {
			return "", fmt.Errorf("create temp directory: %w", err)
		}
		return outDir, nil
	}

	outDir, err := filepath.Abs(requested)
	if err != nil {
		return "", fmt.Errorf("resolve output directory: %w", err)
	}
	if err := os.MkdirAll(outDir, 0o755); err != nil {
		return "", fmt.Errorf("create output directory: %w", err)
	}
	return outDir, nil
}

func sourceLabels(sources []finder.Source) string {
	labels := make([]string, 0, len(sources))
	for _, source := range sources {
		labels = append(labels, source.Label())
	}
	return strings.Join(labels, ", ")
}
