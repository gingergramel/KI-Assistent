import os
from datetime import datetime, timedelta, timezone

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

CREDENTIALS_FILE = os.path.join(BASE_DIR, "credentials.json")
TOKEN_FILE = os.path.join(BASE_DIR, "token.json")

SCOPES = [
    "https://www.googleapis.com/auth/calendar.readonly",
    "https://www.googleapis.com/auth/calendar.events",
    "https://www.googleapis.com/auth/gmail.readonly",
    # Zum Antworten auf Mails. Nach dem Hinzufügen einmal token.json löschen und neu anmelden!
    "https://www.googleapis.com/auth/gmail.send",
]
def get_gmail_service():
    creds = None

    if os.path.exists(TOKEN_FILE):
        creds = Credentials.from_authorized_user_file(
            TOKEN_FILE,
            SCOPES
        )

    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
        else:
            flow = InstalledAppFlow.from_client_secrets_file(
                CREDENTIALS_FILE,
                SCOPES
            )

            creds = flow.run_local_server(port=0)

        with open(TOKEN_FILE, "w") as token:
            token.write(creds.to_json())

    return build(
        "gmail",
        "v1",
        credentials=creds
    )
def get_inbox_mails(max_results=100, tage=None):
    service = get_gmail_service()

    parameter = {
        "userId": "me",
        "labelIds": ["INBOX"],
        "maxResults": max_results
    }

    # Nur filtern, wenn wirklich ein Zeitraum angegeben wurde
    if tage is not None and tage > 0:
        startdatum = datetime.now(timezone.utc) - timedelta(days=tage)

        parameter["q"] = (
            f"after:{startdatum.strftime('%Y/%m/%d')}"
        )

    result = service.users().messages().list(
        **parameter
    ).execute()

    messages = result.get("messages", [])

    mails = []

    for message in messages:
        msg = service.users().messages().get(
            userId="me",
            id=message["id"],
            format="metadata",
            metadataHeaders=[
                "From",
                "Subject",
                "Date"
            ]
        ).execute()

        headers = msg.get("payload", {}).get("headers", [])

        mail = {
            "id": msg.get("id", ""),
            "from": "",
            "subject": "(Kein Betreff)",
            "date": "",
            "snippet": msg.get("snippet", "")
        }

        for header in headers:
            name = header.get("name")
            value = header.get("value", "")

            if name == "From":
                mail["from"] = value

            elif name == "Subject":
                mail["subject"] = value

            elif name == "Date":
                mail["date"] = value

        mails.append(mail)

    return mails

# ---------------------------------------------------------
# EINZELNE MAIL LESEN UND DARAUF ANTWORTEN
# ---------------------------------------------------------

import base64
import html
import re
from email.message import EmailMessage
from email.utils import parseaddr


def _dekodiere(daten: str) -> str:
    """Gmail liefert den Inhalt base64url-kodiert."""
    if not daten:
        return ""
    return base64.urlsafe_b64decode(daten + "==").decode("utf-8", errors="replace")


def _html_zu_text(text: str) -> str:
    """Macht aus einer HTML-Mail lesbaren Text."""
    text = re.sub(r"(?is)<(script|style).*?</\1>", " ", text)
    text = re.sub(r"(?i)<br\s*/?>|</p>|</div>|</li>", "\n", text)
    text = re.sub(r"<[^>]+>", " ", text)
    return html.unescape(text)


def _finde_text(payload: dict, mime_typ: str) -> str:
    """Sucht in einer (verschachtelten) Mail den ersten Teil mit dem gewünschten Typ."""
    if payload.get("mimeType") == mime_typ and payload.get("body", {}).get("data"):
        return _dekodiere(payload["body"]["data"])

    for teil in payload.get("parts", []) or []:
        gefunden = _finde_text(teil, mime_typ)
        if gefunden:
            return gefunden

    return ""


def _aufraeumen(text: str) -> str:
    """Entfernt zitierte alte Nachrichten und überflüssige Leerzeilen."""
    zeilen = []

    for zeile in text.splitlines():
        sauber = zeile.strip()

        # Ab hier beginnt meistens die zitierte ältere Mail
        if re.match(r"^(Am .+ schrieb .+:|On .+ wrote:)$", sauber):
            break
        if sauber.startswith(">"):
            continue

        zeilen.append(sauber)

    text = "\n".join(zeilen)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def get_mail_details(mail_id: str) -> dict:
    """Holt eine einzelne Mail mit vollem Text und allem, was man zum Antworten braucht."""
    service = get_gmail_service()

    msg = service.users().messages().get(
        userId="me",
        id=mail_id,
        format="full"
    ).execute()

    payload = msg.get("payload", {})
    header = {
        h.get("name", "").lower(): h.get("value", "")
        for h in payload.get("headers", [])
    }

    text = _finde_text(payload, "text/plain")
    if not text:
        text = _html_zu_text(_finde_text(payload, "text/html"))
    if not text:
        text = msg.get("snippet", "")

    text = _aufraeumen(text)

    # Sehr lange Mails kürzen, damit Vorlesen und Gemini nicht ewig brauchen
    if len(text) > 4000:
        text = text[:4000] + " …"

    return {
        "id": msg.get("id", ""),
        "thread_id": msg.get("threadId", ""),
        "absender": header.get("from", ""),
        "antwort_an": header.get("reply-to") or header.get("from", ""),
        "betreff": header.get("subject", "") or "(Kein Betreff)",
        "datum": header.get("date", ""),
        "message_id": header.get("message-id", ""),
        "references": header.get("references", ""),
        "text": text,
    }


def absender_name(absender: str) -> str:
    """'Max Muster <max@web.de>' -> 'Max Muster' (oder die Adresse, wenn kein Name dabei ist)."""
    name, adresse = parseaddr(absender)
    return name or adresse or absender


def sende_antwort(mail: dict, text: str) -> dict:
    """Schickt eine Antwort auf die Mail – im selben Gesprächsverlauf (Thread) wie das Original."""
    service = get_gmail_service()

    betreff = mail.get("betreff", "")
    if not betreff.lower().startswith("re:"):
        betreff = "Re: " + betreff

    nachricht = EmailMessage()
    nachricht["To"] = mail["antwort_an"]
    nachricht["Subject"] = betreff

    # Damit Gmail und andere Programme die Antwort der Original-Mail zuordnen
    if mail.get("message_id"):
        nachricht["In-Reply-To"] = mail["message_id"]
        nachricht["References"] = (
            (mail.get("references", "") + " " + mail["message_id"]).strip()
        )

    nachricht.set_content(text)

    roh = base64.urlsafe_b64encode(nachricht.as_bytes()).decode()

    body = {"raw": roh}
    if mail.get("thread_id"):
        body["threadId"] = mail["thread_id"]

    return service.users().messages().send(userId="me", body=body).execute()