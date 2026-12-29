// Organization URL slugs: lowercase letters and digits, separated by single
// hyphens.
export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const maxSlugLength = 48;

// Unicode combining accents, U+0300 to U+036F.
const combiningMarks = new RegExp(
  `[${String.fromCharCode(0x300)}-${String.fromCharCode(0x36f)}]`,
  "g",
);

export function slugify(name: string): string {
  return (
    name
      // Split accented letters into letter + accent, then drop the accents.
      .normalize("NFKD")
      .replace(combiningMarks, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, maxSlugLength)
      .replace(/-+$/, "")
  );
}
