package finder

import (
	"context"
	"errors"
	"fmt"
	"os/exec"
	"regexp"
	"strconv"
	"strings"
)

var (
	pixelWidthPattern  = regexp.MustCompile(`pixelWidth:\s*(\d+)`)
	pixelHeightPattern = regexp.MustCompile(`pixelHeight:\s*(\d+)`)
)

// CheckSips enforces the platform dependency before any work starts. sips is
// part of macOS, and every downloaded candidate is measured with it.
func CheckSips() (string, error) {
	path, err := exec.LookPath("sips")
	if err != nil {
		return "", errors.New("sips is required but was not found in PATH (macOS only)")
	}
	return path, nil
}

func sipsSize(ctx context.Context, sipsPath, imagePath string) (int, int, error) {
	cmd := exec.CommandContext(
		ctx,
		sipsPath,
		"-1",
		"-g",
		"pixelWidth",
		"-g",
		"pixelHeight",
		imagePath,
	)
	output, err := cmd.CombinedOutput()
	if err != nil {
		return 0, 0, fmt.Errorf(
			"sips %s: %w: %s",
			imagePath,
			err,
			strings.TrimSpace(string(output)),
		)
	}

	width, height, err := parseSipsOutput(string(output))
	if err != nil {
		return 0, 0, fmt.Errorf("sips %s: %w", imagePath, err)
	}
	return width, height, nil
}

func parseSipsOutput(output string) (int, int, error) {
	widthMatch := pixelWidthPattern.FindStringSubmatch(output)
	heightMatch := pixelHeightPattern.FindStringSubmatch(output)
	if len(widthMatch) < 2 || len(heightMatch) < 2 {
		return 0, 0, fmt.Errorf("could not read pixel dimensions from %q", output)
	}

	width, err := strconv.Atoi(widthMatch[1])
	if err != nil {
		return 0, 0, fmt.Errorf("parse width: %w", err)
	}
	height, err := strconv.Atoi(heightMatch[1])
	if err != nil {
		return 0, 0, fmt.Errorf("parse height: %w", err)
	}
	if width <= 0 || height <= 0 {
		return 0, 0, fmt.Errorf("invalid dimensions %dx%d", width, height)
	}
	return width, height, nil
}
