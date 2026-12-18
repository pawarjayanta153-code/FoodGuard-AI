"""Experimental appearance classifier. No safety or date decisions."""
from functools import lru_cache
from pathlib import Path
import cv2
import numpy as np

MODEL = Path(__file__).parent / "models" / "fruit.npz"


def features(bgr):
    img = cv2.resize(bgr, (96,96), interpolation=cv2.INTER_AREA)
    out = []
    for patch in (img, img[18:-18,18:-18]):
        hsv = cv2.cvtColor(patch, cv2.COLOR_BGR2HSV)
        lab = cv2.cvtColor(patch, cv2.COLOR_BGR2LAB)
        for array in (hsv, lab):
            for channel in cv2.split(array):
                hist = cv2.calcHist([channel],[0],None,[16],[0,256]).ravel()
                out.extend(hist / channel.size)
                out.extend((channel.mean(), channel.std()))
        gray = lab[:,:,0]
        for scale in (1,3,7):
            smoothed = cv2.GaussianBlur(gray,(scale,scale),0)
            edges = cv2.Laplacian(smoothed,cv2.CV_32F)
            out.extend((edges.std(),np.mean(abs(edges))))
    return np.array(out, dtype=np.float32)


@lru_cache(maxsize=1)
def weights():
    with np.load(MODEL, allow_pickle=False) as data:
        return dict(data)


def classify(image):
    if not MODEL.exists() or image.std(axis=(0,1)).max() < 8:
        return "Not enough detail or model unavailable."
    w = weights()
    x = features(image)
    votes = []
    for root in w['roots']:
        i = root
        while w['left'][i] != -1:
            i = w['left'][i] if x[w['col'][i]] <= w['threshold'][i] else w['right'][i]
        votes.append(w['prob'][i])
    scores = np.mean(votes,axis=0)
    types = scores.reshape(-1,2).sum(axis=1)
    fruit = str(w['names'][types.argmax()]) if types.max() >= .52 else "uncertain fruit"
    rotten = scores[1::2].sum()
    cue = "rot-like" if rotten >= .72 else "fresh-like" if rotten <= .28 else "uncertain"
    return f"Experimental appearance match: {fruit} · {cue}. Cannot distinguish overripe from rotten reliably. Never use this to decide whether to eat food."
