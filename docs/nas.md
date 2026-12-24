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

Open [the DNS page of Tailscale](https://login.tailscale.com/admin/dns). Write down the **tailnet name**, and turn on **HTTPS Certificates** if it
is not on yet. MagicDNS, on the same page, has to be on too. With HTTPS, the names of your two devices stand in a public list of certificates.
The names alone let nobody in.

## 2. A key for the two devices

![On the Keys page: Generate auth key, with Reusable on](nas/3-key.svg)

Open [the Keys page](https://login.tailscale.com/admin/settings/keys) and press **Generate auth key**. Turn on **Reusable**, because two devices use it.
Copy the key: it is shown only once.

## 3. Fill in two lines

![The two lines near the top of docker-compose.yaml](nas/4-two-lines.svg)

Take `docker-compose.yaml` from the zip whose name ends in `nas`, on [the page of the newest version](https://github.com/oguessyky/housetune-public/releases/latest),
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

Then open [the Machines page of Tailscale](https://login.tailscale.com/admin/machines), find **housetune** and **housetune-admin**, and choose
**Disable key expiry** in the menu of each. Otherwise they have to sign in again after some months. You can delete the key from step 2 there too: both devices are in.

## 6. Let invited people in from anywhere

![Tailscale: Add Funnel to policy. NAS: home.json becomes internet.json](nas/7-internet.svg)

Do this only if people outside your tailnet should listen.

1. Open [Access controls](https://login.tailscale.com/admin/acls), the part **Funnel**, and press **Add Funnel to policy**.
2. On the NAS, edit the project. In the line `listeners:` change `home.json` to `internet.json`.
3. Press **Deploy** again. After a few minutes `https://housetune.` followed by the name of your tailnet opens everywhere.

Everybody can now see the page to sign in, and only those you invited get further. Invite them on the **People** page. To close it again, change the
line back to `home.json`.

## A computer that helps

The NAS prepares each song for lyrics and karaoke by itself, slowly. Any Windows PC or Mac can do it faster: with Docker Desktop, Tailscale, and
the zip whose name ends in `helper`, which downloads about 800 MB once. How to start it is written in it. Then type its address in **Settings**, under **A computer that helps**.
When that computer is off, the NAS does the work.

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
| The address does not open | Is the device you are on connected to Tailscale? Are both devices on [the Machines page](https://login.tailscale.com/admin/machines)? If not, the key was wrong or used up: make a new one and deploy again |
| "This address is not the app's own" | The name of the tailnet in the file is not yours. Correct it and deploy again |
| The devices are called `housetune-1` or `housetune-admin-1` | Older ones with the same name are still there. Delete all of them on the Machines page and the two folders `tailscale-admin` and `tailscale-listen`, then deploy again with a new key |
| It worked and stopped after some months | Key expiry is still on: see step 5 |
| Friends cannot open their side | Do step 6 again, and wait ten minutes |
| You forgot your password | Delete the file `data/admin-password.json` and open your side again |
