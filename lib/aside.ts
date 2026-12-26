/** How long, in milliseconds, what is said of a song's lyrics stays: null for as long as it is so, 0 for only the button that brings it back (D148). `over`: it lies on something to read. `known`: it was said before in this visit. */
export const staysFor = ({ over, known }: { over: boolean; known: boolean }): number | null => (!over ? null : known ? 0 : 5000);
