"""Export CLIP's image encoder to ONNX for the suggestive-art score.

Run at image build time (see the Dockerfile's clip stage), so the service
itself only needs onnxruntime:

    python export_clip.py /out/clip_visual.onnx

The model is open_clip ViT-B-16 trained on LAION-2B. app.py turns its image
embedding into a 0–1 "suggestive" score with the small linear probe in
clip_probe.json.
"""

import sys

import open_clip
import torch

MODEL = "ViT-B-16"
PRETRAINED = "laion2b_s34b_b88k"


class Visual(torch.nn.Module):
    def __init__(self, model):
        super().__init__()
        self.model = model

    def forward(self, pixels):
        embedding = self.model.encode_image(pixels)
        return embedding / embedding.norm(dim=-1, keepdim=True)


def main(out: str):
    model, _, _ = open_clip.create_model_and_transforms(MODEL, pretrained=PRETRAINED)
    model.eval()
    dummy = torch.zeros(1, 3, 224, 224)
    torch.onnx.export(
        Visual(model),
        dummy,
        out,
        input_names=["pixels"],
        output_names=["embedding"],
        dynamic_axes={"pixels": {0: "batch"}, "embedding": {0: "batch"}},
        opset_version=17,
        dynamo=False,
    )
    print(f"wrote {out}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "clip_visual.onnx")
