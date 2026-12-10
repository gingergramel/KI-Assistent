// =========================================================
// HUD: Sci-Fi-Kopfzeile mit animiertem Kern, Uhr und Start-Sequenz
//
// Der Kern zeigt, was der Assistent gerade macht:
//   BEREIT       – wartet (ruhig, cyan)
//   ICH HÖRE ZU  – Mikrofon ist an (grün, pulsiert)
//   VERARBEITE   – wartet auf Gemini (orange, dreht schnell)
//   SPRECHE      – liest gerade vor (hellblau, Wellen am Rand)
//
// Klick auf den Kern: Chat öffnen und Spracheingabe starten.
// Beim Öffnen sieht man nur die große Startansicht. Klick auf ein
// Modul-Symbol (Kalender, Wetter, News, Mail) führt zu den Panels,
// Klick auf den Titel „KI-Assistent“ wieder zurück.
// Muss NACH chat.js und spracheingabe.js geladen werden.
// =========================================================

(function () {
  const WOCHENTAGE = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
  const MONATE = ["Jänner", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

  const wenigBewegung = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Farben je Zustand (RGB)
  const FARBEN = {
    bereit:  [0, 229, 255],
    hoert:   [109, 255, 176],
    denkt:   [255, 181, 71],
    spricht: [125, 243, 255]
  };

  const STATUS_TEXT = {
    bereit:  "Bereit",
    hoert:   "Ich höre zu",
    denkt:   "Verarbeite …",
    spricht: "Spreche"
  };

  // Die vier Module mit Linien-Symbolen (SVG) und dem Panel, zu dem sie springen
  const SVG = (inhalt) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${inhalt}</svg>`;

  const MODULE = [
    {
      name: "Kalender",
      ziel: ".calendar-card",
      symbol: SVG('<rect x="3.5" y="5" width="17" height="15" rx="1.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4M8 13h2M12 13h2M16 13h1M8 16.5h2M12 16.5h2"/>')
    },
    {
      name: "Wetter",
      ziel: "#briefing-section",
      symbol: SVG('<path d="M7 18h10.5a3.5 3.5 0 0 0 .3-7A5.5 5.5 0 0 0 7.2 9.6 4.2 4.2 0 0 0 7 18z"/><path d="M5 4.5l.8 1.2M10 2.5v1.5M2.5 8.5l1.3.5"/>')
    },
    {
      name: "News",
      ziel: "#news-section",
      symbol: SVG('<path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v8a2 2 0 0 1-2 2h-1M7 8.5h7M7 12h7M7 15.5h4"/>')
    },
    {
      name: "Mail",
      ziel: ".mail-section",
      symbol: SVG('<rect x="3" y="5.5" width="18" height="13" rx="1.5"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/>')
    }
  ];

  // ---------------------------------------------------------
  // Kopfzeile aufbauen (ersetzt den alten <header>)
  // ---------------------------------------------------------
  function baueKopfzeile() {
    const kopf = document.createElement("header");
    kopf.id = "hud-kopf";
    kopf.innerHTML = `
      <div class="hud-links">
        <h1 class="hud-titel">KI-Assistent</h1>
        <div class="hud-untertitel" id="hud-untertitel"></div>
      </div>

      <div class="hud-kern">
        <canvas id="hud-kern-canvas" tabindex="0" role="button"
                aria-label="Assistent ansprechen" title="Klicken und sprechen"></canvas>
        <div class="hud-status" id="hud-status" aria-live="polite">Bereit</div>
      </div>

      <div class="hud-rechts">
        <div class="hud-uhr" id="hud-uhr">--:--:--</div>
        <div class="hud-datum" id="hud-datum"></div>
      </div>

      <nav class="hud-systeme" aria-label="Module">
        ${MODULE.map((m) => `
          <button type="button" class="hud-modul" data-ziel="${m.ziel}" title="${m.name} öffnen">
            <span class="hud-modul-name">${m.name}</span>
            <span class="hud-modul-symbol" aria-hidden="true">${m.symbol}</span>
          </button>
        `).join("")}
      </nav>

      <div class="hud-start-hinweis">Modul wählen oder auf den Kern klicken und sprechen</div>
    `;

    const alterKopf = document.querySelector("body > header");
    if (alterKopf) {
      alterKopf.replaceWith(kopf);
    } else {
      document.body.prepend(kopf);
    }
  }

  // ---------------------------------------------------------
  // Uhr und Datum
  // ---------------------------------------------------------
  function aktualisiereUhr() {
    const jetzt = new Date();
    const zweistellig = (n) => String(n).padStart(2, "0");

    document.getElementById("hud-uhr").textContent =
      `${zweistellig(jetzt.getHours())}:${zweistellig(jetzt.getMinutes())}:${zweistellig(jetzt.getSeconds())}`;

    document.getElementById("hud-datum").textContent =
      `${WOCHENTAGE[jetzt.getDay()]} · ${jetzt.getDate()}. ${MONATE[jetzt.getMonth()]} ${jetzt.getFullYear()}`;
  }

  // ---------------------------------------------------------
  // Untertitel mit Schreibmaschinen-Effekt
  // ---------------------------------------------------------
  function tippe(element, text, tempo = 45) {
    element.textContent = "";
    if (wenigBewegung) {
      element.textContent = text;
      return;
    }
    let i = 0;
    const timer = setInterval(() => {
      element.textContent = text.slice(0, ++i);
      if (i >= text.length) clearInterval(timer);
    }, tempo);
  }

  function begruessung() {
    const stunde = new Date().getHours();
    if (stunde < 11) return "Guten Morgen · Alle Systeme online";
    if (stunde < 18) return "Guten Tag · Alle Systeme online";
    return "Guten Abend · Alle Systeme online";
  }

  // ---------------------------------------------------------
  // Aktuellen Zustand aus dem restlichen Code ablesen
  // ---------------------------------------------------------
  function aktuellerZustand() {
    const mikro = document.getElementById("mikrofon-btn");
    if (mikro && mikro.classList.contains("hoert-zu")) return "hoert";

    // chatWartetAufAntwort kommt aus chat.js
    if (typeof chatWartetAufAntwort !== "undefined" && chatWartetAufAntwort) return "denkt";

    if ("speechSynthesis" in window && window.speechSynthesis.speaking) return "spricht";

    return "bereit";
  }

  // ---------------------------------------------------------
  // Der animierte Kern (Canvas)
  // ---------------------------------------------------------
  function starteKern() {
    const canvas = document.getElementById("hud-kern-canvas");
    const ctx = canvas.getContext("2d");
    const statusEl = document.getElementById("hud-status");

    // Gezeichnet wird immer in einem 190×190-Raster und dann auf die
    // echte Größe skaliert – so bleibt der Kern auf der großen
    // Startansicht genauso scharf wie oben in der Kopfzeile.
    const GROESSE = 190;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    function passeGroesseAn() {
      const breite = canvas.clientWidth || GROESSE;
      canvas.width = Math.round(breite * dpr);
      canvas.height = Math.round(breite * dpr);
      const faktor = (breite / GROESSE) * dpr;
      ctx.setTransform(faktor, 0, 0, faktor, 0, 0);
    }

    passeGroesseAn();
    if ("ResizeObserver" in window) {
      new ResizeObserver(passeGroesseAn).observe(canvas);
    } else {
      window.addEventListener("resize", passeGroesseAn);
    }

    const mitte = GROESSE / 2;
    let farbe = [...FARBEN.bereit];
    let tempo = 1;          // Drehgeschwindigkeit, wird weich angepasst
    let energie = 0;        // wie stark Kern und Wellen ausschlagen
    let winkel = 0;
    let letzterZustand = "";
    let letzteZeit = performance.now();

    // Teilchen, die um den Kern kreisen
    const teilchen = Array.from({ length: 36 }, () => ({
      radius: 52 + Math.random() * 38,
      winkel: Math.random() * Math.PI * 2,
      speed: (0.2 + Math.random() * 0.6) * (Math.random() < 0.5 ? -1 : 1),
      groesse: 0.6 + Math.random() * 1.4
    }));

    // Ausschläge für den Wellen-Ring beim Sprechen/Zuhören
    const BALKEN = 64;
    const balken = new Array(BALKEN).fill(0);

    const rgba = (a) => `rgba(${farbe[0] | 0}, ${farbe[1] | 0}, ${farbe[2] | 0}, ${a})`;

    function bogen(radius, start, ende, breite, alpha) {
      ctx.beginPath();
      ctx.arc(mitte, mitte, radius, start, ende);
      ctx.lineWidth = breite;
      ctx.strokeStyle = rgba(alpha);
      ctx.stroke();
    }

    function zeichne(zeit) {
      const dt = Math.min((zeit - letzteZeit) / 1000, 0.05);
      letzteZeit = zeit;

      const zustand = aktuellerZustand();

      if (zustand !== letzterZustand) {
        statusEl.textContent = STATUS_TEXT[zustand];
        statusEl.className = "hud-status " + zustand;
        letzterZustand = zustand;
      }

      // Weich zur Zielfarbe, Zielgeschwindigkeit und Zielenergie übergehen
      const ziel = FARBEN[zustand];
      for (let i = 0; i < 3; i++) farbe[i] += (ziel[i] - farbe[i]) * Math.min(dt * 4, 1);

      const zielTempo = { bereit: 1, hoert: 1.6, denkt: 4.5, spricht: 1.8 }[zustand];
      const zielEnergie = { bereit: 0.15, hoert: 0.7, denkt: 0.45, spricht: 1 }[zustand];
      tempo += (zielTempo - tempo) * Math.min(dt * 3, 1);
      energie += (zielEnergie - energie) * Math.min(dt * 3, 1);

      winkel += dt * tempo;
      const t = zeit / 1000;

      ctx.clearRect(0, 0, GROESSE, GROESSE);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // --- Leuchtender Hintergrund-Schein ---
      const schein = ctx.createRadialGradient(mitte, mitte, 0, mitte, mitte, 95);
      schein.addColorStop(0, rgba(0.25 + energie * 0.15));
      schein.addColorStop(0.45, rgba(0.06));
      schein.addColorStop(1, rgba(0));
      ctx.fillStyle = schein;
      ctx.fillRect(0, 0, GROESSE, GROESSE);

      // --- Äußerer Ring mit Skala (dreht langsam) ---
      ctx.save();
      ctx.translate(mitte, mitte);
      ctx.rotate(winkel * 0.15);
      for (let i = 0; i < 120; i++) {
        const lang = i % 10 === 0;
        const w = (i / 120) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(w) * (lang ? 84 : 87), Math.sin(w) * (lang ? 84 : 87));
        ctx.lineTo(Math.cos(w) * 90, Math.sin(w) * 90);
        ctx.lineWidth = lang ? 1.6 : 0.8;
        ctx.strokeStyle = rgba(lang ? 0.8 : 0.35);
        ctx.stroke();
      }
      ctx.restore();

      // --- Wellen-Ring: reagiert beim Sprechen und Zuhören ---
      for (let i = 0; i < BALKEN; i++) {
        const zielWert = energie * (0.35 + 0.65 * Math.abs(
          Math.sin(t * 7 + i * 0.7) * Math.sin(t * 3.1 + i * 0.23) + (Math.random() - 0.5) * 0.4 * energie
        ));
        balken[i] += (zielWert - balken[i]) * 0.35;

        const w = (i / BALKEN) * Math.PI * 2 + winkel * 0.3;
        const innen = 70;
        const aussen = innen + 3 + balken[i] * 11;
        ctx.beginPath();
        ctx.moveTo(mitte + Math.cos(w) * innen, mitte + Math.sin(w) * innen);
        ctx.lineTo(mitte + Math.cos(w) * aussen, mitte + Math.sin(w) * aussen);
        ctx.lineWidth = 2;
        ctx.strokeStyle = rgba(0.25 + balken[i] * 0.6);
        ctx.stroke();
      }

      // --- Segment-Ring (dreht gegenläufig) ---
      for (let i = 0; i < 6; i++) {
        const start = -winkel * 0.6 + (i * Math.PI) / 3;
        bogen(64, start, start + Math.PI / 4.5, 3, 0.75);
      }

      // --- Zwei schnelle Bögen ---
      bogen(56, winkel * 1.4, winkel * 1.4 + Math.PI * 0.6, 1.5, 0.9);
      bogen(56, winkel * 1.4 + Math.PI, winkel * 1.4 + Math.PI * 1.35, 1.5, 0.9);

      // --- Gestrichelter innerer Ring ---
      ctx.save();
      ctx.setLineDash([2, 5]);
      bogen(47, -winkel * 0.9, -winkel * 0.9 + Math.PI * 2, 1, 0.6);
      ctx.restore();

      // --- Kreisende Teilchen ---
      for (const p of teilchen) {
        p.winkel += dt * p.speed * tempo * 0.6;
        const x = mitte + Math.cos(p.winkel) * p.radius;
        const y = mitte + Math.sin(p.winkel) * p.radius;
        ctx.beginPath();
        ctx.arc(x, y, p.groesse, 0, Math.PI * 2);
        ctx.fillStyle = rgba(0.5);
        ctx.fill();
      }

      // --- Kern in der Mitte, pulsiert ---
      const puls = 1 + Math.sin(t * (2 + energie * 4)) * (0.04 + energie * 0.08);
      const kernRadius = 26 * puls;
      const kern = ctx.createRadialGradient(mitte, mitte, 0, mitte, mitte, kernRadius);
      kern.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      kern.addColorStop(0.35, rgba(0.9));
      kern.addColorStop(1, rgba(0));
      ctx.fillStyle = kern;
      ctx.beginPath();
      ctx.arc(mitte, mitte, kernRadius, 0, Math.PI * 2);
      ctx.fill();

      // Dreieck im Kern (dreht sich)
      ctx.save();
      ctx.translate(mitte, mitte);
      ctx.rotate(-winkel * 0.5);
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const w = (i / 3) * Math.PI * 2 - Math.PI / 2;
        const x = Math.cos(w) * 17;
        const y = Math.sin(w) * 17;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = rgba(0.85);
      ctx.stroke();
      ctx.restore();

      ctx.restore();

      if (!wenigBewegung) requestAnimationFrame(zeichne);
    }

    if (wenigBewegung) {
      // Ruhiges Standbild, Status trotzdem aktualisieren
      zeichne(performance.now());
      setInterval(() => zeichne(performance.now()), 500);
    } else {
      requestAnimationFrame(zeichne);
    }

    // Klick auf den Kern: Chat öffnen und Spracheingabe starten
    function ansprechen() {
      const chatFenster = document.getElementById("chat-section");
      if (chatFenster && chatFenster.hidden) {
        document.getElementById("chat-toggle").click();
      }
      const mikro = document.getElementById("mikrofon-btn");
      if (mikro && !mikro.disabled) mikro.click();
    }

    canvas.addEventListener("click", ansprechen);
    canvas.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        ansprechen();
      }
    });
  }

  // ---------------------------------------------------------
  // Startansicht (nur der große Kern) <-> Panel-Seite
  // Die Adresse bekommt #panels, damit der Zurück-Button im
  // Browser wieder zur Startansicht führt.
  // ---------------------------------------------------------
  function zeigeAnsicht(panels, ziel) {
    const body = document.body;
    const istPanels = !body.classList.contains("startansicht");

    function umschalten() {
      body.classList.toggle("startansicht", !panels);
      window.scrollTo(0, 0);

      if (panels && ziel) {
        const panel = document.querySelector(ziel);
        if (panel) {
          // Panel kurz aufleuchten lassen, damit man sieht, wo man gelandet ist
          panel.classList.remove("hud-markiert");
          void panel.offsetWidth;
          panel.classList.add("hud-markiert");
          // Nur hinscrollen, wenn das Panel weiter unten liegt (z. B. am Handy)
          setTimeout(() => {
            if (panel.getBoundingClientRect().top > window.innerHeight * 0.6) {
              panel.scrollIntoView({ behavior: "smooth", block: "start" });
            }
          }, 350);
        }
      }
    }

    // Kurzes Ausblenden beim Wechsel, außer man ist schon in der richtigen Ansicht
    if (istPanels === panels || wenigBewegung) {
      umschalten();
      return;
    }

    body.classList.add("hud-wechsel");
    setTimeout(() => {
      umschalten();
      body.classList.remove("hud-wechsel");
    }, 280);
  }

  function richteNavigationEin() {
    // Beim Öffnen: Startansicht, außer die Adresse endet auf #panels
    if (location.hash !== "#panels") {
      document.body.classList.add("startansicht");
    }

    document.querySelectorAll(".hud-modul").forEach((knopf) => {
      knopf.addEventListener("click", () => {
        if (location.hash !== "#panels") {
          history.pushState(null, "", "#panels");
        }
        zeigeAnsicht(true, knopf.dataset.ziel);
      });
    });

    // Klick auf den Titel: zurück zur Startansicht
    const titel = document.querySelector(".hud-titel");
    titel.title = "Zur Startansicht";
    titel.addEventListener("click", () => {
      if (location.hash === "#panels") {
        history.pushState(null, "", location.pathname + location.search);
      }
      zeigeAnsicht(false);
    });

    // Zurück/Vor im Browser
    window.addEventListener("popstate", () => {
      zeigeAnsicht(location.hash === "#panels");
    });
  }

  // ---------------------------------------------------------
  // Start-Sequenz (einmal pro Browser-Sitzung, Klick überspringt)
  // ---------------------------------------------------------
  function bootSequenz(fertig) {
    let schonGesehen = false;
    try {
      schonGesehen = sessionStorage.getItem("hud-boot") === "1";
      sessionStorage.setItem("hud-boot", "1");
    } catch (e) {
      // sessionStorage nicht verfügbar – dann eben jedes Mal
    }

    if (schonGesehen || wenigBewegung) {
      fertig();
      return;
    }

    const boot = document.createElement("div");
    boot.id = "hud-boot";
    boot.innerHTML = `
      <div class="hud-boot-inhalt">
        <div class="hud-boot-titel">KI-ASSISTENT</div>
        <div class="hud-boot-zeilen" id="hud-boot-zeilen"></div>
        <div class="hud-boot-balken"><div id="hud-boot-balken"></div></div>
        <div class="hud-boot-hinweis">Klicken zum Überspringen</div>
      </div>
    `;
    document.body.appendChild(boot);

    const zeilen = [
      "Initialisiere Kern",
      "Verbinde Kalender",
      "Lade Wetterdaten",
      "Synchronisiere Nachrichten",
      "Prüfe Posteingang",
      "Sprachmodul bereit"
    ];

    const zeilenEl = document.getElementById("hud-boot-zeilen");
    const balkenEl = document.getElementById("hud-boot-balken");
    let i = 0;
    let beendet = false;

    function beenden() {
      if (beendet) return;
      beendet = true;
      clearInterval(timer);
      boot.classList.add("weg");
      setTimeout(() => boot.remove(), 700);
      fertig();
    }

    const timer = setInterval(() => {
      if (i < zeilen.length) {
        const zeile = document.createElement("div");
        zeile.innerHTML = `&gt; ${zeilen[i]} … <span class="ok">OK</span>`;
        zeilenEl.appendChild(zeile);
        i++;
        balkenEl.style.width = `${(i / zeilen.length) * 100}%`;
      } else {
        beenden();
      }
    }, 260);

    boot.addEventListener("click", beenden);
  }

  // ---------------------------------------------------------
  // Los geht's
  // ---------------------------------------------------------
  function start() {
    baueKopfzeile();
    richteNavigationEin();
    aktualisiereUhr();
    setInterval(aktualisiereUhr, 1000);
    starteKern();

    bootSequenz(() => {
      setTimeout(() => tippe(document.getElementById("hud-untertitel"), begruessung()), 600);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
