# Housetune

A music player you host yourself: your own music, lyrics that follow the song word by word, karaoke
with the singer turned down, playlists, and a fluid effect that moves with the beat. It learns what
you like to hear, and when each line is sung, and all of that stays on your own computer.

It runs on a PC, for that PC alone, or on a NAS, where you reach it from all your devices and can invite people.

**[The help pages](https://oguessyky.github.io/housetune-public/)** show how to set it up and use it, with pictures.

## On a NAS

[The guide with pictures](https://oguessyky.github.io/housetune-public/nas/) says how, step by step. Nothing has to be typed on the NAS, and your own side is never on the internet.

## On a PC

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/).

1. Copy `.env.example` to a new file named `.env`. In it, put a long password and, if you have one,
   the folder your music is in.
2. In this folder, run:

   ```bash
   docker compose up -d --build
   ```

3. Open http://localhost:3000.

Your music folder is only read, never changed. Songs you add or import are kept in `data`. On a NAS with hard disks, put
`DATA_FOLDER` on an SSD if it has one. Songs played lately are kept in memory either way, so the disks can rest.

### Moving to a NAS

With [Node.js](https://nodejs.org) on the PC and Housetune running, run this in its folder:

```bash
node tools/move-to-nas.mjs
```

It puts the two folders `data` and `move-in` into `dist/move-to-nas`, and changes nothing else. Then go on with
[the guide for the NAS](https://oguessyky.github.io/housetune-public/nas/#moving-from-a-pc).

## Importing

The Import page has everything that came in, each with where it is from (a file, YouTube or YouTube Music) and what type of file it is.

Paste links there and Housetune remembers each one with its title and author. Nothing
is downloaded until you press Import. Choose **Sound and video** or **Only the sound**; from YouTube Music there is only the sound. **Downloads are for personal use only, never commercial**, and
YouTube's terms may still ask for permission.

A copy of your links is kept in `data/links.json`, apart from the database. If the database is ever
lost, the links and the imported songs come back by themselves at the next start. Playlists are kept the same way,
in `data/playlists.json`. "Export links" gives
you a copy to keep somewhere else.

When a song seems to be here twice, the page says so and shows both: remove one, or keep both. What you remove from your
music waits under **Removed songs** and can be put back, until you delete its file for good there. Files in your own music
folder are never deleted.

## Video behind the lyrics

A video from YouTube is downloaded once, and its song is made from it here. A song with a video has a **Video** button
on Now playing; press it and the video plays in place of the sound, behind the lyrics. If only the sound came, press
"Get video" on the Import page. Karaoke always plays the video, so there is no button for it there. Songs that have a video are marked **Video** in the lists.

## Karaoke

Press **Karaoke** on Now playing and move **Singer** to turn the voice down. Press **Karaoke** again to leave it. With the listening AI (see Lyrics) each song is
parted from its singer beforehand, so it starts at once and drums and bass stay whole. Three dots count into each line
after a break.

## A party

Put Housetune on a big screen. On Now playing press **Karaoke**, then **Party**, then **Start**. The screen shows a code. Guests open the address
beside it on their phones, or point the camera at the square, type the code and a name, and pick songs. They need no account.
Everybody gets a turn, and the sound comes from the big screen only.

In **Up next** on the screen you can move a song, take one out or play it at once. **Party**, **End the party** ends it, and
the names are forgotten. Phones can join once the side for guests is on the internet; until then, only other windows on this
computer can.

## Settings

- **Lyrics:** Glow, Flow, Scene or Subtitle. Only Subtitle can show a translation, in the language you pick there, when the
  lyrics or the video bring one along.
- **Background:** the cover, the fluid or a plain colour.
- **Theme:** Classic, in a cold, violet or warm tint and in light or dark; Ocean, with a beach by day or by night; Starlight,
  Galaxy or Neon, always dark; or Pastel, always light.
- **What plays next**, what the AI has learned, and a key for other programs.

The preview shows each choice before you go back to the song.

## A song's menu

Press the three dots of a song, or right-click it: play it next, add it to up next or a playlist,
share it, see more by its artist, put its name right, or remove it from your music. A share link does not say which song it
is, and opens for the people you invited who can hear that song.

**Edit lyrics** opens a page of its own for the words of a song. Press a line's time to hear it, type to put it right, and move
it earlier or later. Lines that do not sound like what is written are marked **Check**, so you find them also in a language you
do not read; Japanese and Chinese lines are written in Latin letters too. **Tap along** gives lines their times while the song
plays, and **As one text** is where you paste words. Lines you leave alone keep their time. After you save,
the listening AI listens to the lines you changed, so their words follow the singing again; that takes a minute or two. Words
without times are put in time by it as well; without it they can only be read. A song with a video shows it beside its lines.

People you invited can help: in a song's menu they press **Suggest better lyrics**, or **Something is wrong with the lyrics** to
say what and at which part. You find both on **Reports**, with the lyrics as they are and as they would be beside each other, and nothing changes before you say yes.

To fill a playlist, open it and press **Add songs**. Or press **Select** on the Music page, or on a phone hold a song with your finger, tick songs, and put them all into a
playlist, new or old, or into up next, or remove them. With Shift, a press ticks all songs up to the last one.

On a phone, swipe the player to change the song. With a mouse, scroll over the volume to change it.

## Up next

The button beside the volume shows what comes, to move, take out or save as a playlist. When a list is over, songs you
may like follow. Housetune learns them from what you hear to the end and what you skip; Settings can forget it all.

## Finding a song

Search on the Music page by title, artist or album, as it is written or as it is said: 群青 is found by
`gunjo` and by `qunqing`.

## Inviting people

Housetune has two sides. This one, http://localhost:3000, is yours alone, and opens with a password you choose on the first visit.
Change it in Settings. If you forget it, delete the file `admin-password.json` in the `data` folder and open the page again to
choose a new one; your music stays. The other, http://localhost:3001, is for the people
you invite: they play your music, sing along, and ask for songs, and cannot change anything.

On the **People** page:

- **Make a link** and send it to someone. It works once, for 7 days, and they choose a username and a password with it.
  Write who it is for: you see them by that name, and they never do. What they are called on their own side is theirs to change.
- **Songs they ask for** wait there for you. Nothing is fetched until you press Get it.
- **Remove** someone, and they are out within seconds. **New password** makes a link for someone who forgot theirs.
- **Songs from YouTube too** decides whether they hear what you imported. It is off, because downloads are for personal use
  only. For one song by itself, open its menu.

On a PC both sides open on that computer only. On a NAS their side can be put on the internet: see [the guide](docs/nas.md).

## Lyrics

When a song has no lyrics of its own, its title, artist, album and length are sent to
[LRCLIB](https://lrclib.net) to look for some, or the names in its title when it is not known by that. For a song
imported from YouTube, its video's captions and subtitles are read too, for when each word is sung and for a translation,
what stands below it, where the singer may have written the lyrics, and its name in its own language. `LYRICS_ONLINE=off` in `.env` stops all of these.

**The listening AI** is a second part that hears each song once, finds when each word is sung, and parts the singer from the
music. "Prepare all of them now" in Settings does it for every song. It runs on your own computer and sends nothing
anywhere. Words that nobody has published are shown only when it heard the same twice, or nearly so; where it is not sure, there is a gap. When nobody has published the words of a song, it reads them in its video, where they are drawn into the picture, or takes them from another version of the song that you have.
Where there is something to know about the lyrics, a small **!** stands in the corner: move the mouse over it, or tap it on a phone, to read it and to put the words right.
It also teaches itself: from songs with well-timed lyrics, and from every time you move a song's lyrics. To have it, set `EARS_KEY` and `COMPOSE_PROFILES=ears` in
`.env`, as written there, and start Housetune again. It needs up to 1.5 GB of memory while it works. Five minutes after the
last song it gives that back, and takes about 20 MB until something new comes in.

**On another computer.** A PC or Mac that is faster than your server can do this work. It needs Docker Desktop, Tailscale, and the Housetune
helper from [its help page](https://oguessyky.github.io/housetune-public/helper/), which downloads about 800 MB once and is started with a double click.
Then type its address in **Settings**, under **A computer that helps**. It is asked first; when it is off, the server does the work itself. Up to three can share the songs.
The server prepares songs too while they work, slower and from the end of the queue. A switch at the same place turns that off.
What is sent between the two is encrypted by Tailscale.

Lyrics that still come early or late are moved with the clock on Now playing.

## A key for other programs

Other programs on this PC can call Housetune with a key, sent as `X-API-Key`. Make yours in Settings. It changes every 30
days; the old one works for a week more.

## Licence and privacy

Copyright 2026 oguessyky. **For personal, non-commercial use only.**

| You may, free of charge | You may not |
|---|---|
| Run it at home for yourself, your family and your friends | Sell or rent it, or earn money with it in any way |
| Make the copies you need for that, such as a backup | Use it in or for a business |
| Read how it is made, and change it for yourself | Give copies of it, or of a changed version, to others |

The [LICENSE](LICENSE) says it in full. That the code can be read here does not make it open source. One file is an exception: `ears/ears.py`, which runs the
listening AI, is under the [GPL, version 3 or later](ears/COPYING).

What you download with Housetune belongs to the people who made it, and is for personal use only as well.

- What it is made with, and under which licences: [THIRD-PARTY.md](THIRD-PARTY.md)
- What is stored, and what leaves your computer: [PRIVACY.md](PRIVACY.md)
