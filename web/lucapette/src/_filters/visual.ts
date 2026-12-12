interface VisualTheme {
  name: string;
  icon: string;
  label: string;
  matches: string[];
}

const THEMES: VisualTheme[] = [
  {
    name: "ai",
    icon: "sparkles",
    label: "AI",
    matches: ["ai", "artificial intelligence", "machine learning"],
  },
  {
    name: "food",
    icon: "soup",
    label: "Recipes",
    matches: ["recipe", "recipes", "food", "cooking", "soup", "kitchen"],
  },
  {
    name: "books",
    icon: "book-open",
    label: "Books",
    matches: ["books", "book", "reading"],
  },
  {
    name: "music",
    icon: "eighth-notes",
    label: "Music",
    matches: ["music", "baroque", "classical"],
  },
  {
    name: "travel",
    icon: "map-pin",
    label: "Travel",
    matches: ["travel", "napoli", "italy"],
  },
  {
    name: "writing",
    icon: "pen-tool",
    label: "Writing",
    matches: ["writing", "blog", "self-publishing"],
  },
  {
    name: "management",
    icon: "users",
    label: "Management",
    matches: [
      "engineering management",
      "management",
      "hiring",
      "kanban",
      "standups",
      "one-on-ones",
      "values",
    ],
  },
  {
    name: "code",
    icon: "code-xml",
    label: "Programming",
    matches: [
      "programming",
      "software",
      "golang",
      "go",
      "rails",
      "ruby",
      "react",
      "kafka",
      "typestream",
      "vim",
      "testing",
      "terraform",
      "monorepo",
      "cli",
      "tmux",
      "kotlin",
      "typescript",
      "javascript",
      "pry",
      "rspec",
      "fakedata",
      "static typing",
    ],
  },
];

const FALLBACKS = ["code", "writing", "books", "management", "travel", "music"];

function normalizeTags(tags: unknown): string[] {
  if (!tags) return [];
  const values = Array.isArray(tags) ? tags : [tags];
  return values
    .filter(
      (tag): tag is string | number =>
        typeof tag === "string" || typeof tag === "number",
    )
    .map((tag) => String(tag).toLocaleLowerCase());
}

function matchingTheme(tags: unknown): VisualTheme | undefined {
  const normalized = normalizeTags(tags);

  for (const tag of normalized) {
    const exact = THEMES.find((theme) => theme.matches.includes(tag));
    if (exact) return exact;
  }

  for (const tag of normalized) {
    const partial = THEMES.find((theme) =>
      theme.matches.some((match) => tag.includes(match)),
    );
    if (partial) return partial;
  }

  return undefined;
}

function fallbackTheme(title = ""): VisualTheme {
  const hash = [...title].reduce(
    (total, character) => total + character.charCodeAt(0),
    0,
  );
  const name = FALLBACKS[hash % FALLBACKS.length];
  return THEMES.find((theme) => theme.name === name) ?? THEMES[0];
}

export function visualTheme(tags: unknown, title = ""): string {
  const theme = matchingTheme(tags) ?? fallbackTheme(title);
  return `theme-${theme.name}`;
}

export function visualIcon(tags: unknown, title = ""): string {
  const theme = matchingTheme(tags) ?? fallbackTheme(title);
  return theme.icon;
}

export function visualLabel(tags: unknown, title = ""): string {
  const theme = matchingTheme(tags);
  if (theme) return theme.label;

  const [firstTag] = normalizeTags(tags);
  if (firstTag) {
    return firstTag.charAt(0).toLocaleUpperCase() + firstTag.slice(1);
  }

  return "Notes";
}
