/** A command that lets everything else go first, at the processor and at the disk: whoever listens is not to hear that something is worked on (D162). */
export const calmly = (command: string, args: string[]): [string, string[]] => ["sh", ["-c", 'ionice -c 3 -p $$ 2>/dev/null; exec nice -n 15 "$@"', "calm", command, ...args]];
