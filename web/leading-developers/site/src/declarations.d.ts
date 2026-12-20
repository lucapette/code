declare module "@11ty/eleventy" {
  export interface EleventyConfig {
    addPassthroughCopy(path: string): void;
    addGlobalData(name: string, fn: () => unknown): void;
    addFilter(name: string, fn: (value: string) => string): void;
  }
}
