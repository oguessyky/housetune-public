# Housetune on a NAS

About 20 minutes, once. You need a NAS with a Docker app and about 4 GB of memory free, and [Tailscale](https://tailscale.com), which is
free for personal use, on the devices you want to open Housetune with. The pictures are drawings: the real pages look a little different.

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

Take `docker-compose.yaml` from the zip that the button **Download the file for the NAS** on [the help page](https://oguessyky.github.io/housetune-public/nas/#file) gives you,
and open it with any text editor. Put in your key and the name of your tailnet.

Your own music goes into the folder `music`, which appears in the storage path in the next step. If it is already somewhere on the NAS, write that
folder in the line `music:` instead, such as `/volume1/Music`. Housetune only reads it.

## 4. Make the project

![In the Docker app: name, storage path, the file, Deploy](nas/5-project.svg)

In the Docker app of your NAS, open **Project** and create one. Name it `housetune`, choose an **empty folder** as the storage path, paste the whole
file, and press **Deploy**. That folder must not be one that is synced with a PC or a cloud.

**Moving from a PC?** Copy the folders `data` and `move-in` into the storage path before you press Deploy. See [Moving from a PC](#moving-from-a-pc).

## 5. Open your side

![In the browser: the address of your side, and the page to choose a password](nas/6-open.svg)

On a device with Tailscale, open `https://housetune-admin.` followed by the name of your tailnet. Choose your password right away. The very first time
the page can take a minute, while its certificate is made.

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

1. Edit the project. In the line `listeners:` near the top, change `home.json` to `internet.json`.
2. Press **Deploy** again, and wait about ten minutes.
3. Try it on your phone with **Tailscale off**. `https://housetune.` followed by the name of your tailnet must show the page to sign in.
   `https://housetune-admin.` followed by the same name must **not** open.

Everybody can now see that page to sign in, and only those you invited get further. Invite them on the **People** page.

**To close it again**, change the word back to `home.json` and press **Deploy**.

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

Press **Update** in the Docker app. What you have stays. To stay at one version, change `latest` in the file to its number.

## A copy for safety

Stop the project, then copy its whole storage path. `data`, `database` and `keys` belong together.

## If something is wrong

| What you see | What to do |
|---|---|
| The address does not open | Is the device you are on connected to Tailscale? Are both devices on [the Machines page](https://console.tailscale.com/admin/machines)? If not, the key was wrong or used up: make a new one and deploy again |
| "This address is not the app's own" | The name of the tailnet in the file is not yours. Correct it and deploy again |
| The devices are called `housetune-1` or `housetune-admin-1` | Older ones with the same name are still there. Delete all of them on the Machines page and the two folders `tailscale-admin` and `tailscale-listen`, then deploy again with a new key |
| It worked and stopped after some months | Key expiry is still on: see step 5 |
| Friends cannot open their side | Look at both halves of step 6: does **housetune** have the tag on the Machines page, is there a row with `tag:housetune` and `funnel`, and does the line `listeners:` say `internet.json`? Then wait ten minutes |
| You forgot your password | Delete the file `data/admin-password.json` and open your side again |
