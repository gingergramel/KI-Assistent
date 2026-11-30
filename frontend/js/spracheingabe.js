// KA-22: Speech-to-Text mit der Web Speech API (Mikrofon-Button im Chat)
// Klick auf 🎤 -> sprechen -> der Text landet im Eingabefeld und wird automatisch abgeschickt.
// "Guten Morgen" ins Mikro startet damit auch direkt das Briefing.
//
// Läuft komplett im Browser, kein Backend nötig.
// Funktioniert in Chrome und Edge, NICHT in Firefox.
// Am Handy braucht das Mikrofon HTTPS (über localhost am Laptop geht es auch ohne).

const SPRACHE_EINGABE = "de-AT";

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let erkennung = null;
let hoertZu = false;

function setzeMikrofonStatus(aktiv) {
  hoertZu = aktiv;
  const btn = document.getElementById("mikrofon-btn");
  const eingabe = document.getElementById("chat-eingabe");
  btn.classList.toggle("hoert-zu", aktiv);
  btn.title = aktiv ? "Ich höre zu … (klicken zum Stoppen)" : "Spracheingabe starten";
  eingabe.placeholder = aktiv ? "Ich höre zu …" : "Frag den Assistenten...";
}

function zeigeSprachFehler(text) {
  fuegeChatNachrichtHinzu(text, "assistent");
}

function starteSpracheingabe() {
  if (!SpeechRecognition) return;

  // Nochmal klicken = aufhören zuzuhören
  if (hoertZu && erkennung) {
    erkennung.stop();
    return;
  }

  // Nicht dazwischenreden, solange noch auf eine Antwort gewartet wird
  if (chatWartetAufAntwort) return;

  // Falls der Assistent gerade etwas vorliest (KA-23): stoppen, damit er sich nicht selbst hört
  if ("speechSynthesis" in window) speechSynthesis.cancel();

  const eingabe = document.getElementById("chat-eingabe");

  erkennung = new SpeechRecognition();
  erkennung.lang = SPRACHE_EINGABE;
  erkennung.interimResults = true; // Zwischenergebnisse live ins Eingabefeld schreiben
  erkennung.maxAlternatives = 1;

  let endgueltigerText = "";

  erkennung.onstart = () => setzeMikrofonStatus(true);

  erkennung.onresult = (event) => {
    let zwischenText = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const ergebnis = event.results[i];
      if (ergebnis.isFinal) {
        endgueltigerText += ergebnis[0].transcript;
      } else {
        zwischenText += ergebnis[0].transcript;
      }
    }
    eingabe.value = (endgueltigerText + zwischenText).trim();
  };

  erkennung.onerror = (event) => {
    if (event.error === "not-allowed" || event.error === "service-not-allowed") {
      zeigeSprachFehler("Ich darf das Mikrofon nicht benutzen. Erlaube den Zugriff über das Schloss-Symbol links in der Adresszeile.");
    } else if (event.error === "no-speech") {
      zeigeSprachFehler("Ich habe nichts gehört. Klick nochmal auf 🎤 und sprich etwas lauter.");
    } else if (event.error === "audio-capture") {
      zeigeSprachFehler("Es wurde kein Mikrofon gefunden.");
    } else if (event.error === "language-not-supported") {
      zeigeSprachFehler("Dieser Browser unterstützt keine Spracherkennung für Deutsch.");
    } else if (event.error === "network") {
      zeigeSprachFehler("Die Spracherkennung braucht eine Internetverbindung.");
    } else if (event.error !== "aborted") {
      zeigeSprachFehler("Die Spracheingabe hat nicht geklappt (" + event.error + ").");
    }
  };

  erkennung.onend = () => {
    setzeMikrofonStatus(false);

    // Gesprochenen Text automatisch abschicken
    if (eingabe.value.trim()) {
      sendeChatNachricht();
    }
  };

  eingabe.value = "";
  try {
    erkennung.start();
  } catch (fehler) {
    // z. B. wenn der Browser den Start blockiert
    setzeMikrofonStatus(false);
    zeigeSprachFehler("Die Spracheingabe konnte nicht gestartet werden. Versuch es nochmal.");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const mikrofonBtn = document.getElementById("mikrofon-btn");

  if (SpeechRecognition) {
    mikrofonBtn.title = "Spracheingabe starten";
    mikrofonBtn.addEventListener("click", starteSpracheingabe);
  } else {
    mikrofonBtn.disabled = true;
    mikrofonBtn.title = "Spracheingabe geht in diesem Browser nicht – bitte Chrome oder Edge verwenden.";
  }
});