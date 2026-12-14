.PHONY: build test lint fmt

build:
	go build -o bin/find-images ./cmd/find-images

test:
	go test -race ./...

lint:
	go vet ./...
	golangci-lint run ./...

fmt:
	gofmt -w .
