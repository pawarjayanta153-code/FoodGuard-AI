from __future__ import annotations

import cv2
import numpy as np


SAFE_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}


def analyze_visible_cues(image_bytes: bytes, category: str = "Other") -> dict:
    array = np.frombuffer(image_bytes, dtype=np.uint8)
    image = cv2.imdecode(array, cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("The upload is not a readable JPEG, PNG or WebP image.")
    height, width = image.shape[:2]
    if width < 80 or height < 80:
        raise ValueError("Image must be at least 80 by 80 pixels for visual-cue analysis.")
    result = {
        "method": "opencv_hsv_visual_cues_v1",
        "category": category,
        "image_dimensions": {"width": int(width), "height": int(height)},
        "detected_category": None,
        "visible_cue": "not_assessed",
        "visible_cue_details": [],
        "confidence": "low",
        "disclaimer": "A photograph cannot reliably detect microbial contamination or determine whether food is safe to eat. Lighting, variety and background change pixel colors.",
    }
    normalized = (category or "").strip().lower()
    if normalized not in {"fruits", "vegetables"}:
        result["visible_cue_details"].append("No category-specific visual cue is reported for this selected category.")
        return result
    # Use a centered crop to reduce, but not eliminate, background pixels.
    crop = image[int(height * .12):int(height * .88), int(width * .12):int(width * .88)]
    hsv = cv2.cvtColor(crop, cv2.COLOR_BGR2HSV)
    hue, saturation, value = cv2.split(hsv)
    # Broad brown/orange mask is only a visible-color observation; it is not a spoilage classifier.
    brown = ((hue >= 5) & (hue <= 25) & (saturation >= 45) & (value <= 190))
    pale = ((saturation <= 28) & (value >= 150))
    brown_pct = float(np.mean(brown) * 100)
    pale_pct = float(np.mean(pale) * 100)
    if brown_pct >= 18:
        cue = "brown-toned regions visible"
    elif brown_pct >= 8:
        cue = "some brown-toned regions visible"
    else:
        cue = "no prominent brown-toned regions detected by this simple filter"
    result.update({
        "visible_cue": cue,
        "visible_cue_details": [
            f"Heuristic brown/orange pixel share in centered crop: {brown_pct:.1f}% (not calibrated).",
            f"Pale/low-saturation pixel share in centered crop: {pale_pct:.1f}% (not calibrated).",
        ],
        "confidence": "low",
        "score_is_safety_rating": False,
    })
    if normalized == "fruits":
        from .image_classifier import classify
        result["appearance"] = classify(image)
        result["visible_cue_details"].insert(0, result["appearance"])
    return result
