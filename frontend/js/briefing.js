// KA-24: Briefing-Auslöser im Chat
// Startet das Morgen-Briefing per Button im Chat-Kopf oder wenn man "Guten Morgen" / "Briefing" schreibt.

const BRIEFING_URL = "http://127.0.0.1:8000/briefing";

// Erkennt, ob eine Chatnachricht das Briefing auslösen soll.
// Absichtlich streng: "Guten Morgen, trag mir morgen um 10 einen Termin ein" soll NICHT auslösen.
function istBriefingBefehl(text) {
  const t = text
    .toLowerCase()
    .replace(/[!.,?]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Nur die Begrüßung, optional mit Anrede ("guten morgen", "guten morgen jarvis", "morgen")
  // "morgen" allein ja, aber nicht "morgen zahnarzt" – das ist eher eine Terminfrage
  if (t === "morgen" || /^guten morgen( \S+)?$/.test(t)) return true;

  // Alles, was ausdrücklich nach dem Briefing fragt
  if (/\b(morgen-?)?briefing\b/.test(t)) return true;
  if (/^was steht heute an$/.test(t)) return true;
  if (/^(tagesüberblick|tagesueberblick)$/.test(t)) return true;

  return false;
}

async function starteBriefing(ausloeserText) {
  // Gleiche Sperre wie beim normalen Chat, damit nicht zwei Anfragen gleichzeitig laufen
  if (chatWartetAufAntwort) return;

  const fenster = document.getElementById("chat-section");
  const toggle = document.getElementById("chat-toggle");
  const sendenBtn = document.getElementById("chat-senden-btn");
  const briefingBtn = document.getElementById("chat-briefing-btn");

  // Chat öffnen, falls er zu ist (z. B. wenn das Briefing später automatisch startet)
  if (fenster.hidden) {
    fenster.hidden = false;
    toggle.textContent = "✕";
    toggle.title = "Chat schließen";
  }

  fuegeChatNachrichtHinzu(ausloeserText || "☀️ Briefing", "nutzer");

  chatWartetAufAntwort = true;
  sendenBtn.disabled = true;
  briefingBtn.disabled = true;

  const antwortFeld = fuegeChatNachrichtHinzu("Ich stelle dein Briefing zusammen …", "assistent");
  antwortFeld.classList.add("briefing");

  try {
    const response = await fetch(BRIEFING_URL);

    if (!response.ok) {
      let grund = "";
      try {
        grund = (await response.json()).detail || "";
      } catch (e) {
        // Antwort war kein JSON
      }
      antwortFeld.textContent = "Das Briefing hat nicht geklappt (Status " + response.status + "). " + grund;
    } else {
      const daten = await response.json();
      antwortFeld.textContent = daten.briefing;

      if (daten.nicht_verfuegbar && daten.nicht_verfuegbar.length > 0) {
        const hinweis = document.createElement("div");
        hinweis.classList.add("briefing-hinweis");
        hinweis.textContent = "Nicht verfügbar: " + daten.nicht_verfuegbar.join(", ");
        antwortFeld.appendChild(hinweis);
      }

      // Für KA-23 (Text-to-Speech): wer das Briefing vorlesen will, hört auf dieses Event.
      // Beispiel: document.addEventListener("briefing-fertig", (e) => vorlesen(e.detail.text));
      document.dispatchEvent(new CustomEvent("briefing-fertig", { detail: { text: daten.briefing } }));
    }
  } catch (fehler) {
    console.error(fehler);
    antwortFeld.textContent = "Das Backend ist nicht erreichbar. Läuft es auf Port 8000?";
  }

  chatWartetAufAntwort = false;
  sendenBtn.disabled = false;
  briefingBtn.disabled = false;
  const verlauf = document.getElementById("chat-verlauf");
  verlauf.scrollTop = verlauf.scrollHeight;
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("chat-briefing-btn").addEventListener("click", () => starteBriefing());
});
