"""SMTP TLS email delivery for researcher verification codes. Never logs codes or passwords."""
from email.message import EmailMessage
import smtplib
import ssl
from backend.config import get_smtp_settings


def send_researcher_otp_email(to_email: str, code: str) -> None:
    cfg = get_smtp_settings()
    host = str(cfg["host"])
    port = int(cfg["port"])
    user = str(cfg["user"])
    password = str(cfg["password"])
    sender = str(cfg["sender"])
    use_tls = bool(cfg["use_tls"])

    if not host or not sender:
        raise RuntimeError("SMTP_HOST and SMTP_FROM/SMTP_USER must be configured in .env")

    msg = EmailMessage()
    msg["Subject"] = "NeuroTrace researcher verification code"
    msg["From"] = sender
    msg["To"] = to_email
    msg.set_content(
        f"Your NeuroTrace researcher verification code is: {code}\n\n"
        "This code expires in 10 minutes and can only be used once.\n"
        "If you did not request this code, you can ignore this email."
    )

    context = ssl.create_default_context()
    if port == 465:
        with smtplib.SMTP_SSL(host, port, timeout=15, context=context) as server:
            if user and password:
                server.login(user, password)
            server.send_message(msg)
    else:
        with smtplib.SMTP(host, port, timeout=15) as server:
            server.ehlo()
            if use_tls:
                server.starttls(context=context)
                server.ehlo()
            if user and password:
                server.login(user, password)
            server.send_message(msg)
