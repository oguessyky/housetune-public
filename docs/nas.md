# Housetune on a NAS

About 20 minutes, once, and nothing has to be typed in a command line. The pictures are drawings: the real pages look a little different.

## Before you begin

![Tailscale on your computer and on your phone, with the same account. On the NAS only Docker](nas/0-before.svg)

**Is your NAS able to?** It needs a Docker app that can make a **Project** from a file, and about 4 GB of memory free. The first start downloads about 1.2 GB.
On a UGREEN NAS, open **App Center**, find **Docker** and press **Install**. The DXP models and the DH4300 Plus have it, the DH2300 does not.

**Tailscale** is a private network between your own devices, free for personal use. Housetune is opened through it.

1. On your computer, open [the download page of Tailscale](https://tailscale.com/download), install it and sign in. The first time, that makes your account.
2. On your phone, install Tailscale from its app store. Sign in with the **same account**, and switch it on.

For Tailscale there is nothing on the NAS to install: Housetune brings its own.

## How it will be

![The NAS has two doors: your devices reach your side, and the people you invite reach theirs](nas/1-two-doors.svg)

Housetune opens nothing on the NAS itself. It adds two devices to your own Tailscale network, which is called your tailnet:

- **housetune-admin** is your side. Only devices in your tailnet can open it, and then it asks for your password. It is never on the internet.
- **housetune** is the side for the people you invite. At first it is in your tailnet only as well. You decide in step 6 whether it goes on the internet.

## 1. The name of your tailnet

![On the DNS page: the tailnet name, and the button Enable HTTPS](nas/2-tailnet.svg)

Open [the DNS page of Tailscale](https://console.tailscale.com/admin/dns). Write down the **Tailnet DNS name**, and turn on **HTTPS Certificates** if it
is not on yet. MagicDNS, on the same page, has to be on too. With HTTPS, the names of your two devices stand in a public list of certificates.
The names alone let nobody in.

## 2. A key for the two devices

![On the Keys page: Generate auth key, with Reusable on](nas/3-key.svg)

Open [the Keys page](https://console.tailscale.com/admin/settings/keys) and press **Generate auth key**. Turn on **Reusable**, because two devices use it,
and press **Generate key**. Copy the key: it is shown only once.

## 3. Fill in two lines

![The two lines near the top of docker-compose.yaml](nas/4-two-lines.svg)

You need one file, `docker-compose.yaml`. On [the help page](https://oguessyky.github.io/housetune-public/nas/#file) it stands right below these words. Press **Copy** and paste
it into any text editor, or press **Download** for a small zip that holds it. Put your key and the name of your tailnet over the two marked places, and change nothing else.

<!-- the file to paste -->

Your own music goes into the folder `music`, which appears in the storage path in the next step. If it is already somewhere on the NAS, write that
folder in the line `music:` instead, such as `/volume1/Music`. Housetune only reads it.

## 4. Make the project

![In the Docker app: name, storage path, the file, Deploy](nas/5-project.svg)

In the Docker app of your NAS, open **Project** and create one. Name it `housetune`, choose an **empty folder** as the storage path, paste the whole
file, and press **Deploy**. That folder must not be one that is synced with a PC or a cloud. On a UGREEN NAS it has to be inside the shared folder `docker`.

**Which disk?** Everything you add or import is kept in that folder. If your NAS has a storage space on an SSD with enough room, choose a folder there:
songs then start sooner, and the hard disks can rest. A hard disk works as well. An SSD that is used as a cache needs nothing from you.

The first time takes some minutes. It is ready when all six parts of the project are running.

**Moving from a PC?** Copy the folders `data` and `move-in` into the storage path before you press Deploy. See [Moving from a PC](#moving-from-a-pc).

## 5. Open your side

![In the browser: the address of your side, and the page to choose a password](nas/6-open.svg)

On a device with Tailscale, open `https://housetune-admin.` followed by the name of your tailnet, such as `https://housetune-admin.tail1a2b3.ts.net`.
The very first time the page can take a minute, while its certificate is made.

Choose your password right away: 10 to 64 characters without spaces, with a letter and a number or a sign. A few words with dashes between them are good.
Keep a bookmark of the page.

Then open [the Machines page of Tailscale](https://console.tailscale.com/admin/machines), find **housetune** and **housetune-admin**, and choose
**Disable key expiry** in the menu of each. Otherwise they have to sign in again after some months. The key from step 2 is not needed
any more, because both devices are in: on [the Keys page](https://console.tailscale.com/admin/settings/keys) you can press **Revoke** beside it.

## 6. Let invited people in from anywhere

Skip this step if only your own devices should play music. You can do it any day.

**What is Funnel?** Until now, only devices with your Tailscale can open Housetune. Funnel is Tailscale's name for opening one address to everybody, so
your friends need no Tailscale. It takes two things: a permission at Tailscale, once, and one word on your NAS.

The permission goes to **housetune** alone. Your side and everything else you have on Tailscale stay as they are.

### The permission, at Tailscale

![Make the tag housetune, put it on the device housetune, and give that tag the attribute funnel](nas/7-permission.svg)

A tag is a label for a device. In the menu of Tailscale, the first and the last of these pages are under **Access controls**, **Definitions**.

1. Open [Tags](https://console.tailscale.com/admin/acls/visual/tags) and press **Create tag**. Type `housetune` as the **Tag name**, leave the rest empty, and save.
2. Open [Machines](https://console.tailscale.com/admin/machines) and find **housetune**, not **housetune-admin**. In its **⋯** menu press **Edit ACL tags**, or
   **Convert to tagged machine**, choose `tag:housetune`, and press **Save**. Tailscale says that the device then belongs to the tag and not to you. That is meant.
3. Open [Node attributes](https://console.tailscale.com/admin/acls/visual/node-attributes) and press **Add node attribute**. In **Targets** choose `tag:housetune`,
   in **Attributes** choose `funnel`, leave the rest empty, and press **Save node attribute**.

Only one row should say `funnel`. If another one does, such as `autogroup:member`, it allows all your devices: delete it if you do not need it.

Nothing is open yet. This only allows it.

### The word, on your NAS

![On the NAS, home.json becomes internet.json. Then a phone with Tailscale off opens the friends' side and not yours](nas/8-internet.svg)

1. Edit the file of the project. On a UGREEN NAS that is in the dots of the project, **Settings**, **Compose configuration**. In the line `listeners:` near
   the top, change `home.json` to `internet.json`.
2. Press **Deploy** or **Redeploy**, and wait about ten minutes.
3. Try it on your phone with **Tailscale off**. `https://housetune.` followed by the name of your tailnet must show the page to sign in.
   `https://housetune-admin.` followed by the same name must **not** open.

Everybody can now see that page to sign in, and only those you invited get further. Invite them on the **People** page.

**To close it again**, change the word back to `home.json` and press **Deploy**.

## 7. Hear the first song

1. Put some music into the folder `music`, with the file app of your NAS. It appears by itself. If it does not, press **Check the music folder** on the
   **Import** page. You can also drop files onto the page of Housetune.
2. Play one. The words come once the song has been prepared: in **Settings**, **Preparing songs** says how far that is. The NAS takes some minutes for each song.
3. Open the same address on your phone, with Tailscale on.

That is all. [Your first songs](https://oguessyky.github.io/housetune-public/start/) goes on from here: importing, playlists, lyrics and themes. To invite somebody,
see [Inviting people](https://oguessyky.github.io/housetune-public/invite/).

## A computer that helps

The NAS prepares each song for lyrics and karaoke by itself, slowly. Any Windows PC or Mac can do it faster: with Docker Desktop, Tailscale, and
[the Housetune helper](https://oguessyky.github.io/housetune-public/helper/), which downloads about 800 MB once. That page says how to start it. Then type its address in **Settings**, under **A computer that helps**.
Up to three can help at the same time, each with a song of its own. The NAS prepares songs too while they work, and does it all when they are off.
Is the NAS too warm or slow then? Turn off **This server prepares songs too** at the same place, and it rests while another computer works.

## Moving from a PC

Everything can come along: songs, videos, playlists, lyrics, people and your password.

First make the two folders `data` and `move-in` on the PC: [the README](../README.md#moving-to-a-nas) says how.
Copy the two folders `data` and `move-in` into the storage path **before** the first Deploy, and nothing else of the PC's. Your own music folder is
not among them: copy it to the NAS as well. When all is there, delete `move-in`: it holds your whole database.

## Updating

![Open the project housetune, press Redeploy, choose Pull the latest image, and press Deploy](nas/9-update.svg)

What you have stays. What it is called depends on the Docker app of your NAS:

- **There is a button Update:** press it.
- **On a UGREEN NAS:** open **Docker**, **Project**, and in the dots of `housetune` press **Settings**. Under **Compose configuration** press **Redeploy**, choose
  **Pull the latest image**, and press **Deploy**.

**Did it work?** At the end of **Settings**, **Help and licence** says which version your side is.
[What is new](https://oguessyky.github.io/housetune-public/versions/) says which one is the newest. The side of the people you invited has an image of its own:
`housetune` and `housetune-listen` both have to be new. If only one of them is, invites may not work: pull the other one too, and deploy again.

After an update your songs may be looked at again by themselves, which can take some hours. To stay at one version, change `latest`
to its number in all five places of the file.

## A copy for safety

Stop the project, then copy its whole storage path. `data`, `database` and `keys` belong together.

## If something is wrong

| What you see | What to do |
|---|---|
| Deploy says that something is wrong in the file | Paste the whole file again, and change only the two lines. The spaces at the beginning of a line have to stay |
| A device says **Needs approval** on the Machines page | Your tailnet asks before it lets new devices in. Press **Approve** in the menu of each |
| The address does not open | Is the device you are on connected to Tailscale? Are both devices on [the Machines page](https://console.tailscale.com/admin/machines)? If not, the key was wrong or used up: make a new one and deploy again |
| "This address is not the app's own" | The name of the tailnet in the file is not yours. Correct it and deploy again |
| The devices are called `housetune-1` or `housetune-admin-1` | Older ones with the same name are still there. Delete all of them on the Machines page and the two folders `tailscale-admin` and `tailscale-listen`, then deploy again with a new key |
| It worked and stopped after some months | Key expiry is still on: see step 5 |
| Friends cannot open their side | Look at both halves of step 6: does **housetune** have the tag on the Machines page, is there a row with `tag:housetune` and `funnel`, and does the line `listeners:` say `internet.json`? Then wait ten minutes |
| You forgot your password | Delete the file `data/admin-password.json` and open your side again |
