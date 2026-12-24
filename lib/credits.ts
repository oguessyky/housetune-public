/** The names in a song's artist, told apart as lib/db.ts does it for the artist pages. */
export const creditsOf = (artist: string) => artist.trim().split(/\s*,\s+(?!the\b|jr\b|inc\b)|\s+(?:feat|ft)\.?\s+/i).filter(Boolean);
