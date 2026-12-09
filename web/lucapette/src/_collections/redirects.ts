import { CollectionItem } from "./index";
import { slug } from "../_filters/slug";
import { tagList } from "./tags";

export interface Redirect {
  from: string;
  to: string;
  /** `_redirects` rules are whitespace separated, so only plain paths go there. */
  kind: "alias" | "tag";
}

/**
 * Every URL that used to work and should keep working: article aliases from the
 * old site, plus the tag pages whose names are not URL-safe yet.
 */
/**
 * Body of the `_redirects` file understood by Cloudflare Pages. Tag URLs are
 * left out: their old paths contain spaces, which that format cannot express,
 * so they are covered by HTML redirect stubs instead.
 */
export function redirectsFile(items: Redirect[]): string {
  return (
    items
      .filter((redirect) => redirect.kind === "alias")
      .map((redirect) => `${redirect.from} ${redirect.to} 301`)
      .join("\n") + "\n"
  );
}

export function redirects(collectionApi: {
  getFilteredByGlob: (path: string) => CollectionItem[];
}): Redirect[] {
  const result: Redirect[] = [];

  for (const item of collectionApi.getFilteredByGlob("./src/writing/**/*.md")) {
    const aliases = item.data.aliases;
    if (!aliases) continue;

    const list = Array.isArray(aliases) ? aliases : [aliases];
    for (const alias of list) {
      if (typeof alias !== "string") continue;
      result.push({
        from: alias.endsWith("/") ? alias.slice(0, -1) : alias,
        to: item.url,
        kind: "alias",
      });
    }
  }

  for (const tag of tagList(collectionApi)) {
    if (slug(tag) === tag) continue;
    result.push({
      from: `/tags/${tag}`,
      to: `/tags/${slug(tag)}/`,
      kind: "tag",
    });
  }

  return result;
}
