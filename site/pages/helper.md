title: A computer that helps
about: Your PC or Mac prepares the songs faster than the NAS
description: How to let a Windows PC or a Mac prepare songs for lyrics and karaoke, so that the NAS does not have to.

Each song is prepared once: an AI hears when every word is sung, and takes the singer out for karaoke. The NAS does this by itself, slowly. A Windows PC or a Mac does it faster. When that computer is off, the NAS goes on by itself.

{{download helper}}

## 1. Have two programs ready

Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and [Tailscale](https://tailscale.com/download) on the computer, and start both. Sign in to Tailscale with the same account as for your NAS. About 4 GB of memory should be free.

## 2. Open the helper

Unpack the zip where it can stay, such as your Documents. Open **Start on Windows** or **Start on a Mac** in it with a double click. Windows or the Mac may ask whether you trust it, because it came from the internet.

## 3. Give it the key

It asks for a key. In Housetune, open **Settings**, go to **A computer that helps**, and press **Copy** beside the key. Paste it into the window and press Enter. The first time, it downloads about 800 MB.

## 4. Tell Housetune where it is

The window shows an address, such as `100.64.0.7`. Type it into **A computer that helps** in Settings and press **Use it**.

![Settings, A computer that helps: the address of the computer, the key, and the button Copy](../assets/pictures/helper.webp)

From then on it starts together with Docker Desktop. Only your own Tailscale devices can reach it, and only with that key.

## To stop it for good

Press **Remove** in Settings. Then delete `housetune-helper` in Docker Desktop, and the folder.
