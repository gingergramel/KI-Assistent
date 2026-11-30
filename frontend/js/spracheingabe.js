(function () {
  const mikrofon = document.getElementById("mikrofon-btn");
  const status = document.getElementById("mikrofon-status");
  const eingabe = document.getElementById("chat-eingabe");
  const Spracherkennung = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!Spracherkennung) {
    mikrofon.disabled = true;
    status.textContent = "Dieser Browser unterstützt keine Spracherkennung.";
    return;
  }

  const freigabeFehlt = "Mikrofonzugriff fehlt. Erlaube ihn in den Website-Einstellungen deines Browsers.";
  const fehlermeldungen = {
    "not-allowed": freigabeFehlt,
    "service-not-allowed": "Der Browser hat die Spracherkennung blockiert. Prüfe die Mikrofonfreigabe.",
    "audio-capture": "Kein Mikrofon verfügbar. Prüfe, ob dein Mikrofon angeschlossen ist.",
    "no-speech": "Es wurde keine Sprache erkannt. Versuche es erneut.",
    "language-not-supported": "Dieser Browser unterstützt keine Spracherkennung für Deutsch.",
    network: "Der Spracherkennungsdienst ist nicht erreichbar. Prüfe deine Internetverbindung."
  };

  mikrofon.addEventListener("click", () => {
    const erkennung = new Spracherkennung();
    erkennung.lang = "de-DE";
    erkennung.continuous = false;
    erkennung.interimResults = false;

    erkennung.onstart = () => {
      status.textContent = "Spracherkennung läuft. Sprich jetzt.";
    };

    erkennung.onresult = (ereignis) => {
      const text = ereignis.results[ereignis.resultIndex][0].transcript.trim();
      if (text) {
        eingabe.value = [eingabe.value.trimEnd(), text].filter(Boolean).join(" ");
      }
    };

    erkennung.onend = () => {
      mikrofon.disabled = false;
      status.textContent = "";
    };

    erkennung.onerror = (ereignis) => {
      erkennung.onend = null;
      mikrofon.disabled = false;
      status.textContent = fehlermeldungen[ereignis.error] || "Die Spracherkennung wurde unterbrochen. Versuche es erneut.";
    };

    mikrofon.disabled = true;
    status.textContent = "Spracherkennung wird gestartet …";
    try {
      erkennung.start();
    } catch (fehler) {
      mikrofon.disabled = false;
      status.textContent = fehler.name === "NotAllowedError" || fehler.name === "SecurityError"
        ? freigabeFehlt
        : "Die Spracherkennung konnte nicht gestartet werden. Versuche es erneut.";
    }
  });
})();
