"""Listens to one song at a time and says which words are sung, and when.

POST /listen?language=en|ja|zh|ko|latin, or ?maybe=zh,ja   the sound: 16 000 numbers a second, 16 bits each, one side
             Authorization: Bearer <EARS_KEY>
  -> {"language": "en", "words": [[text, from, to, how sure, line], ...]}

POST /listen?language=zh&parts=1   the same sound, once more: which parts of it are sung in another language than that
  -> {"language": "zh", "others": [{"language": "en", "from": 120.0, "to": 240.0}, ...], "words": [...]}   and only the words of those parts

POST /place   four bytes with a length, {"language": "en", "lines": [[about when, "words"], ...]} that long, and the sound as above
  -> {"lines": [{"sure": 0.7, "words": [[text, from, to, how sure], ...]}, ...]}   when each of these words is sung

POST /part   the sound: 44 100 numbers a second, 16 bits each, left and right in turn
  -> the same time again, with four sides in turn: the music without the singer, and then the singer alone

POST /read   a video, as it is in its file
  -> {"every": 0.5, "seen": [[when, [[left, top, width, height, "text", how sure], ...]], ...]}   what is written in its picture, twice a second

The key is in EARS_KEY, or in a file that Housetune wrote, whose name is in EARS_KEY_FILE.

GET /health  -> {"ok": true, "busy": false, "awake": false}

The server itself is small. What listens is a program of its own that is started when something is asked, and ended after
EARS_REST seconds (300) without work; what parts and what reads end when they are done. So their memory is given back.
"""
# Copyright 2026 oguessyky
# SPDX-License-Identifier: GPL-3.0-or-later
# This file alone, because it works together with software under the GPL (PyAV with x264). The text is in COPYING.
import hmac
import io
import json
import os
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

RATE = 16_000
LARGEST = 41 * 60 * RATE * 2
FULL = 44_100
LARGEST_FULL = 21 * 60 * FULL * 4
LARGEST_VIDEO = 600 << 20
REST = float(os.environ.get("EARS_REST") or 300)
THREADS = int(os.environ.get("EARS_THREADS") or min(6, max(1, (os.cpu_count() or 2) // 2)))
KEY = os.environ.get("EARS_KEY", "")
KEY_FILE = os.environ.get("EARS_KEY_FILE", "")
LANGUAGES = {"en", "ja", "zh", "ko"}
# songs in Latin letters: when their first seconds have no singing, a language like these is easily guessed wrong
# how likely a language has to be before the song's title may choose it over the likeliest one
TIPPED = 0.15
LATIN = {"en", "es", "fr", "de", "it", "pt", "nl", "sv", "no", "da", "fi", "pl", "tr", "id", "ms", "tl", "vi", "ro", "cs", "hu", "la"}

np = model = Tokenizer = pad_or_trim = None                     # only in the programs that need them, see wake()
busy = threading.Lock()


def wake():
    global np, model, Tokenizer, pad_or_trim
    import numpy as np
    from faster_whisper import WhisperModel
    from faster_whisper.audio import pad_or_trim
    from faster_whisper.tokenizer import Tokenizer
    model = WhisperModel("/model", device="cpu", compute_type="int8", cpu_threads=THREADS, local_files_only=True)


def listener():
    """The program that listens: it is asked over its standard input, a head and then the sound, and answers over its output."""
    source, out = sys.stdin.buffer, os.fdopen(os.dup(1), "wb")
    os.dup2(2, 1)                                                # whatever a library prints is not an answer
    wake()
    while head := source.read(4):
        asked = json.loads(source.read(int.from_bytes(head, "little")))
        sound = np.frombuffer(source.read(asked["size"]), dtype="<i2").astype(np.float32) / 32768
        try:
            answer = place(sound, asked["lines"], asked["language"]) if asked["lines"] else parts(sound, asked["language"]) if asked["parts"] else listen(sound, asked["language"], asked["maybe"])
        except Exception as error:
            print("could not listen:", repr(error), file=sys.stderr, flush=True)
            answer = None
        data = json.dumps(answer, ensure_ascii=False).encode()
        out.write(len(data).to_bytes(4, "little") + data)
        out.flush()


class Listener:
    """The one that listens, while it is awake. Only who holds `busy` may ask it or send it to rest."""
    program, last = None, 0.0

    def awake(self):
        return self.program is not None and self.program.poll() is None

    def ask(self, asked, sound):
        if not self.awake():
            self.rest()
            self.program = subprocess.Popen([sys.executable, "-I", os.path.abspath(__file__), "listen"], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
        head = json.dumps({**asked, "size": len(sound)}).encode()
        self.program.stdin.write(len(head).to_bytes(4, "little") + head)
        self.program.stdin.write(sound)
        self.program.stdin.flush()
        size = self.program.stdout.read(4)
        if len(size) < 4:
            raise OSError("it stopped")
        answer = json.loads(self.program.stdout.read(int.from_bytes(size, "little")))
        self.last = time.monotonic()
        return answer

    def rest(self):
        if self.program:
            self.program.kill()
            self.program.wait()
            self.program = None

    def watch(self):
        while True:
            time.sleep(min(10, REST / 2))
            if self.program and time.monotonic() - self.last > REST and busy.acquire(blocking=False):
                try:
                    if time.monotonic() - self.last > REST:
                        self.rest()
                        print("nothing to listen to: its memory is given back", flush=True)
                finally:
                    busy.release()


ears = Listener()


def language_of(sound, hint, maybe=()):
    if hint in LANGUAGES:
        return hint
    if not len(sound):
        return "en"
    # a song may begin with half a minute of music: it is told by the parts where the voice is loudest
    size, every = 30 * RATE, {}
    parts = [sound[at:at + size] for at in range(0, max(1, len(sound) - size // 3), size)]
    parts = sorted(parts, key=lambda part: -float(np.square(part).mean()))[:4]
    for part in parts:
        for name, chance in model.detect_language(part)[2]:
            every[name] = every.get(name, 0) + chance / len(parts)
    if hint == "latin":
        every = {name: chance for name, chance in every.items() if name in LATIN}
    best = max(every, key=every.get, default="en")
    likely = max(maybe, key=lambda name: every.get(name, 0), default=best)
    return likely if best not in maybe and every.get(likely, 0) >= TIPPED else best


def heard(sound, language, start=0.0, first=0):
    # singing is often taken for "no speech", or for something too unclear to say: it is asked to say it all the same,
    # with how sure it is, and Housetune compares that with the written lyrics
    lines, _ = model.transcribe(sound, language=language, word_timestamps=True, condition_on_previous_text=False,
                                beam_size=5, no_speech_threshold=None, log_prob_threshold=None)
    return [[w.word.strip(), round(start + float(w.start), 2), round(start + float(w.end), 2), round(float(w.probability), 2), first + n]
            for n, line in enumerate(lines) for w in line.words or [] if w.word.strip()]


def listen(sound, hint, maybe=()):
    language = language_of(sound, hint, maybe)
    return {"language": language, "words": heard(sound, language)}


PIECE = 15                                                       # seconds that are asked about at once


def parts(sound, hint):
    """The parts that are sung in another language than the song is, for at least two pieces in a row, and their words."""
    mine, size = LATIN if hint in ("latin", "en", "") else {hint}, PIECE * RATE

    def other(at, until):
        """Which language it is from there to there, when it is surely another one."""
        piece = sound[max(0, at):until]
        if len(piece) < 4 * RATE:
            return None
        chances = dict(model.detect_language(piece)[2])
        best = max(chances, key=chances.get)
        return best if best in LANGUAGES - mine and chances[best] >= 0.6 and sum(chances.get(name, 0) for name in mine) < 0.3 else None

    starts = list(range(0, len(sound), size))
    loud = [float(np.sqrt(np.square(sound[at:at + size]).mean())) for at in starts]
    runs = []                                                    # [language, from, to, pieces]
    for at, power in zip(starts, loud):
        if power < max(loud) * 0.15:                             # nobody sings, so it is in no language
            continue
        is_ = other(at, at + size)
        if runs and runs[-1][0] == is_:
            runs[-1][2:] = [at + size, runs[-1][3] + 1]
        else:
            runs.append([is_, at, at + size, 1])
    others, words = [], []
    for language, start, end, many in runs:
        if not language or many < 2:
            continue
        # it hardly begins just where a piece does: what is beside it is asked about by itself, so the other language is not in it too
        start = next((max(0, start - back * RATE) for back in (10, 5) if other(start - back * RATE, start) == language), start)
        end = min(len(sound), next((end + more * RATE for more in (10, 5) if other(end, end + more * RATE) == language), end))
        others.append({"language": language, "from": round(start / RATE, 2), "to": round(end / RATE, 2)})
        words += heard(sound[start:end], language, start / RATE, 10_000 * len(others))
    return {"language": hint, "others": others, "words": words}


SURE, WINDOW = 0.3, 29.5


def place(sound, lines, language):
    """When each word of these lines is sung. The words are given, so nothing can be misheard: only their time is looked for."""
    length = len(sound) / RATE
    if not model.model.is_multilingual or language not in model.supported_languages:
        language = "en"
    cut = Tokenizer(model.hf_tokenizer, True, task="transcribe", language=language)
    tokens = [cut.encode(" " + text.strip())[:200] for _, text in lines]
    about = [min(max(0.0, float(at)), max(0.0, length - 1)) for at, _ in lines]
    found, sure = [[] for _ in lines], [0.0] * len(lines)

    def ask(start, end, which):
        """The words of some lines, all in one stretch of up to 30 seconds."""
        start, some = max(0.0, start), []
        for i in which:                                          # it holds only so many words at once
            if sum(len(tokens[k]) for k in some) + len(tokens[i]) < 400:
                some.append(i)
        features = model.feature_extractor(sound[int(start * RATE):int(min(end, start + WINDOW) * RATE)])[:, :-1]
        if features.shape[-1] < 20 or not some:
            return {}
        words = model.find_alignment(cut, [sum((tokens[i] for i in some), [])], model.encode(pad_or_trim(features, 3000)), features.shape[-1])[0]
        at, answer = 0, {}
        for i in some:
            its, used = [], 0
            while used < len(tokens[i]) and at < len(words):
                w = words[at]
                at, used = at + 1, used + len(w["tokens"])
                if w["word"].strip():
                    its.append([w["word"].strip(), start + float(w["start"]), start + float(w["end"]), float(w["probability"])])
            if its:
                its[0][1] = max(its[0][1], its[0][2] - 0.35 - 0.06 * len(its[0][0]))      # silence before a line is counted to its first word
                answer[i] = (its, float(np.mean([w[3] for w in its])))
        return answer

    # stretches of lines that follow each other; the line before them leads in, and is not used
    i = 0
    while i < len(lines):
        def end(k):
            return min(about[k + 1] if k + 1 < len(lines) else length, about[k] + 12)
        first = i - 1 if i and 0 <= about[i] - about[i - 1] < 9 else i
        start, last = about[first] - 1.5, i
        while last + 1 < len(lines) and end(last + 1) - start < 27:
            last += 1
        answer = ask(start, end(last) + 1, range(first, last + 1))
        for _ in range(2):                                       # words that begin with the stretch began before it
            if first not in answer or start <= 0 or answer[first][0][0][1] > start + 0.15:
                break
            start -= 4
            answer = ask(start, end(last) + 1, range(first, last + 1))
        certain = [k for k in answer if answer[k][1] >= SURE]
        if certain and len(certain) < len(answer):               # a line nobody sings takes time from those beside it
            again = ask(start, end(last) + 1, certain)
            answer.update({k: again[k] for k in again if again[k][1] >= answer[k][1] - 0.05})
        for k in range(i, last + 1):
            if k in answer:
                found[k], sure[k] = answer[k]
        i = last + 1

    # one that is not sung there is looked for in all of the time between the lines beside it that are sure
    i = 0
    while i < len(lines):
        if sure[i] >= SURE:
            i += 1
            continue
        last = i
        while last + 1 < len(lines) and sure[last + 1] < SURE:
            last += 1
        after = found[last + 1] if last + 1 < len(lines) else None
        start, stop = (found[i - 1][-1][2] if i else 0) - 0.5, (after[0][1] if after else length) + 0.3
        for k in range(i, last + 1):
            at, turns = start, 0
            while at < stop - 1 and turns < 6:
                its, is_sure = ask(at, stop, [k]).get(k, ([], 0))
                if is_sure > sure[k]:
                    found[k], sure[k] = its, is_sure
                at, turns = at + 18, turns + 1
        i = last + 1
    return {"lines": [{"sure": round(s, 3), "words": [[w, round(a, 2), round(b, 2), round(p, 2)] for w, a, b, p in its]} for its, s in zip(found, sure)]}


def part():
    """Takes the singer out of a song, 7.8 seconds at a time. It is a program of its own, so its memory is given back."""
    global np
    import numpy as np
    import onnxruntime
    onnxruntime.disable_telemetry_events()

    song = np.frombuffer(sys.stdin.buffer.read(), dtype="<i2").reshape(-1, 2)
    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = THREADS
    options.enable_cpu_mem_arena = options.enable_mem_pattern = False
    # what the optimizer works out beforehand needs 5 GB, and saves next to nothing
    options.graph_optimization_level = onnxruntime.GraphOptimizationLevel.ORT_DISABLE_ALL
    parter = onnxruntime.InferenceSession("/model/parts.onnx", options, providers=["CPUExecutionProvider"])
    size, step, voice = 343_980, 257_985, 3                     # the length it was made for; the pieces overlap by a quarter

    total, squares = 0.0, 0.0
    for at in range(0, len(song), FULL * 10):
        both = song[at:at + FULL * 10].mean(axis=1) / 32768
        total, squares = total + both.sum(), squares + (both ** 2).sum()
    middle = total / len(song)
    spread = max(1e-4, (squares / len(song) - middle ** 2) ** 0.5)

    fade = np.minimum(np.arange(1, size + 1), np.arange(size, 0, -1)).astype(np.float32) / (size / 2)
    sung, weight = np.zeros((size, 2), np.float32), np.zeros((size, 1), np.float32)
    for at in range(0, len(song), step):
        piece = song[at:at + size].astype(np.float32) / 32768
        given = np.zeros((1, 2, size), np.float32)
        given[0, :, :len(piece)] = ((piece - middle) / spread).T
        found = parter.run(None, {"mix": given})[0][0, voice].T * spread
        sung += found * fade[:, None]
        weight += fade[:, None]
        last = at + step >= len(song)
        ready = len(piece) if last else step
        alone = sung[:ready] / weight[:ready]
        out = np.concatenate([piece[:ready] - alone, alone], axis=1)
        sys.stdout.buffer.write((np.clip(out, -1, 32767 / 32768) * 32768).astype("<i2").tobytes())
        sys.stdout.buffer.flush()
        sung[:-step], sung[-step:] = sung[step:].copy(), 0
        weight[:-step], weight[-step:] = weight[step:].copy(), 0


def read():
    """What is written in a video's picture, twice a second. Also a program of its own, that ends when it is done."""
    global np
    import av
    import numpy as np
    import onnxruntime
    import yaml
    onnxruntime.disable_telemetry_events()
    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads, options.log_severity_level = THREADS, 3
    finder, reader = [onnxruntime.InferenceSession(f"/model/{name}.onnx", options, providers=["CPUExecutionProvider"]) for name in ("find", "read")]
    with open("/model/read.yml", encoding="utf8") as file:
        letters = ["", *map(str, yaml.safe_load(file)["PostProcess"]["character_dict"]), " "]

    def boxes(picture):
        """Where text is: the parts of the picture that light up, with a little around them, because only the middle of a line does."""
        given = (picture[..., ::-1].astype(np.float32) / 255 - (0.485, 0.456, 0.406)) / (0.229, 0.224, 0.225)
        lit = finder.run(None, {"x": given.astype(np.float32).transpose(2, 0, 1)[None]})[0][0, 0]
        high, wide = lit.shape
        small = lit.reshape(high // 4, 4, wide // 4, 4).max(axis=(1, 3))
        left, found = set(zip(*(k.tolist() for k in np.nonzero(small > 0.3)))), []
        while left:
            rest, its = [left.pop()], []
            while rest:
                y, x = rest.pop()
                its.append((y, x))
                for beside in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                    if beside in left:
                        left.remove(beside)
                        rest.append(beside)
            top, start = np.min(its, axis=0) * 4
            bottom, end = np.max(its, axis=0) * 4 + 4
            part = lit[top:bottom, start:end]
            if bottom - top < 6 or end - start < 8 or part[part > 0.3].mean() < 0.6:
                continue
            more = (bottom - top) * (end - start) * 1.5 / (2 * (bottom - top + end - start))
            found.append((max(0, start - more) / wide, max(0, top - more) / high, min(wide, end + more) / wide, min(high, bottom + more) / high))
        found = sorted(([float(v) for v in b] for b in found), key=lambda b: (b[0] - b[2]) * (b[3] - b[1]))[:40]      # the largest
        return sorted(found, key=lambda b: (b[1], b[0]))

    def words(picture, box):
        high, wide = picture.shape[:2]
        x, y, right, bottom = [int(round(v * s)) for v, s in zip(box, (wide, high, wide, high))]
        cut = picture[y:bottom, x:right]
        if min(cut.shape[:2]) < 6:
            return "", 0.0
        size = min(3200, max(48, round(48 * cut.shape[1] / cut.shape[0])))
        whole = av.VideoFrame.from_ndarray(np.ascontiguousarray(cut), format="rgb24").reformat(width=size, height=48, interpolation="BICUBIC").to_ndarray(format="rgb24")
        chances = reader.run(None, {"x": (whole[..., ::-1].astype(np.float32) / 127.5 - 1).transpose(2, 0, 1)[None]})[0][0]
        best = chances.argmax(axis=1)
        kept = [i for i in range(len(best)) if best[i] and (not i or best[i] != best[i - 1])]
        return "".join(letters[best[i]] for i in kept).strip(), float(np.mean([chances[i, best[i]] for i in kept])) if kept else 0.0

    every, due, seen, before, last = 0.5, 0.0, [], None, []
    with av.open(io.BytesIO(sys.stdin.buffer.read())) as video:
        stream = video.streams.video[0]
        code = stream.codec_context
        code.thread_type, code.thread_count, code.skip_frame = "AUTO", THREADS, "NONREF"
        for frame in video.decode(stream):
            at = frame.time
            if at is None or at < due:
                continue
            due = (int(at / every) + 1) * every
            scale = 960 / max(frame.width, frame.height)
            seen_as = frame.reformat(width=max(32, round(frame.width * scale / 32) * 32), height=max(32, round(frame.height * scale / 32) * 32), format="rgb24").to_ndarray()
            if before is None or np.abs(seen_as[::4, ::4].astype(np.int16) - before[::4, ::4]).max(axis=2).mean() > 0.6:     # a picture that stands still says the same
                sharp = min(1.0, 1280 / max(frame.width, frame.height))
                picture = frame.reformat(width=round(frame.width * sharp), height=round(frame.height * sharp), format="rgb24").to_ndarray()
                last = []
                for box in boxes(seen_as):
                    text, sure = words(picture, box)
                    if text and sure >= 0.5:
                        last.append([round(box[0], 3), round(box[1], 3), round(box[2] - box[0], 3), round(box[3] - box[1], 3), text[:200], round(sure, 2)])
                before = seen_as.astype(np.int16)
            seen.append([round(at, 2), last])
    sys.stdout.buffer.write(json.dumps({"every": every, "seen": seen}, ensure_ascii=False).encode())


class Ears(BaseHTTPRequestHandler):
    server_version, sys_version, timeout = "ears", "", 120

    def say(self, status, body):
        data = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("content-type", "application/json; charset=utf-8")
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        ok = self.path == "/health"
        self.say(200 if ok else 404, {"ok": ok, **({"busy": busy.locked(), "awake": ears.awake()} if ok else {})})

    def do_POST(self):
        self.close_connection = True
        if not hmac.compare_digest(self.headers.get("authorization", "").encode(), f"Bearer {KEY}".encode()):
            return self.say(401, {"error": "the key is not right"})
        url = urlsplit(self.path)
        length = self.headers.get("content-length", "")
        if url.path == "/part":
            return self.part(int(length) if length.isdigit() else 0)
        if url.path == "/read":
            return self.read(int(length) if length.isdigit() else 0)
        if url.path not in ("/listen", "/place"):
            return self.say(404, {"error": "there is only /listen, /place, /part and /read"})
        if not length.isdigit() or not 0 < int(length) <= LARGEST:
            return self.say(413, {"error": "send up to 40 minutes of sound"})
        if not busy.acquire(blocking=False):
            return self.say(503, {"error": "busy with another song"})
        try:
            data = self.rfile.read(int(length))
            if len(data) != int(length):
                return self.say(400, {"error": "the sound was cut off"})
            began = time.monotonic()
            words = None
            if url.path == "/place":
                size = int.from_bytes(data[:4], "little")
                words = json.loads(data[4:4 + size])
                data = data[4 + size:]
                if len(words["lines"]) > 600 or not all(isinstance(text, str) and len(text) <= 1000 for _, text in words["lines"]):
                    return self.say(413, {"error": "send up to 600 lines"})
            if len(data) % 2:
                return self.say(413, {"error": "that is not sound"})
            asked = parse_qs(url.query)
            answer = ears.ask({"lines": words["lines"] if words else None, "language": words.get("language") if words else asked.get("language", [""])[0],
                               "parts": asked.get("parts") == ["1"], "maybe": [name for name in asked.get("maybe", [""])[0].split(",") if name in LANGUAGES]}, data)
            if answer is None:
                return self.say(500, {"error": "it could not be listened to"})
            print(f"{'placed the lyrics of' if words else 'listened to'} {len(data) / 2 / RATE:.0f} s in {time.monotonic() - began:.0f} s", flush=True)
        except Exception as error:
            print("could not listen:", repr(error), file=sys.stderr, flush=True)
            ears.rest()                                          # it may be half way through an answer
            return self.say(500, {"error": "it could not be listened to"})
        finally:
            busy.release()
        self.say(200, answer)

    def program(self, does, length):
        """Starts one of the programs that end by themselves, and gives it all that was sent; None when that was cut off."""
        ears.rest()                                              # they need the memory more
        worker, left = subprocess.Popen([sys.executable, "-I", os.path.abspath(__file__), does], stdin=subprocess.PIPE, stdout=subprocess.PIPE), length
        try:
            while left:
                data = self.rfile.read(min(left, 1 << 20))
                if not data:
                    raise OSError("it was cut off")
                worker.stdin.write(data)
                left -= len(data)
            worker.stdin.close()
            return worker
        except OSError:
            worker.kill()
            worker.wait()
            raise

    def read(self, length):
        if not 0 < length <= LARGEST_VIDEO:
            return self.say(413, {"error": "send a video of up to 600 MB"})
        if not busy.acquire(blocking=False):
            return self.say(503, {"error": "busy with another song"})
        worker = None
        try:
            began = time.monotonic()
            worker = self.program("read", length)
            answer = json.loads(worker.stdout.read() or "null")
            print(f"read {len(answer['seen']) if answer else 0} pictures in {time.monotonic() - began:.0f} s", flush=True)
        except (OSError, ValueError) as error:
            print("could not read:", repr(error), file=sys.stderr, flush=True)
            answer = None
        finally:
            if worker:
                worker.kill()
                worker.wait()
            busy.release()
        self.say(200 if answer else 500, answer or {"error": "it could not be read"})

    def part(self, length):
        if not 0 < length <= LARGEST_FULL or length % 4:
            return self.say(413, {"error": "send up to 20 minutes of sound"})
        if not busy.acquire(blocking=False):
            return self.say(503, {"error": "busy with another song"})
        worker, sent = None, 0
        try:
            began = time.monotonic()
            worker = self.program("part", length)
            while data := worker.stdout.read(1 << 20):
                if not sent:
                    self.send_response(200)
                    self.send_header("content-type", "application/octet-stream")
                    self.send_header("content-length", str(length * 2))
                    self.end_headers()
                self.wfile.write(data)
                sent += len(data)
            if not sent:
                return self.say(500, {"error": "it could not be parted"})
            # one that stops half way sends less than it said it would, and Housetune sees that
            print(f"parted {length / 4 / FULL:.0f} s in {time.monotonic() - began:.0f} s", flush=True)
        except OSError as error:
            print("could not part:", repr(error), file=sys.stderr, flush=True)
            if not sent:
                self.say(500, {"error": "it could not be parted"})
        finally:
            if worker:
                worker.kill()
                worker.wait()
            busy.release()

    def log_message(self, *_):
        """Nothing is written down about what was asked."""


if __name__ == "__main__":
    if does := {"part": part, "read": read, "listen": listener}.get("".join(sys.argv[1:])):
        does()
        sys.exit()
    for _ in range(120):                                         # Housetune makes it when it starts, which may be a moment later
        if KEY or not KEY_FILE:
            break
        try:
            with open(KEY_FILE, encoding="ascii") as file:
                KEY = file.read().strip()
        except FileNotFoundError:
            time.sleep(1)
    if len(KEY) < 16:
        sys.exit("There is no key. Put a long EARS_KEY in .env first.")
    threading.Thread(target=ears.watch, daemon=True).start()
    ThreadingHTTPServer(("0.0.0.0", 8000), Ears).serve_forever()
