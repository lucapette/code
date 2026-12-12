import { CollectionItem } from "./index";

// Notes are atemporal: they are not dated, so there is nothing to sort them by
// other than their title. Keep this the single source of ordering; the note
// pages and the feeds must not invent a date for them either.
export function notes(collectionApi: {
  getFilteredByGlob: (path: string) => CollectionItem[];
}) {
  return collectionApi.getFilteredByGlob("./src/notes/**/*.md").sort((a, b) => {
    const left = String(a.data.title ?? "").toLocaleLowerCase();
    const right = String(b.data.title ?? "").toLocaleLowerCase();
    return left.localeCompare(right);
  });
}

function buildNotesByCategory(collectionApi: {
  getFilteredByGlob: (path: string) => CollectionItem[];
}) {
  const items = notes(collectionApi);

  const grouped: Record<
    string,
    {
      postUrl: string;
      title: string;
      description: string;
      fileSlug: string;
      tags: string[];
      author: string;
    }[]
  > = {};

  items.forEach((note) => {
    const parts = note.url.split("/").filter(Boolean);
    const category = parts.length >= 2 ? parts[1] : "uncategorized";

    if (!grouped[category]) {
      grouped[category] = [];
    }

    const tags = Array.isArray(note.data.tags)
      ? note.data.tags
      : note.data.tags
        ? [note.data.tags]
        : [];

    grouped[category].push({
      postUrl: note.url,
      title: note.data.title as string,
      description: (note.data.description as string) || "",
      fileSlug: note.fileSlug,
      tags: tags as string[],
      author: (note.data.author as string) || "",
    });
  });

  return Object.keys(grouped)
    .sort()
    .map((category) => ({
      category: category,
      notes: grouped[category],
    }));
}

type CollectionApi = {
  getFilteredByGlob: (path: string) => CollectionItem[];
};

type CategoryNotes = {
  category: string;
  notes: {
    postUrl: string;
    title: string;
    description: string;
    fileSlug: string;
    tags: string[];
    author: string;
  }[];
};

class NotesByCategory extends Array<CategoryNotes> {
  constructor(items: CategoryNotes[]) {
    super(...items);
    items.forEach((item) => {
      (this as any)[item.category] = item;
    });
  }
}

export function notesByCategory(collectionApi: CollectionApi): NotesByCategory {
  const all = buildNotesByCategory(collectionApi);
  return new NotesByCategory(all);
}
