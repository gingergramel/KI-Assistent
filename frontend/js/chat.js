const CHAT_URL = "http://127.0.0.1:8000/chat";
const MAIL_AUSWAHL_URL = "http://127.0.0.1:8000/chat/mail-auswaehlen";

// Eine Sitzungs-ID pro Seitenaufruf, damit Gemini sich an das Gespräch erinnert
const chatSessionId = Date.now() + "-" + Math.random().toString(36).slice(2);

let chatWartetAufAntwort = false;
const vorlesenToggle = document.getElementById("chat-vorlesen-toggle");
const vorlesenVerfuegbar = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

// Vorlesen ist von Anfang an eingeschaltet (sofern der Browser es kann)
let chatVorlesenAktiv = vorlesenVerfuegbar;

function zeigeVorlesenStatus() {
  vorlesenToggle.setAttribute("aria-pressed", String(chatVorlesenAktiv));
  vorlesenToggle.textContent = chatVorlesenAktiv ? "🔊 Vorlesen: Ein" : "🔇 Vorlesen: Aus";
}

if (vorlesenVerfuegbar) {
  zeigeVorlesenStatus();

  vorlesenToggle.addEventListener("click", () => {
    chatVorlesenAktiv = !chatVorlesenAktiv;
    zeigeVorlesenStatus();

    if (!chatVorlesenAktiv) {
      window.speechSynthesis.cancel();
    }
  });
} else {
  vorlesenToggle.disabled = true;
  vorlesenToggle.title = "Vorlesen wird von diesem Browser nicht unterstützt";
}

// Sucht eine deutsche Stimme. Ohne passende Stimme liest Chrome manchmal gar nichts
// oder mit englischer Aussprache vor.
function findeDeutscheStimme() {
  const stimmen = window.speechSynthesis.getVoices();
  return (
    stimmen.find((s) => s.lang === "de-AT") ||
    stimmen.find((s) => s.lang === "de-DE") ||
    stimmen.find((s) => s.lang.startsWith("de")) ||
    null
  );
}

if (vorlesenVerfuegbar) {
  // Chrome lädt die Stimmen erst nach einer Weile – so sind sie bereit, wenn sie gebraucht werden
  window.speechSynthesis.getVoices();
  window.speechSynthesis.addEventListener("voiceschanged", () => window.speechSynthesis.getVoices());
}

function liesAntwortVor(text) {
  const antwort = (text || "").trim();
  if (!antwort) return;

  window.speechSynthesis.cancel();

  const stimme = findeDeutscheStimme();

  // Lange Texte (z. B. ganze E-Mails) in Sätze aufteilen:
  // Chrome bricht sonst bei langen Texten nach ca. 15 Sekunden einfach ab
  const saetze = antwort.match(/[^.!?\n]+[.!?]*/g) || [antwort];

  // Chrome-Bug: direkt nach cancel() wird speak() manchmal verschluckt,
  // deshalb ganz kurz warten
  setTimeout(() => {
    saetze.forEach((satz) => {
      if (!satz.trim()) return;
      const gesprochen = new SpeechSynthesisUtterance(satz.trim());
      gesprochen.lang = "de-DE";
      if (stimme) gesprochen.voice = stimme;
      window.speechSynthesis.speak(gesprochen);
    });
  }, 100);
}

// KA-24 + KA-23: auch das Morgen-Briefing vorlesen, wenn Vorlesen eingeschaltet ist
document.addEventListener("briefing-fertig", (e) => {
  if (chatVorlesenAktiv && vorlesenVerfuegbar) {
    liesAntwortVor(e.detail.text);
  }
});

function fuegeChatNachrichtHinzu(text, absender) {
  const verlauf = document.getElementById("chat-verlauf");
  const nachricht = document.createElement("div");
  nachricht.classList.add("chat-nachricht", absender);
  nachricht.textContent = text;
  verlauf.appendChild(nachricht);
  verlauf.scrollTop = verlauf.scrollHeight;
  return nachricht;
}

// Zeigt Mails schöner an (eine Box pro Mail statt reinem Text)
function zeigeMailsImChat(container, mails) {
  container.textContent = "";

  const titel = document.createElement("div");
  titel.classList.add("chat-mail-ueberschrift");
  titel.textContent = "Hier sind deine E-Mails (klick auf eine, um sie vorzulesen und zu beantworten):";
  container.appendChild(titel);

  mails.forEach((mail) => {
    const box = document.createElement("div");
    box.classList.add("chat-mail-box");

    // Klick auf die Mail: vorlesen und Antworten starten
    if (mail.id) {
      box.classList.add("anklickbar");
      box.title = "Mail vorlesen und beantworten";
      box.tabIndex = 0;
      box.addEventListener("click", () => oeffneMailImChat(mail));
      box.addEventListener("keydown", (e) => {
        if (e.key === "Enter") oeffneMailImChat(mail);
      });
    }

    const absender = document.createElement("div");
    absender.classList.add("chat-mail-from");
    absender.textContent = mail.absender || "";

    const betreff = document.createElement("div");
    betreff.classList.add("chat-mail-subject");
    betreff.textContent = mail.betreff || "(Kein Betreff)";

    const datum = document.createElement("div");
    datum.classList.add("chat-mail-date");
    datum.textContent = mail.datum || "";

    const vorschau = document.createElement("div");
    vorschau.classList.add("chat-mail-snippet");
    vorschau.textContent = mail.vorschau || "";

    box.appendChild(absender);
    box.appendChild(betreff);
    box.appendChild(datum);
    box.appendChild(vorschau);

    container.appendChild(box);
  });
}

// Holt die ganze Mail vom Backend, zeigt sie im Chat und liest sie vor.
// Danach läuft das Antworten ganz normal über den Chat (schreiben oder sprechen).
async function oeffneMailImChat(mail) {
  if (chatWartetAufAntwort) return;

  const sendenBtn = document.getElementById("chat-senden-btn");
  const eingabeFeld = document.getElementById("chat-eingabe");

  fuegeChatNachrichtHinzu("Mail öffnen: " + (mail.betreff || "(Kein Betreff)"), "nutzer");

  chatWartetAufAntwort = true;
  sendenBtn.disabled = true;

  const antwortFeld = fuegeChatNachrichtHinzu("…", "assistent");

  try {
    const response = await fetch(MAIL_AUSWAHL_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mail_id: mail.id, session_id: chatSessionId })
    });

    if (!response.ok) {
      let grund = "";
      try {
        grund = (await response.json()).detail || "";
      } catch (e) {
        // Antwort war kein JSON
      }
      antwortFeld.textContent = "Die Mail konnte nicht geöffnet werden. " + grund;
    } else {
      const daten = await response.json();
      antwortFeld.textContent = daten.antwort;

      if (chatVorlesenAktiv && vorlesenVerfuegbar) {
        liesAntwortVor(daten.antwort);
      }
    }
  } catch (fehler) {
    console.error(fehler);
    antwortFeld.textContent = "Das Backend ist nicht erreichbar. Läuft es auf Port 8000?";
  }

  chatWartetAufAntwort = false;
  sendenBtn.disabled = false;
  document.getElementById("chat-verlauf").scrollTop = document.getElementById("chat-verlauf").scrollHeight;
  eingabeFeld.focus();
}

async function sendeChatNachricht() {
  if (chatWartetAufAntwort) return;

  const eingabeFeld = document.getElementById("chat-eingabe");
  const sendenBtn = document.getElementById("chat-senden-btn");
  const verlauf = document.getElementById("chat-verlauf");

  const text = eingabeFeld.value.trim();
  if (!text) return;

  // KA-24: "Guten Morgen" / "Briefing" startet das Briefing statt einer normalen Chat-Anfrage
  if (istBriefingBefehl(text)) {
    eingabeFeld.value = "";
    starteBriefing(text);
    return;
  }

  fuegeChatNachrichtHinzu(text, "nutzer");
  eingabeFeld.value = "";

  chatWartetAufAntwort = true;
  sendenBtn.disabled = true;

  const antwortFeld = fuegeChatNachrichtHinzu("…", "assistent");

  try {
    const response = await fetch(CHAT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nachricht: text, session_id: chatSessionId })
    });

    if (!response.ok) {
      // Das Backend läuft, hat aber einen Fehler gemeldet (z. B. Gemini hat abgelehnt)
      let grund = "";
      try {
        const fehlerDaten = await response.json();
        grund = fehlerDaten.detail || "";
      } catch (e) {
        // Antwort war kein JSON
      }

      if (grund.includes("429") || grund.includes("RESOURCE_EXHAUSTED")) {
        antwortFeld.textContent = "Das Gemini-Kontingent ist gerade aufgebraucht. Bitte warte ein paar Minuten.";
      } else if (grund.includes("503") || grund.includes("UNAVAILABLE") || grund.includes("high demand")) {
        // Google ist überlastet – kein Fehler bei uns, einfach später nochmal versuchen
        antwortFeld.textContent = "Gemini ist gerade überlastet. Probier es in einer Minute nochmal.";
      } else {
        antwortFeld.textContent = "Fehler im Backend (Status " + response.status + "): " + grund;
      }
    } else {
      const daten = await response.json();

      console.log("CHAT DATEN:", daten);
      console.log("MAILS:", daten.mails);

      if (daten.mails && daten.mails.length > 0) {
        zeigeMailsImChat(antwortFeld, daten.mails);

        if (chatVorlesenAktiv && vorlesenVerfuegbar) {
          const mailText = daten.mails.map((mail) => {
            const absender = mail.absender?.trim() || "Unbekannt";
            const betreff = mail.betreff?.trim() || "Ohne Betreff";
            return `Absender: ${absender}. Betreff: ${betreff}.`;
          }).join(" ");

          liesAntwortVor(mailText);
        }
      } else {
        antwortFeld.textContent = daten.antwort;
        if (chatVorlesenAktiv && vorlesenVerfuegbar) {
          liesAntwortVor(daten.antwort);
        }
      }

      // Wurde ein Termin angelegt, die Terminliste und die Monatsansicht neu laden
      if (daten.kalender_geaendert) {
        document.getElementById("calendarButton").click();
      }
    }
  } catch (fehler) {
    // Die Anfrage kam gar nicht beim Backend an
    console.error(fehler);
    antwortFeld.textContent = "Das Backend ist nicht erreichbar. Läuft es auf Port 8000?";
  }

  chatWartetAufAntwort = false;
  sendenBtn.disabled = false;
  verlauf.scrollTop = verlauf.scrollHeight;
  eingabeFeld.focus();
}