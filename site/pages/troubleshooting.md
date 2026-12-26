title: When something is wrong
nav: Troubleshooting
about: What you see, and what to do about it
description: Answers for when Housetune does not open, a song has no words, an import fails, or the helper is not found.

## Opening it

**The address does not open.** Is the device you are on connected to Tailscale? Are `housetune` and `housetune-admin` both on [the Machines page of Tailscale](https://console.tailscale.com/admin/machines)? If not, the key was wrong or used up: make a new one and deploy again. The very first time, the page can take a minute.

**"This address is not the app's own".** The name of the tailnet in the file is not yours. Correct it and deploy again.

**It worked, and stopped after some months.** Key expiry is still on. Turn it off for both devices, as in [step 5 of the guide](../../docs/nas.md#5-open-your-side).

**Friends cannot open their side.** Look at both halves of [step 6 of the guide](../../docs/nas.md#6-let-invited-people-in-from-anywhere): does **housetune** have its tag at Tailscale, is there a row with `tag:housetune` and `funnel`, and does the line `listeners:` in the file say `internet.json`? Then wait ten minutes.

**An invite does not work, and says that Housetune does not answer.** After an update both sides have to be new. In the Docker app of your NAS look at the images: `housetune` and `housetune-listen` both need the latest one. Pull the one that is older, then deploy the project again. The invite still works.

**I forgot my password.** Delete the file `admin-password.json` in the folder `data` on your NAS, and open your side again. It asks for a new one, and your music stays.

## Songs and words

**My own music is not there.** Look at the line `music:` in the file: it has to name the folder your music is in. Then press **Check the music folder** on the **Import** page.

**A song has no words.** Nobody may have published them. Once the song has been prepared, the words that were surely heard are shown, with a gap where it is not sure.

**A video I added does not show yet.** A large one gets a smaller copy first, which can take longer than the video itself. The **Import** page says how far it is, and the song plays meanwhile.

**Some words are wrong, or a line is missing.** Press the three dots of the song, then **Edit lyrics**. If the song has a video with its lyrics, or a shorter version that has them, import that too: Housetune takes the right words from there. After an update of Housetune your songs are looked at again by themselves, which can take some hours.

**The words come early or late.** Move them with the clock on **Now playing**. Housetune learns from it.

**The words are not of this song.** Open the menu of the song, press **Edit details**, and correct its title and artist. It then looks for them again.

**An import from YouTube fails.** YouTube changes often. Press **Update** in the Docker app of your NAS, then try again. Some videos are only for people who are signed in, and those do not work.

## The computer that helps

**"It is off, or not reachable".** Is that computer on, with Docker Desktop and Tailscale started? Its address may have changed: open the start file again, and it shows the new one.

**"It is there, but has another key".** Delete the file `key.txt` in the folder of the helper, open the start file again, and paste the key from Settings.

**The NAS is warm or slow while that computer helps.** The NAS prepares songs along with it. Turn off **This server prepares songs too** in **Settings**, under **A computer that helps**.

## Still stuck?

[Ask on GitHub](https://github.com/oguessyky/housetune-public/issues). Say what you did and what you saw. Leave out keys, passwords and the name of your tailnet.
