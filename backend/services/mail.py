from __future__ import annotations

from email.message import EmailMessage
import os
import smtplib


def _send(to_address: str, subject: str, body: str) -> bool:
    host = os.getenv("SMTP_HOST", "").strip()
    if not host:
        return False
    port = int(os.getenv("SMTP_PORT", "587"))
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = os.getenv("SMTP_FROM", "FoodGuard AI <no-reply@example.com>")
    message["To"] = to_address
    message.set_content(body)
    with smtplib.SMTP(host, port, timeout=20) as smtp:
        smtp.starttls()
        user = os.getenv("SMTP_USER", "")
        password = os.getenv("SMTP_PASSWORD", "")
        if user:
            smtp.login(user, password)
        smtp.send_message(message)
    return True


def send_reset_email(email: str, token: str) -> bool:
    base = os.getenv("FOODGUARD_PUBLIC_URL", "http://localhost:3000").rstrip("/")
    link = f"{base}/reset-password?token={token}"
    return _send(email, "Reset your FoodGuard AI password", f"Use this link to reset your password. It expires in 30 minutes.\n\n{link}\n\nIf you did not request this, ignore this message.")


def send_expiry_email(email: str, title: str, body: str) -> bool:
    return _send(email, f"FoodGuard AI reminder: {title}", f"{body}\n\nCheck the package date and storage history. A reminder is not a food-safety determination.")
