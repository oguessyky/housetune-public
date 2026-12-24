# syntax=docker/dockerfile:1
# The listening AI (D17, D42): it writes down which words are sung in a song, and when, and parts
# the singer from the music (D52). It is given sound, or a video whose picture it reads, and gives back words or sound, and has no way out to the internet, no music folder and no database.
FROM python:3.13-slim
LABEL org.opencontainers.image.source="https://github.com/oguessyky/housetune-public" \
      org.opencontainers.image.description="Housetune: the listening AI" \
      org.opencontainers.image.licenses="GPL-3.0-or-later"
RUN pip install --no-cache-dir --only-binary=:all: faster-whisper==1.2.1 ctranslate2==4.9.4 numpy==2.5.5 onnxruntime==1.32.0 av==19.1.0 tokenizers==0.23.3
RUN mkdir /model
# Whisper "small", MIT licence, 486 MB: this exact copy, checked, so nothing is fetched when it runs
ARG MODEL=https://huggingface.co/Systran/faster-whisper-small/resolve/536b0662742c02347bc0e980a01041f333bce120
ADD --checksum=sha256:b55496ac7940a7ae47d2c01eab40edfd8701feec1229d9cce3b40014383fb828 --chmod=644 ${MODEL}/config.json /model/
ADD --checksum=sha256:fb7b63191e9bb045082c79fd742a3106a12c99513ab30df4a0d47fa6cb6fd0ab --chmod=644 ${MODEL}/tokenizer.json /model/
ADD --checksum=sha256:34ce3fe1c5041027b3f8d42912270993f986dbc4bb34cf27f951e34a1e453913 --chmod=644 ${MODEL}/vocabulary.txt /model/
ADD --checksum=sha256:3e305921506d8872816023e4c273e75d2419fb89b24da97b4fe7bce14170d671 --chmod=644 ${MODEL}/model.bin /model/
# Demucs "htdemucs", 166 MB, which parts a singer from the music. Its page says MIT; whether what it has learned may be
# used commercially is not clear, and Housetune is for personal use only (D26). Again this exact copy, and checked
ADD --checksum=sha256:d05c269d0178d2a72ad484b10b11dd370193fc923201c3b27a99f848745db70a --chmod=644 https://huggingface.co/StemSplitio/htdemucs-onnx/resolve/d54ed9eb60e258ea82131c6ee14578628816456a/htdemucs_fp16weights.onnx /model/parts.onnx
# PP-OCRv5 "mobile" of PaddlePaddle, Apache-2.0, 22 MB: finds the text in a picture and reads it (D78), for subtitles that are drawn into a video
ARG READER=https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile
ADD --checksum=sha256:a431985659dc921974177a95adcfbb90fd9e51989a5e04d70d0b75f597b6e61d --chmod=644 ${READER}_det_onnx/resolve/e6f4fa85f00e168c862bc462aebca69eef9b3d3d/inference.onnx /model/find.onnx
ADD --checksum=sha256:da72dc72ca4dc220df0dfde68c1dedc31c58d3e76a25871122e5056227d50092 --chmod=644 ${READER}_rec_onnx/resolve/ed152b8b495f84de93cda5709d768548a9127622/inference.onnx /model/read.onnx
ADD --checksum=sha256:5dfeb2777f6d0db8177d8128a8acfcf6e6276dc4ac73ea3bf0dc06d6a5e85d8e --chmod=644 ${READER}_rec_onnx/resolve/ed152b8b495f84de93cda5709d768548a9127622/inference.yml /model/read.yml
COPY COPYING MODELS.txt /usr/share/licenses/housetune-ears/
COPY ears.py /ears.py
ENV HF_HUB_OFFLINE=1 ORT_DISABLE_TELEMETRY=1 PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
USER nobody
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --start-interval=2s \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=4)"]
CMD ["nice", "-n", "10", "python", "-I", "/ears.py"]
