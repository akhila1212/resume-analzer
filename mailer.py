import os
import smtplib
from email.message import EmailMessage


def send_report(to_email: str, name: str, track: str, result: dict) -> None:
    user = os.environ.get("GMAIL_USER", "").strip()
    password = os.environ.get("GMAIL_APP_PASSWORD", "").replace(" ", "").strip()
    if not user or not password:
        raise RuntimeError("Gmail SMTP credentials are not configured")

    clean_name = " ".join(name.split())
    matched = ", ".join(result.get("matched_skills", [])) or "None identified"
    missing = ", ".join(result.get("missing_skills", [])) or "None identified"
    tips = result.get("improvement_suggestions", [])
    tips_text = "\n".join(f"- {tip}" for tip in tips) if tips else "- Keep building projects aligned with this track."

    msg = EmailMessage()
    msg["Subject"] = f"Your resume match report: {result['match_score']}/100"
    msg["From"] = user
    msg["To"] = to_email
    msg.set_content(
        f"Hi {clean_name},\n\n"
        f"Track: {track}\n"
        f"Score: {result['match_score']}/100 ({result['verdict']})\n"
        f"Matched: {matched}\n"
        f"Missing: {missing}\n\n"
        f"Summary:\n{result.get('summary', '')}\n\n"
        f"Next steps:\n{tips_text}\n\n"
        "This is a learning tool. It does not promise a job or internship."
    )

    with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=20) as smtp:
        smtp.login(user, password)
        smtp.send_message(msg)
