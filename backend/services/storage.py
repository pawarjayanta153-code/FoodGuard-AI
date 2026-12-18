from __future__ import annotations

from io import BytesIO
import os
import uuid

import requests
from PIL import Image, ImageOps, UnidentifiedImageError
from flask import current_app


class ImageUploadError(ValueError):
    pass


def store_food_photo(file_storage, user_id: str) -> str:
    if not file_storage or not file_storage.filename:
        raise ImageUploadError("Choose a food photograph to upload.")
    raw = file_storage.stream.read(current_app.config["MAX_CONTENT_LENGTH"] + 1)
    if len(raw) > current_app.config["MAX_CONTENT_LENGTH"]:
        raise ImageUploadError("Image exceeds the configured upload-size limit.")
    try:
        image = Image.open(BytesIO(raw))
        image_format = (image.format or "").upper()
        if image_format not in {"JPEG", "PNG", "WEBP"}:
            raise ImageUploadError("Use a JPEG, PNG or WebP food photograph.")
        image = ImageOps.exif_transpose(image).convert("RGB")
        if image.width < 80 or image.height < 80:
            raise ImageUploadError("Image must be at least 80 by 80 pixels.")
        image.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
        output = BytesIO()
        image.save(output, format="JPEG", quality=86, optimize=True, progressive=True)
        data = output.getvalue()
    except UnidentifiedImageError as exc:
        raise ImageUploadError("The uploaded file is not a readable image.") from exc
    key = f"foodguard/{user_id}/{uuid.uuid4().hex}.jpg"
    api_url = os.getenv("MANUS_API_URL", "").rstrip("/")
    api_key = os.getenv("MANUS_API_KEY", "")
    if api_url and api_key:
        try:
            response = requests.get(
                f"{api_url}/v1/storage/presign/put",
                params={"path": key},
                headers={"Authorization": f"Bearer {api_key}"},
                timeout=20,
            )
            response.raise_for_status()
            upload_url = response.json().get("url")
            if not upload_url:
                raise ImageUploadError("Managed storage did not return an upload URL.")
            uploaded = requests.put(upload_url, data=data, headers={"Content-Type": "image/jpeg"}, timeout=40)
            uploaded.raise_for_status()
            return f"/manus-storage/{key}"
        except requests.RequestException as exc:
            raise ImageUploadError("Food photo could not be saved to managed storage. Try again later.") from exc
    if current_app.config["LOCAL_UPLOADS"]:
        directory = current_app.config["UPLOAD_DIR"]
        directory.mkdir(parents=True, exist_ok=True)
        filename = f"{uuid.uuid4().hex}.jpg"
        (directory / filename).write_bytes(data)
        return f"/uploads/{filename}"
    raise ImageUploadError("Image storage is not configured. Configure managed storage or enable local uploads.")
