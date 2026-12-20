/** "Luka Dončić" -> "luka doncic", so search works without accents or punctuation. */
export function searchKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[.'’]/g, "")
    .replace(/-/g, " ")
    .trim();
}
