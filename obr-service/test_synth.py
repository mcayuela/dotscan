import json
import random
from pathlib import Path

from train import synth


def test_class_index_covers_all_masks():
    idx = synth.build_class_index()
    assert sorted(idx) == list(range(64)) and sorted(idx.values()) == list(range(64))


def test_make_image_labels_are_valid_yolo():
    corpus = json.load(open(Path(synth.__file__).parent / "corpus.json", encoding="utf8"))
    img, labels = synth.make_image(corpus, random.Random(1), 768, 1024, synth.build_class_index())
    assert img.shape == (1024, 768, 3) and labels
    for l in labels:
        c, x, y, w, h = l.split()
        assert 1 <= int(c) <= 63 and all(0 <= float(v) <= 1 for v in (x, y, w, h))
