// server/src/adapters/text/slugify.ts  (proposed new file, no I/O at all)
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
