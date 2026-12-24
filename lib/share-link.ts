/** Where the invited people listen, and whether they hear a song. Only the admin's side knows it, and needs it. */
export type Theirs = { shared: boolean; address: string; online: boolean };

/** The link to send, and for whom it opens. The admin's own address is private, so from there it is the one of the invited people. */
export function heardBy(own: string, code: string, theirs: Theirs | null): { link: string; says: string } {
  const link = `${(theirs?.address ?? own).replace(/\/+$/, "")}/s/${code}`;
  return { link, says: !theirs ? "It opens for everyone who was invited." : !theirs.shared ? "Invited people do not hear this song yet. Turn it on below."
    : theirs.online ? "It opens for the people you invited." : "It opens on this computer only, for now." };
}
