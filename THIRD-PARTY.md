# What Housetune is built from

Housetune is made with software, fonts and AI models by other people. This page says what they are,
under which licence each one comes, and where to read more. They stay under their own licences.
Housetune's own [LICENSE](LICENSE), for personal, non-commercial use, covers what was written for Housetune, except `ears/ears.py`, which is
under the GPL, version 3 or later.

**"Not confirmed"** means that nobody has read that licence for this page yet. The link says where
to look. It does not mean that something is wrong.

The first three parts are written by hand. The last one, the npm packages, is written by
`node tools/notices.mjs` from what is installed.

## Programs

| What | Version | What it does here | Licence | How this is known |
|---|---|---|---|---|
| [PostgreSQL](https://www.postgresql.org/about/licence/) | 18 | The database | PostgreSQL License | `copyright` in its image. Housetune does not pass it on: Docker fetches it from its makers |
| [Node.js](https://github.com/nodejs/node/blob/main/LICENSE) | 24 | Runs Housetune | MIT, and the licences of the parts inside it | `/usr/local/LICENSE` in the image |
| [ffmpeg](https://ffmpeg.org/legal.html) | 9.1, from Alpine Linux | Reads and changes sound and video. A program of its own, which Housetune starts | GPL-2.0-or-later AND LGPL-2.1-or-later. With it come x264 and x265, GPL-2.0-or-later | Its package says so. The source: see below |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp/blob/master/LICENSE) | 2026.12.12 | Downloads from YouTube. A program of its own, which Housetune starts | Unlicense | Its package says so. With it come brotli, charset-normalizer, urllib3 (MIT), certifi (MPL-2.0), idna, websockets (BSD-3-Clause), mutagen (GPL-2.0-or-later), pycryptodomex (BSD, public domain), requests (Apache-2.0) and yt-dlp-ejs (Unlicense, MIT, ISC), as their packages say |
| [Tailscale](https://github.com/tailscale/tailscale/blob/main/LICENSE) | 1.102.5 | On a NAS, the way in to Housetune | BSD-3-Clause. Copyright (c) 2020 Tailscale Inc & contributors | Its licence file, a copy of which is in `deploy/server/door` and in the image |
| [Python](https://docs.python.org/3/license.html) | 3.13 in the listening AI; the one Alpine Linux has, for yt-dlp | Runs yt-dlp and the listening AI | Python Software Foundation License Version 2 | The licence file of Python 3.14 |
| [Alpine Linux](https://alpinelinux.org) | The one `node:24-alpine` has | The small system the app runs on | Many packages, each with its own licence, such as MIT, BSD and GPL | `apk list -I` in the image names each one |

## The listening AI

| What | Version | What it does here | Licence | How this is known |
|---|---|---|---|---|
| [faster-whisper](https://github.com/SYSTRAN/faster-whisper/blob/master/LICENSE) | 1.2.1 | Hears the words in a song | MIT | Its package says so |
| [CTranslate2](https://github.com/OpenNMT/CTranslate2/blob/master/LICENSE) | 4.9.4 | Runs the Whisper model | MIT | Its package says so |
| [ONNX Runtime](https://onnxruntime.ai) | 1.32.0 | Runs the Demucs and PP-OCRv5 models | MIT | Its package says so |
| [numpy](https://numpy.org) | 2.5.5 | Does the sums on the sound | BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0 | Its package says so |
| [PyAV](https://github.com/PyAV-Org/PyAV) | 19.1.0 | Reads sound and pictures from a file | BSD-3-Clause. Its package holds ffmpeg (which calls itself LGPL version 3 or later) and x264 (GPL-2.0-or-later) | Its package, and what the ffmpeg in it says of itself. The source: see below. Because of x264, `ears/ears.py` is under the GPL |
| [tokenizers](https://github.com/huggingface/tokenizers) | 0.23.3 | Cuts text into the pieces Whisper knows | Apache Software License | Its package says so |
| [Whisper "small"](https://huggingface.co/Systran/faster-whisper-small) | The copy `536b0662` | The AI model that knows words | MIT. Copyright (c) 2022 OpenAI | The page of this copy, and the licence of OpenAI's Whisper |
| [Demucs "htdemucs"](https://huggingface.co/StemSplitio/htdemucs-onnx) | The copy `d54ed9eb` | The AI model that parts the singer from the music | MIT, its page says. **Unclear for commercial use, fine for personal use** | The page of this copy, and the licence of Demucs. See below |
| [PP-OCRv5 "mobile"](https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_rec_onnx) | The copies `e6f4fa85` and `ed152b8b` | The AI model that reads text in a video's picture | Apache-2.0 | The pages of both copies |

**About Demucs.** Its program is under the MIT licence, and the page of this copy says the same of the model. Whether the numbers a model has learned
from music may be used commercially is still unclear. Housetune is for personal use only and passes the model on for that. Anyone who wants to use it for
anything else has to find out first.

A few more packages come with these. All of them name a licence: MIT, BSD, Apache-2.0, MPL-2.0 or PSF-2.0. Each has its text in its own folder in the image.
The system they run on is Debian, with the licence of each part in `/usr/share/doc`. The licences of the three models are in the image too, in
`ears/MODELS.txt`.

## The source of the parts under the GPL

Housetune's images hold these programs as their makers built them, unchanged. Where their licence gives a choice, they are passed on under version 3 of the
GPL, whose text is in [ears/COPYING](ears/COPYING) and in the images. Anyone can get their source, free of charge:

| Part | In | Its source |
|---|---|---|
| ffmpeg, x264, x265, BusyBox and the rest of Alpine Linux | The two images of Housetune itself, and the one for Tailscale | How each was built, and from what: <https://gitlab.alpinelinux.org/alpine/aports> |
| ffmpeg, x264 and x265 in PyAV | The image of the listening AI | How they were built, and from what: <https://github.com/PyAV-Org/pyav-ffmpeg>. x264 itself: <https://code.videolan.org/videolan/x264> |
| Debian | The image of the listening AI | <https://sources.debian.org> |
| mutagen | Housetune's own side, with yt-dlp | <https://github.com/quodlibet/mutagen> |

If one of these is not there any more, ask at <https://github.com/oguessyky/housetune-public>.

## Fonts and dictionaries

| What | Version | What it does here | Licence | How this is known |
|---|---|---|---|---|
| [Familjen Grotesk](https://github.com/Familjen-Sthlm/Familjen-Grotesk) | 5.3.1 of its package | One of the two typefaces | SIL Open Font License 1.1. Copyright 2021 The Familjen Grotesk Project Authors | The licence file in its package |
| [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) | 5.3.2 of its package | The other typeface | SIL Open Font License 1.1. Copyright 2022 The Bricolage Grotesque Project Authors | The licence file in its package |
| [kuromoji](https://github.com/takuyaa/kuromoji.js) | 0.1.2 | Tells how Japanese names are said | Apache-2.0 | The licence file in its package |
| The dictionary in kuromoji: mecab-ipadic 2.7.0-20070801 | 2.7.0-20070801 | The Japanese words it knows | Its own terms. Copyright 2000, 2001, 2002, 2003 Nara Institute of Science and Technology. Parts come from ICOT Free Software | `NOTICE.md` in kuromoji's package. It may be used, changed and passed on, as long as that notice goes with it. Housetune's image carries it |
| [pinyin-pro](https://github.com/zh-lx/pinyin-pro) | 3.29.5 | Tells how Chinese names are said | MIT. Copyright (c) 2022-present zh-lx | The licence file in its package. It says nothing apart about where its list of words comes from |

## Not part of Housetune

- **YouTube** and **lrclib.net** are services of others, with terms of their own. [PRIVACY.md](PRIVACY.md)
  says what they are asked.
- **Songs, videos, covers and lyrics** belong to the people who made them. Housetune comes with none.

## npm packages

The image holds what is under "In the app", apart from what the build finds is not needed. Next.js
also carries copies of other packages inside it, with their licences beside them in
`node_modules/next/dist/compiled`. Those are not listed here one by one.

Tailwind CSS is only used to build Housetune, but the page's styles contain a small part of it.

<!-- npm: written by tools/notices.mjs, do not edit by hand -->

### In the app

| Package | Version | Licence | Link |
|---|---|---|---|
| @borewit/text-codec | 0.2.3 | MIT | <https://github.com/Borewit/text-codec> |
| @fontsource-variable/bricolage-grotesque | 5.3.2 | OFL-1.1 | <https://fontsource.org/fonts/bricolage-grotesque> |
| @fontsource-variable/familjen-grotesk | 5.3.1 | OFL-1.1 | <https://fontsource.org/fonts/familjen-grotesk> |
| @img/colour | 1.1.0 | MIT | <https://github.com/lovell/colour> |
| @img/sharp-libvips-linuxmusl-arm64 | 1.3.5 | LGPL-3.0-or-later | <https://www.npmjs.com/package/@img/sharp-libvips-linuxmusl-arm64> |
| @img/sharp-libvips-linuxmusl-x64 | 1.3.5 | LGPL-3.0-or-later | <https://www.npmjs.com/package/@img/sharp-libvips-linuxmusl-x64> |
| @img/sharp-linuxmusl-arm64 | 0.35.6 | Apache-2.0 | <https://www.npmjs.com/package/@img/sharp-linuxmusl-arm64> |
| @img/sharp-linuxmusl-x64 | 0.35.6 | Apache-2.0 | <https://www.npmjs.com/package/@img/sharp-linuxmusl-x64> |
| @next/env | 16.5.3 | MIT | <https://github.com/vercel/next.js> |
| @next/safe-image-optimization | 0.0.5 | MIT | <https://github.com/vercel-labs/next-safe-image-optimization#readme> |
| @next/safe-image-optimization-linux-arm64-musl | 0.0.5 | MIT | <https://www.npmjs.com/package/@next/safe-image-optimization-linux-arm64-musl> |
| @next/safe-image-optimization-linux-x64-musl | 0.0.5 | MIT | <https://www.npmjs.com/package/@next/safe-image-optimization-linux-x64-musl> |
| @next/swc-linux-arm64-musl | 16.5.3 | MIT | <https://www.npmjs.com/package/@next/swc-linux-arm64-musl> |
| @next/swc-linux-x64-musl | 16.5.3 | MIT | <https://www.npmjs.com/package/@next/swc-linux-x64-musl> |
| @swc/helpers | 0.5.24 | Apache-2.0 | <https://swc.rs> |
| @tokenizer/token | 1.0.0 | MIT | <https://github.com/Borewit/tokenizer-token> |
| async | 2.6.4 | MIT | <https://caolan.github.io/async/> |
| baseline-browser-mapping | 2.11.46 | Apache-2.0 | <https://github.com/web-platform-dx/baseline-browser-mapping> |
| caniuse-lite | 1.0.30001835 | CC-BY-4.0 | <https://github.com/browserslist/caniuse-lite> |
| client-only | 0.0.1 | MIT | <https://reactjs.org/> |
| detect-libc | 2.1.2 | Apache-2.0 | <https://github.com/lovell/detect-libc> |
| doublearray | 0.0.2 | MIT | <https://github.com/takuyaa/doublearray> |
| ieee754 | 1.2.1 | BSD-3-Clause | <https://github.com/feross/ieee754> |
| kuromoji | 0.1.2 | Apache-2.0 | <https://github.com/takuyaa/kuromoji.js> |
| lodash | 4.18.1 | MIT | <https://lodash.com/> |
| media-typer | 2.0.0 | MIT | <https://github.com/jshttp/media-typer> |
| music-metadata | 13.6.4 | MIT | <https://github.com/Borewit/music-metadata#readme> |
| nanoid | 3.3.20 | MIT | <https://github.com/ai/nanoid> |
| next | 16.5.3 | MIT | <https://nextjs.org> |
| pg | 8.23.1 | MIT | <https://github.com/brianc/node-postgres> |
| pg-cloudflare | 1.4.1 | MIT | <https://github.com/brianc/node-postgres> |
| pg-connection-string | 2.14.1 | MIT | <https://github.com/brianc/node-postgres/tree/master/packages/pg-connection-string> |
| pg-int8 | 1.0.1 | ISC | <https://github.com/charmander/pg-int8> |
| pg-pool | 3.14.0 | MIT | <https://github.com/brianc/node-postgres/tree/master/packages/pg-pool#readme> |
| pg-protocol | 1.16.1 | MIT | <https://github.com/brianc/node-postgres> |
| pg-types | 2.2.0 | MIT | <https://github.com/brianc/node-pg-types> |
| pgpass | 1.0.5 | MIT | <https://github.com/hoegaarden/pgpass> |
| picocolors | 1.1.1 | ISC | <https://github.com/alexeyraspopov/picocolors> |
| pinyin-pro | 3.29.5 | MIT | <https://pinyin-pro.cn> |
| postcss | 8.5.23 | MIT | <https://postcss.org/> |
| postgres-array | 2.0.0 | MIT | <https://github.com/bendrucker/postgres-array> |
| postgres-bytea | 1.0.1 | MIT | <https://github.com/bendrucker/postgres-bytea> |
| postgres-date | 1.0.7 | MIT | <https://github.com/bendrucker/postgres-date> |
| postgres-interval | 1.2.0 | MIT | <https://github.com/bendrucker/postgres-interval> |
| react | 19.3.1 | MIT | <https://react.dev/> |
| react-dom | 19.3.1 | MIT | <https://react.dev/> |
| scheduler | 0.28.0 | MIT | <https://react.dev/> |
| semver | 7.8.6 | ISC | <https://github.com/npm/node-semver> |
| sharp | 0.35.6 | Apache-2.0 | <https://sharp.pixelplumbing.com> |
| source-map-js | 1.3.0 | BSD-3-Clause | <https://github.com/7rulnik/source-map-js> |
| split2 | 4.2.0 | ISC | <https://github.com/mcollina/split2> |
| strtok3 | 10.10.1 | MIT | <https://github.com/Borewit/strtok3> |
| styled-jsx | 5.1.6 | MIT | <https://github.com/vercel/styled-jsx> |
| token-types | 6.2.1 | MIT | <https://github.com/Borewit/token-types> |
| win-guid | 0.2.1 | MIT | <https://github.com/Borewit/win-guid> |
| xtend | 4.0.2 | MIT | <https://github.com/Raynos/xtend> |
| zlibjs | 0.3.1 | MIT | <https://github.com/imaya/zlib.js> |

### Only used to build and check it

| Package | Version | Licence | Link |
|---|---|---|---|
| @alloc/quick-lru | 5.3.0 | MIT | <https://github.com/aleclarson/quick-lru> |
| @emnapi/core | 1.11.3 | MIT | <https://github.com/toyobayashi/emnapi#readme> |
| @emnapi/runtime | 1.11.3 | MIT | <https://github.com/toyobayashi/emnapi#readme> |
| @emnapi/wasi-threads | 1.2.3 | MIT | <https://github.com/toyobayashi/emnapi#readme> |
| @jridgewell/gen-mapping | 0.3.13 | MIT | <https://github.com/jridgewell/sourcemaps/tree/main/packages/gen-mapping> |
| @jridgewell/remapping | 2.3.5 | MIT | <https://github.com/jridgewell/sourcemaps/tree/main/packages/remapping> |
| @jridgewell/resolve-uri | 3.1.3 | MIT | <https://github.com/jridgewell/resolve-uri> |
| @jridgewell/sourcemap-codec | 1.6.0 | MIT | <https://github.com/jridgewell/sourcemaps/tree/main/packages/sourcemap-codec> |
| @jridgewell/trace-mapping | 0.3.31 | MIT | <https://github.com/jridgewell/sourcemaps/tree/main/packages/trace-mapping> |
| @napi-rs/wasm-runtime | 1.2.2 | MIT | <https://napi.rs/> |
| @tailwindcss/node | 4.3.5 | MIT | <https://tailwindcss.com> |
| @tailwindcss/oxide | 4.3.5 | MIT | <https://github.com/tailwindlabs/tailwindcss> |
| @tailwindcss/oxide-linux-arm64-musl | 4.3.5 | MIT | <https://www.npmjs.com/package/@tailwindcss/oxide-linux-arm64-musl> |
| @tailwindcss/oxide-linux-x64-musl | 4.3.5 | MIT | <https://www.npmjs.com/package/@tailwindcss/oxide-linux-x64-musl> |
| @tailwindcss/oxide-wasm32-wasi | 4.3.5 | MIT | <https://github.com/tailwindlabs/tailwindcss> |
| @tailwindcss/postcss | 4.3.5 | MIT | <https://tailwindcss.com> |
| @tybys/wasm-util | 0.10.3 | MIT | <https://github.com/toyobayashi/wasm-util> |
| @types/doublearray | 0.0.32 | MIT | <https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/doublearray> |
| @types/kuromoji | 0.1.3 | MIT | <https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/kuromoji> |
| @types/node | 24.19.5 | MIT | <https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/node> |
| @types/pg | 8.23.1 | MIT | <https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/pg> |
| @types/react | 19.3.4 | MIT | <https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/react> |
| @types/react-dom | 19.3.0 | MIT | <https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/react-dom> |
| @typescript/typescript-linux-arm64 | 7.1.2 | Apache-2.0 | <https://www.npmjs.com/package/@typescript/typescript-linux-arm64> |
| @typescript/typescript-linux-x64 | 7.1.2 | Apache-2.0 | <https://www.npmjs.com/package/@typescript/typescript-linux-x64> |
| csstype | 3.2.4 | MIT | <https://github.com/frenic/csstype> |
| enhanced-resolve | 5.27.3 | MIT | <https://github.com/webpack/enhanced-resolve#readme> |
| graceful-fs | 4.2.12 | BlueOak-1.0.0 | <https://github.com/isaacs/node-graceful-fs> |
| jiti | 2.7.0 | MIT | <https://github.com/unjs/jiti> |
| lightningcss | 1.33.0 | MPL-2.0 | <https://github.com/parcel-bundler/lightningcss> |
| lightningcss-linux-arm64-musl | 1.33.0 | MPL-2.0 | <https://www.npmjs.com/package/lightningcss-linux-arm64-musl> |
| lightningcss-linux-x64-musl | 1.33.0 | MPL-2.0 | <https://www.npmjs.com/package/lightningcss-linux-x64-musl> |
| magic-string | 1.5.3 | MIT | <https://github.com/made-in-common/magic-string> |
| postcss | 8.5.35 | MIT | <https://postcss.org/> |
| tailwindcss | 4.3.5 | MIT | <https://tailwindcss.com> |
| tapable | 2.3.6 | MIT | <https://github.com/webpack/tapable> |
| tslib | 2.8.1 | 0BSD | <https://www.typescriptlang.org/> |
| typescript | 7.1.2 | Apache-2.0 | <https://www.typescriptlang.org/> |
| undici-types | 7.24.6 | MIT | <https://undici.nodejs.org> |

### How sure this list is

Each licence above is the one the package names in its own `package.json`.

These are parts made for Linux, which were not installed on the computer that wrote this list. For them it is what
`package-lock.json` says: `@img/sharp-libvips-linuxmusl-arm64`, `@img/sharp-libvips-linuxmusl-x64`, `@img/sharp-linuxmusl-arm64`, `@img/sharp-linuxmusl-x64`, `@next/safe-image-optimization-linux-arm64-musl`, `@next/safe-image-optimization-linux-x64-musl`, `@next/swc-linux-arm64-musl`, `@next/swc-linux-x64-musl`, `@tailwindcss/oxide-linux-arm64-musl`, `@tailwindcss/oxide-linux-x64-musl`, `@typescript/typescript-linux-arm64`, `@typescript/typescript-linux-x64`, `lightningcss-linux-arm64-musl`, `lightningcss-linux-x64-musl`.

These name a licence but bring no file with its text: `@napi-rs/wasm-runtime`, `@tailwindcss/oxide-wasm32-wasi`, `@tybys/wasm-util`, `client-only`, `pg-types`, `pgpass`.

<!-- npm: end -->
