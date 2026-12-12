export interface CollectionItem {
  fileSlug: string;
  date: Date;
  url: string;
  data: {
    [key: string]: unknown;
    title?: string;
    description?: string;
    tags?: string | string[];
    favourite?: boolean;
    keywords?: string;
    page?: {
      url: string;
      rawInput?: string;
      fileSlug?: string;
      inputPath?: string;
    };
  };
}
