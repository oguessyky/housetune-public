# Privacy

Written 23 December 2026, and again on 24 December 2026, for Housetune as it is now: on a PC, opened only on that PC, or on a
NAS, opened over Tailscale.

## In short

- Housetune runs on your own computer, and what it keeps stays there.
- It talks to two places on the internet by itself: **YouTube** and **lrclib.net**, a free library of lyrics.
- On a NAS it is reached through **Tailscale**, a service you have an account with.
- Nothing is sent to whoever made Housetune. There are no adverts, and nothing that
  counts or follows you for anyone else. The names and passwords of people you invite stay on your computer too.

## What is kept, and where

### In the `data` folder

This is the folder named `data` beside Housetune, unless you chose another with `DATA_FOLDER`.

| What | Where in the folder |
|---|---|
| Songs you add, and the ones imported from YouTube | `added` |
| Videos that came with imported songs | `videos` |
| Copies made to play well in a browser | `converted` |
| Cover pictures | `covers` |
| Each song without its singer, and the singer alone, for karaoke | `parts` |
| A copy of your saved links, with their names and when you saved them | `links.json` |
| A copy of your playlists | `playlists.json` |
| When a key for your own programs was made, and by which browser (not the key itself) | `keys.json` |
| Your password for the admin side, in a form nobody can read back | `admin-password.json` |
| The key it shows the listening AI, when Housetune made that key itself | `ears` |
| The secret that Housetune signs its passes with. Do not share this file | `secret.key` |

Your own music folder (`MUSIC_FOLDER`) is only read. Housetune cannot change it.

### In the database

The database is kept by Docker, apart from the `data` folder. On a NAS it is the folder `database` beside it, and its password is in `keys`. It holds:

- your list of songs: names, singers, albums, lengths, where each file is, and names you changed;
- lyrics, the words that were heard in a song, and when each is sung;
- the rhythm of each song;
- the song each person played last, the place in it and the songs after it, for their other devices. It is one song, and a newer one takes its place;
- your saved links, your playlists, and the links you made to share a song;
- **what was played**: which song, when, and how many seconds of it were heard. It is kept under the
  random number of the browser it was played in, not under a name. It is there to choose your next
  songs, and is not sent anywhere;
- **the people you invite**: the name they chose, their password in a form nobody can read back, the devices they are signed
  in on with when each was last here, what they played, and the songs they asked for. Whoever runs this Housetune sees
  their names, when they were last here and what they asked for, and not their password or what they played;
- **a party, while it lasts**: the name each guest typed, the songs they picked, and when it was their turn. Everybody at the
  party sees the names. All of it is deleted when the party is ended. One that nobody ended closes by itself after 12 hours, and is deleted when the next one starts.

### In your browser

- **Cookies.** One is named `housetune`. It is a pass with a random number, so that only Housetune's own
  page can ask for your music. It lasts 30 days and holds no name. `housetune-admin` keeps you signed in on the admin side, until 30 days pass without a visit. For someone who was invited it is
  `housetune-in`, which keeps them signed in for 90 days, and for a guest at a party `housetune-party`, for 12 hours.
- **Your choices**, in the browser's own storage: theme, background, lyric style, whether lyrics,
  karaoke and video are on, how loud the singer is, volume, shuffle, repeat and sort order. Also the
  song you were at, and what is up next.
- **Songs, videos and covers you opened** may stay in the browser's cache for some days, so that they
  are not loaded again.

### In Docker's log

When something goes wrong, a line is written to the log that Docker keeps on your computer. It can
hold the name of a file, or the number of a song or a YouTube video.

## What leaves your computer

### To YouTube (youtube.com)

| When | What YouTube is asked for |
|---|---|
| You save a link | The video's name and who it is from |
| You press **Import** or **Get video** | The song, its video and its cover |
| Lyrics are looked for, for a song that came from YouTube | The video's captions, to know when words are sung |
| The same | What stands below the video, and its subtitles in the language that is sung, because its lyrics may be there |
| A song that came from YouTube Music seems to have a translated name | Its name in the song's own language |

Each time, YouTube is told which video it is about. Housetune does not sign in, and does not tell
YouTube when you play a song. Captions are asked for around the time a song is first opened or heard
by the listening AI, and then kept. If you click a saved link, your browser opens YouTube itself, as
with any other link.

### To lrclib.net

When a song has no lyrics of its own, Housetune looks for some there. This is done for songs from
your own files too, when you open one or when the listening AI hears it. It sends:

- the song's title, singer, album and length;
- if that finds nothing that fits, a search with the names in its title and its singer.

For a song from YouTube Music with a translated name, the singer's name is searched for as well, to
find what the song is called in its own language.

It is not told who is listening. Housetune names itself only as "self-hosted-music-player".

### Tailscale, on a NAS only

On a NAS, two parts of Housetune are devices in your Tailscale network. Tailscale knows their names, `housetune` and `housetune-admin`, their
internet address, and which of your devices they talk to. What goes through is encrypted between the devices, and Tailscale cannot read it. If you
put the side for invited people on the internet, visits to it pass through Tailscale's servers, still encrypted until they reach your NAS.
Tailscale's own log is not sent: that is turned off.

So that a browser can open them safely, both get a certificate from Let's Encrypt. Every certificate stands in public lists, so the two names and the
name of your tailnet can be found there. Nothing else can, and a name alone lets nobody in.

### What both can see

Like every website, they see the internet address (IP address) your requests come from. What they do
with it is up to them, and is in their own privacy papers.

### How to turn it off

Put `LYRICS_ONLINE=off` in the file named `.env` and start Housetune again. Then:

- nothing is sent to lrclib.net;
- YouTube is no longer asked for captions, for what stands below a video, nor for names in a song's own language.

YouTube is still asked for the names of links you save and for what you import. If you save no links
and import nothing, it is not asked for anything.

## The listening AI

The listening AI is a part you can choose to have. It hears a song, finds when each word is sung,
and takes the singer out for karaoke.

It runs on your own computer and **has no internet access**: it can reach nothing but Housetune. It
is given the sound of a song, the words of its lyrics to find them in it, and the video of a song
nobody has published the words of, to read them in its picture. It cannot open your music folder or
the database, and it keeps no songs. What it read in a video is kept in your database.

There is one exception, and only if you make it: in Settings, under "A computer that helps", or with `EARS_URL` in `.env`, you can
use a listening AI on another computer. The sound, lyrics and videos of your songs then go to that computer. There it is
not cut off from the internet the way it is on the server, because it has to be reached from outside;
it still sends nothing by itself: a library in it that would report to Microsoft is told not to. Settings takes only an address inside your home or your tailnet, never a public one.

## When Housetune is installed or updated

Building Housetune downloads its parts: from Docker, npm, Alpine Linux and the Python package site,
and the AI models from Hugging Face. These are downloads, and nothing about your music is sent.
Those places see your internet address too.

If you work on Housetune's code and start it with `npm run dev`, Next.js, which it is built with, may
send its makers facts about how it is used, unless you turn that off. In the Housetune that runs in
Docker it is turned off.

## Who can open it

On a PC, only that computer can open Housetune, both your side and the one for the people you invite. On a NAS, the devices in your tailnet
can open both, and your side asks them for your password. If you put the second side on the internet, anyone can open its sign-in page, and only
the people you invited get further. Your own side is never put there: it refuses whatever comes from the internet.

## Seeing and deleting what is kept

- **Your files:** open the `data` folder. A song you delete there is no longer
  shown, but its name, its lyrics and when it was played stay in the database.
- **The database:** remove Housetune in Docker Desktop, and then its volume, whose name ends in `_db`.
  This deletes everything listed under "In the database" for good. Saved links and playlists come
  back from their copies in `data`, unless you delete those too.
- **Someone you invited:** Remove on the People page deletes them, their sign-ins, what they played and what they asked for.
- **Your browser:** clear the data of the site `localhost` in the browser's settings.
