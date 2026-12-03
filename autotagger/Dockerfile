# CLIP's image encoder, exported to ONNX here so the service image needs no PyTorch
FROM python:3.12-slim AS clip
RUN pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch torchvision \
 && pip install --no-cache-dir open_clip_torch onnx
WORKDIR /export
COPY export_clip.py .
RUN python export_clip.py /export/clip_visual.onnx

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HF_HOME=/models

# curl: Coolify's health check runs it inside the container
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Bake the model into the image so containers start without downloading it.
# Bigger/more accurate: SmilingWolf/wd-eva02-large-tagger-v3 (slower on CPU).
ARG MODEL_REPO=SmilingWolf/wd-swinv2-tagger-v3
ENV MODEL_REPO=${MODEL_REPO}
RUN python -c "import os; from huggingface_hub import hf_hub_download as d; r = os.environ['MODEL_REPO']; d(r, 'model.onnx'); d(r, 'selected_tags.csv')"

COPY --from=clip /export/clip_visual.onnx /models/clip_visual.onnx
COPY app.py clip_probe.json ./

EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s CMD curl -fsS http://127.0.0.1:5000/health || exit 1
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]
