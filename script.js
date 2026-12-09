/* ==========================================================
   DREI NÄCHTE
   Master Script v2
   Block 1/8
========================================================== */

// ==========================================================
// DOM
// ==========================================================

const intro = document.getElementById("intro");
const playerPage = document.getElementById("playerPage");
const ending = document.getElementById("ending");

const audio = document.getElementById("audio");

const playButton = document.getElementById("playButton");
const playIcon = document.getElementById("playIcon");

const progress = document.getElementById("progress");
const currentTime = document.getElementById("currentTime");
const duration = document.getElementById("duration");

const volume = document.getElementById("volume");

const cover = document.getElementById("cover");
const background = document.querySelector(".background");
const playerCard = document.querySelector(".player-card");
const coverWrapper = document.querySelector(".cover-wrapper");

const canvas = document.getElementById("visualizer");
const ctx = canvas.getContext("2d");

const progressRing = document.getElementById("ringProgress");

const particles = document.getElementById("particles");
const lights = document.getElementById("floatingLights");
const hearts = document.getElementById("floatingHearts");

const lyricsContainer = document.getElementById("lyricsContainer");

// ==========================================================
// Variablen
// ==========================================================

let endingShown = false;

let finale1 = false;
let finale2 = false;
let finale3 = false;
let finale4 = false;


const RADIUS = 176;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

progressRing.style.strokeDasharray = CIRCUMFERENCE;
progressRing.style.strokeDashoffset = CIRCUMFERENCE;

// ==========================================================
// Liedtext (LRC) – neue Version
// ==========================================================
// Prinzip: Die Position der Zeilen wird kontinuierlich aus der
// Audio-Zeit berechnet (requestAnimationFrame, kein timeupdate).
// Zeile i steht genau zu ihrem Zeitstempel in der Fenstermitte.
// Die Farbe (grau -> gold -> grau) ergibt sich NUR aus dem
// Abstand der Zeile zur Fenstermitte.
// ==========================================================

const LYRIC_LINE_H = 48;     // Zeilenhöhe in px (muss zum CSS passen)
const LYRIC_LEAD = 1.2;      // Sekunden, in denen die 1. Zeile vor ihrem Zeitstempel einläuft
const LYRIC_TRANS = 0.9;     // Sekunden, die der Wechsel zur nächsten Zeile dauert (vorher: ganze Zeitspanne -> wirkte zu früh)
const LYRIC_OFFSET = 0;      // globale Verschiebung aller Zeilen in Sekunden (+ = später)
// Feinjustierung einzelner Zeilen (Text der Zeile -> Verschiebung in Sekunden, + = später)
const LYRIC_LINE_OFFSETS = {
    "die drei Nächte geschafft.": 1.0
};
const LYRIC_SMOOTH = 0.15;   // Glättung in Sekunden (wird als Vorlauf ausgeglichen -> kein Delay)

let lyrics = [];
let lyricBlocks = [];
let lyricGain = [];          // zuletzt gesetzter Gold-Wert je Zeile
let lyricPos = null;         // aktuelle (geglättete) Position in Zeilen
let lyricWinH = 140;
let lyricLastFrame = 0;
let lyricAudioTime = 0;
let lyricAudioStamp = 0;

const lyricsWindow = document.getElementById("lyrics");

async function loadLyrics() {

    if (!lyricsContainer) {
        console.warn('Lyrics-Bereich (#lyricsContainer) fehlt in der index.html');
        return;
    }

    const response = await fetch("lyrics.lrc");
    const text = await response.text();

    lyrics = [];

    for (const line of text.split("\n")) {

        const match = line.match(/\[(\d+):(\d+(?:\.\d+)?)\](.*)/);

        if (!match) continue;

        const content = match[3].trim();

        // Regieanweisungen wie "(Spoken)" überspringen
        if (!content || /^\(.*\)$/.test(content)) continue;

        lyrics.push({
            time: parseInt(match[1]) * 60 + parseFloat(match[2])
                + LYRIC_OFFSET + (LYRIC_LINE_OFFSETS[content] || 0),
            text: content
        });

    }

    lyrics.sort((a, b) => a.time - b.time);

    buildLyricsDOM();

}

function buildLyricsDOM() {

    lyricsContainer.innerHTML = "";
    lyricBlocks = [];
    lyricGain = [];

    lyrics.forEach(line => {

        const div = document.createElement("div");

        div.className = "lyrics-line";
        div.textContent = line.text;

        lyricsContainer.appendChild(div);

        lyricBlocks.push(div);
        lyricGain.push(-1);

    });

    lyricPos = null;

}

function measureLyricsWindow() {

    lyricWinH = (lyricsWindow && lyricsWindow.clientHeight) || 140;

}

window.addEventListener("resize", measureLyricsWindow);
measureLyricsWindow();

// Audio-Zeit mit Zwischenschritten (currentTime ist teils grob aufgelöst)
function getLyricTime(now) {

    const t = audio.currentTime;

    if (t !== lyricAudioTime) {
        lyricAudioTime = t;
        lyricAudioStamp = now;
    }

    if (audio.paused) return t;

    return t + Math.min((now - lyricAudioStamp) / 1000, 0.3);

}

// Ziel-Position in "Zeilen": Zeile i liegt bei pos == i in der Fenstermitte
function lyricTargetPos(t) {

    const n = lyrics.length;

    const t0 = lyrics[0].time;

    // Startposition: erste Zeile liegt knapp unterhalb des Fensters
    const startPos = -(lyricWinH / 2 + LYRIC_LINE_H / 2) / LYRIC_LINE_H;

    if (t < t0) {

        const k = Math.min(Math.max((t0 - t) / LYRIC_LEAD, 0), 1);

        return startPos * k;

    }

    let i = 0;

    while (i < n - 1 && lyrics[i + 1].time <= t) i++;

    if (i >= n - 1) return n - 1;

    const a = lyrics[i].time;
    const b = lyrics[i + 1].time;

    // Zeile bleibt stehen und gleitet erst kurz vor dem nächsten Zeitstempel weiter
    const tr = Math.min(b - a, LYRIC_TRANS);
    const k = Math.min(Math.max((t - (b - tr)) / tr, 0), 1);

    return i + k * k * (3 - 2 * k);

}

function renderLyrics(pos) {

    const L = LYRIC_LINE_H;

    lyricsContainer.style.transform =
        `translate3d(0, ${lyricWinH / 2 - L / 2 - pos * L}px, 0)`;

    for (let i = 0; i < lyricBlocks.length; i++) {

        const d = Math.abs(i - pos);

        // weicher Verlauf grau -> gold -> grau (Cosinus-Glocke, Breite = 1 Zeile)
        const g = d < 1 ? (1 + Math.cos(Math.PI * d)) / 2 : 0;

        if (Math.abs(g - lyricGain[i]) < 0.003) continue;

        lyricGain[i] = g;

        const el = lyricBlocks[i];

        el.style.color =
            `rgb(255, ${Math.round(255 - 23 * g)}, ${Math.round(255 - 87 * g)})`;

        el.style.opacity = (0.28 + 0.72 * g).toFixed(3);

        el.style.transform = `scale(${(1 + 0.05 * g).toFixed(3)})`;

        el.style.textShadow = g > 0.02
            ? `0 0 10px rgba(255,225,140,${(0.95 * g).toFixed(2)}), 0 0 24px rgba(255,220,140,${(0.65 * g).toFixed(2)})`
            : "none";

    }

}

function lyricsLoop(now) {

    requestAnimationFrame(lyricsLoop);

    if (!lyrics.length) return;

    const dt = Math.min((now - lyricLastFrame) / 1000, 0.1);

    lyricLastFrame = now;

    // Vorlauf = Glättung -> die Zeile steht trotz Glättung pünktlich in der Mitte
    const target = lyricTargetPos(getLyricTime(now) + LYRIC_SMOOTH);

    if (lyricPos === null || Math.abs(target - lyricPos) > 4) {

        lyricPos = target;   // Start, Spulen, Reset: sofort springen

    } else {

        lyricPos += (target - lyricPos) * (1 - Math.exp(-dt / LYRIC_SMOOTH));

    }

    renderLyrics(lyricPos);

}

loadLyrics();

requestAnimationFrame(lyricsLoop);


// ==========================================================
// Audio API
// ==========================================================

const audioContext = new AudioContext();

const source =
    audioContext.createMediaElementSource(audio);

const analyser =
    audioContext.createAnalyser();

source.connect(analyser);
analyser.connect(audioContext.destination);

analyser.fftSize = 256;

const frequencyData =
    new Uint8Array(analyser.frequencyBinCount);

// ==========================================================
// Intro
// ==========================================================

window.addEventListener("load", () => {

    setTimeout(() => {

        intro.classList.add("fade-out");

        setTimeout(() => {

            intro.style.display = "none";

            playerPage.classList.remove("hidden");
            playerPage.classList.add("fade-in");

        }, 2000);

    }, 5000);

});

// ==========================================================
// Hilfsfunktionen
// ==========================================================

function formatTime(seconds) {

    if (isNaN(seconds)) return "0:00";

    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);

    return `${m}:${String(s).padStart(2, "0")}`;

}

function clamp(value, min, max) {

    return Math.min(
        Math.max(value, min),
        max
    );

}

/* ==========================================================
   PLAYER
========================================================== */

function updateDuration() {

    if (Number.isFinite(audio.duration)) {
        duration.textContent = formatTime(audio.duration);
    }

}

audio.addEventListener("loadedmetadata", updateDuration);
audio.addEventListener("durationchange", updateDuration);
audio.addEventListener("canplay", updateDuration);


playButton.addEventListener("click", togglePlayback);


function togglePlayback() {

    if (audio.paused) {

        if (audio.ended || audio.currentTime === 0) {

            resetEnding();

        }

        playSong();

    } else {

        pauseSong();

    }

}


function playSong() {

    if (audioContext.state === "suspended") {
        audioContext.resume();
    }

    audio.play();

}


function pauseSong() {

    audio.pause();

}


/* ==========================================================
   PLAYER STATUS
========================================================== */

audio.addEventListener("play", () => {

    playIcon.textContent = "❚❚";

    cover.classList.add("cover-rotate");

    playerCard.classList.add("player-playing");

    coverWrapper.classList.add("cover-glow");

    background.classList.add("background-playing");
    background.classList.add("background-breathe");

    document.title = "▶ Drei Nächte ❤️";

});


audio.addEventListener("pause", () => {

    playIcon.textContent = "▶";

    cover.classList.remove("cover-rotate");

    playerCard.classList.remove("player-playing");

    coverWrapper.classList.remove("cover-glow");

    background.classList.remove("background-playing");
    background.classList.remove("background-breathe");

    document.title = "Drei Nächte ❤️";

});


/* ==========================================================
   PROGRESS
========================================================== */

audio.addEventListener("timeupdate", updateProgress);


function updateProgress() {

    if (!audio.duration) return;

    const percent =
        audio.currentTime / audio.duration;

    progress.value = percent * 100;

    currentTime.textContent =
        formatTime(audio.currentTime);

    progressRing.style.strokeDashoffset =
        CIRCUMFERENCE -
        (percent * CIRCUMFERENCE);

    runFinale();

}


progress.addEventListener("input", () => {

    if (!audio.duration) return;

    audio.currentTime =
        (progress.value / 100) * audio.duration;

});


/* ==========================================================
   VOLUME
========================================================== */

volume.addEventListener("input", () => {

    audio.volume = clamp(

        Number(volume.value),

        0,

        1

    );

});


/* ==========================================================
   KEYBOARD
========================================================== */

document.addEventListener("keydown", e => {

    if (e.code === "Space") {

        e.preventDefault();

        togglePlayback();

    }

});

/* ==========================================================
   AUDIO VISUALIZER
========================================================== */

function resizeCanvas() {

    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;

}

window.addEventListener("resize", resizeCanvas);

resizeCanvas();


function updateAudioEffects() {

    analyser.getByteFrequencyData(frequencyData);

    let sum = 0;

    for (let i = 0; i < frequencyData.length; i++) {

        sum += frequencyData[i];

    }

    const level = sum / frequencyData.length;

    /* Cover leicht pulsieren */

    const coverScale =
        1 + (level * 0.00045);

    cover.style.transform =
        `scale(${coverScale})`;

    /* Player Glow */

    playerCard.style.boxShadow =

        `0 18px ${45 + level * 0.6}px rgba(255,255,255,.08),
         0 0 ${20 + level * 0.35}px rgba(255,255,255,.10)`;

    /* Cover Glow */

    coverWrapper.style.boxShadow =

        `0 0 ${30 + level * 0.5}px rgba(255,255,255,.20)`;

}


/* ==========================================================
   CIRCULAR VISUALIZER
========================================================== */

const VIZ_LOW_BIN = 1;     // unterster verwendeter Frequenz-Bin
const VIZ_HIGH_BIN = 56;   // oberster Bin (ca. 9,5 kHz) - darüber ist kaum Energie
const vizSmooth = new Float32Array(128);

function drawVisualizer() {

    requestAnimationFrame(drawVisualizer);

    analyser.getByteFrequencyData(frequencyData);

    updateAudioEffects();

    // Canvas-Größe jedes Frame prüfen (beim Laden ist der Player noch ausgeblendet -> Breite 0)
    const dpr = window.devicePixelRatio || 1;

    const W = canvas.offsetWidth;
    const H = canvas.offsetHeight;

    if (!W || !H) return;

    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {

        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);

    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, W, H);

    const cx = W / 2;
    const cy = H / 2;

    // h = halbe Cover-Breite. Die Balken laufen entlang des Cover-Rands
    // (abgerundetes Quadrat) und ragen ein kleines Stück ins Cover hinein.
    const h = coverWrapper.offsetWidth / 2 || 160;

    const edge = h * 0.93;      // Startlinie der Balken (leicht innerhalb des Cover-Rands)
    const N = 12;               // Form der Startlinie: 2 = Kreis, groß = Quadrat

    const bars = 128;

    ctx.lineCap = "round";
    ctx.shadowColor = "rgba(0,0,0,.35)";
    ctx.shadowBlur = 6;

    const time = performance.now() / 1000;

    for (let i = 0; i < bars; i++) {

        // Spiegelung: links und rechts gleich, Position 0 = unten, 1 = oben.
        // So verteilt sich der ganze (sprach-relevante) Frequenzbereich gleichmäßig ums Cover.
        const t = i / bars;
        const m = t < 0.5 ? t * 2 : (1 - t) * 2;

        const bin = VIZ_LOW_BIN + m * (VIZ_HIGH_BIN - VIZ_LOW_BIN);

        const b0 = Math.floor(bin);
        const b1 = Math.min(b0 + 1, frequencyData.length - 1);

        const value =
            frequencyData[b0] * (1 - (bin - b0)) +
            frequencyData[b1] * (bin - b0);

        // höhere Frequenzen sind von Natur aus leiser -> anheben
        let level = Math.min(1, Math.pow((value / 255) * (1 + m * 1.3), 0.75));

        // dauerhaftes, sanftes "Atmen" - die Balken sind immer rundherum da
        const idle = 0.10 + 0.05 * Math.sin(time * 1.6 + i * 0.35);

        level = Math.max(level, idle);

        // weiches Abklingen statt Flackern
        vizSmooth[i] = Math.max(level, vizSmooth[i] * 0.90);

        const strength = vizSmooth[i];

        const angle =
            (Math.PI * 2 / bars) * i + Math.PI / 2;

        const cos = Math.cos(angle);
        const sin = Math.sin(angle);

        const baseRadius =
            edge / Math.pow(
                Math.pow(Math.abs(cos), N) + Math.pow(Math.abs(sin), N),
                1 / N
            );

        const length =
            h * (0.05 + strength * 0.26);

        const x1 = cx + cos * baseRadius;
        const y1 = cy + sin * baseRadius;

        const x2 = cx + cos * (baseRadius + length);
        const y2 = cy + sin * (baseRadius + length);

        ctx.beginPath();

        ctx.moveTo(x1, y1);

        ctx.lineTo(x2, y2);

        ctx.lineWidth =
            2 + strength * 1.2;

        ctx.strokeStyle =

            `rgba(255,255,255,${
                0.22 + strength * 0.75
            })`;

        ctx.stroke();

    }

}

drawVisualizer();

/* ==========================================================
   PARALLAX BACKGROUND
========================================================== */

let targetX = 0;
let targetY = 0;

let currentX = 0;
let currentY = 0;

document.addEventListener("mousemove", e => {

    targetX =
        (e.clientX / window.innerWidth - 0.5) * 16;

    targetY =
        (e.clientY / window.innerHeight - 0.5) * 16;

});

function animateParallax() {

    currentX += (targetX - currentX) * 0.06;
    currentY += (targetY - currentY) * 0.06;

    background.style.setProperty(
        "--moveX",
        currentX + "px"
    );

    background.style.setProperty(
        "--moveY",
        currentY + "px"
    );

    requestAnimationFrame(animateParallax);

}

if (window.matchMedia("(pointer:fine)").matches) {

    animateParallax();

}

/* ==========================================================
   FLOATING LIGHTS
========================================================== */

function createLight() {

    const light = document.createElement("div");

    light.className = "light";

    const size = 40 + Math.random() * 120;

    light.style.width = size + "px";
    light.style.height = size + "px";

    light.style.left =
        Math.random() * 100 + "vw";

    light.style.animationDuration =
        (18 + Math.random() * 16) + "s";

    light.dataset.baseOpacity =
        0.04 + Math.random() * 0.05;

    light.style.opacity =
        light.dataset.baseOpacity;

    lights.appendChild(light);

    light.addEventListener("animationend", () => {

        light.remove();

    });

}

setInterval(createLight, 2200);

/* ==========================================================
   FLOATING HEARTS
========================================================== */

function createHeart() {

    if (audio.paused) return;

    const heart = document.createElement("div");

    heart.className = "floating-heart";

    heart.textContent = "❤️";

    heart.style.left =
        Math.random() * 100 + "vw";

    heart.style.fontSize =
        (16 + Math.random() * 18) + "px";

    heart.style.animationDuration =
        (12 + Math.random() * 10) + "s";

    hearts.appendChild(heart);

    heart.addEventListener("animationend", () => {

        heart.remove();

    });

}

function heartLoop() {

    createHeart();

    const delay =
        18000 + Math.random() * 20000;

    setTimeout(heartLoop, delay);

}

heartLoop();

/* ==========================================================
   AMBIENT PARTICLES
========================================================== */

function createParticle() {

    const p = document.createElement("div");

    p.style.position = "absolute";
    p.style.width = "2px";
    p.style.height = "2px";
    p.style.borderRadius = "50%";
    p.style.background = "rgba(255,255,255,.25)";

    p.style.left =
        Math.random() * 100 + "vw";

    p.style.top =
        Math.random() * 100 + "vh";

    p.animate(

        [

            {
                transform: "translateY(0px)",
                opacity: 0
            },

            {
                opacity: .4,
                offset: .2
            },

            {
                transform: "translateY(-120px)",
                opacity: 0
            }

        ],

        {

            duration:
                9000 + Math.random() * 6000,

            easing: "linear"

        }

    );

    particles.appendChild(p);

    setTimeout(() => p.remove(), 15000);

}

setInterval(createParticle, 700);

/* ==========================================================
   CINEMATIC FINALE
========================================================== */

function runFinale() {

    if (!audio.duration) return;

    const remaining =
        audio.duration - audio.currentTime;

    if (remaining <= 12 && !finale1) {

        finale1 = true;

        document.body.classList.add("finale-1");

    }

    if (remaining <= 8 && !finale2) {

        finale2 = true;

        document.body.classList.add("finale-2");

    }

    if (remaining <= 5 && !finale3) {

        finale3 = true;

        document.body.classList.add("finale-3");

    }

    if (remaining <= 2 && !finale4) {

        finale4 = true;

        document.body.classList.add("finale-4");

    }

}


/* ==========================================================
   SONG ENDE
========================================================== */

audio.addEventListener("ended", () => {

    playIcon.textContent = "▶";

    document.title = "❤️ Drei Nächte";

    cover.classList.remove("cover-rotate");

    playerCard.classList.remove("player-playing");

    coverWrapper.classList.remove("cover-glow");

    background.classList.remove("background-playing");
    background.classList.remove("background-breathe");

    playerCard.classList.add("final-fade");

    canvas.classList.add("fade");

    document
        .getElementById("progressRing")
        .classList.add("fade");

    document.body.classList.add("song-finished");

    setTimeout(showEnding, 1500);

});


/* ==========================================================
   ABSCHLUSS
========================================================== */

function showEnding() {

    ending.classList.remove("hidden");

    // Browser zum Neuzeichnen zwingen
    void ending.offsetWidth;

    setTimeout(() => {

        ending.classList.add("show");

        showFinalText();

    }, 80);

}


/* ==========================================================
   TEXTE EINBLENDEN
========================================================== */

function showFinalText() {

    const ids = [

        "line1",
        "line2",
        "line3",
        "line4",
        "line5"

    ];

    ids.forEach((id, index) => {

        setTimeout(() => {

            const element =
                document.getElementById(id);

            if (!element) return;

            element.classList.add("show-line");

        }, index * 2200);

    });

}

/* ==========================================================
   RESET
========================================================== */

function resetPlayer() {

    endingShown = false;

    finale1 = false;
    finale2 = false;
    finale3 = false;
    finale4 = false;

    audio.currentTime = 0;

    progress.value = 0;

    currentTime.textContent = "0:00";

    progressRing.style.strokeDashoffset =
        CIRCUMFERENCE;

    playIcon.textContent = "▶";

    document.title = "❤️ Drei Nächte";

    playerCard.classList.remove(
        "player-playing",
        "final-fade"
    );

    cover.classList.remove("cover-rotate");

    cover.style.transform = "";

    coverWrapper.classList.remove("cover-glow");
    coverWrapper.style.boxShadow = "";

    background.classList.remove(
        "background-playing",
        "background-breathe"
    );

    background.style.filter = "";
    background.style.removeProperty("--moveX");
    background.style.removeProperty("--moveY");

    canvas.classList.remove("fade");

    document
        .getElementById("progressRing")
        .classList.remove("fade");

    document.body.classList.remove(

        "song-finished",

        "finale-1",
        "finale-2",
        "finale-3",
        "finale-4"

    );

}


/* ==========================================================
   ENDING RESET
========================================================== */

function resetEnding() {

    ending.classList.remove("show");
    ending.classList.add("hidden");

    document
        .querySelectorAll("#ending .show-line")
        .forEach(element => {

            element.classList.remove("show-line");

        });

}


/* ==========================================================
   AUTOMATISCHER RESET
========================================================== */

audio.addEventListener("ended", () => {

    setTimeout(() => {

        resetEnding();

        resetPlayer();

    }, 15000);

});


/* ==========================================================
   TAB SICHTBARKEIT
========================================================== */

document.addEventListener("visibilitychange", () => {

    if (document.hidden) return;

    resizeCanvas();

});


/* ==========================================================
   FENSTERGRÖSSE
========================================================== */

window.addEventListener("resize", () => {

    resizeCanvas();

});

/* ==========================================================
   PERFORMANCE
========================================================== */

let animationRunning = true;

document.addEventListener("visibilitychange", () => {

    animationRunning = !document.hidden;

});


/* ==========================================================
   ANIMATION LOOP
========================================================== */

function animationLoop(){

    if(animationRunning){

        updateAudioEffects();

    }

    requestAnimationFrame(animationLoop);

}

animationLoop();


/* ==========================================================
   PLAYER STATE
========================================================== */

function isPlaying() {

    return (
        !audio.paused &&
        !audio.ended &&
        audio.currentTime > 0
    );

}


/* ==========================================================
   PROGRESS RING RESET
========================================================== */

function resetProgressRing() {

    progress.value = 0;

    progressRing.style.strokeDashoffset =
        CIRCUMFERENCE;

}


/* ==========================================================
   AUDIO FEHLER
========================================================== */

audio.addEventListener("error", () => {

    console.error("Audio konnte nicht geladen werden.");

    playButton.disabled = true;

    playIcon.textContent = "⚠";

});


/* ==========================================================
   INITIALE LAUTSTÄRKE
========================================================== */

audio.volume = clamp(

    Number(volume.value),

    0,

    1

);


/* ==========================================================
   PLAYER ENDE
========================================================== */

audio.addEventListener("pause", () => {

    if (audio.ended) return;

    cover.style.transform = "";

});


/* ==========================================================
   KLEINE OPTIMIERUNG
========================================================== */

setInterval(() => {

    document
        .querySelectorAll(".light")
        .forEach(light => {

            if (!document.body.contains(light)) return;

        });

}, 10000);

/* ==========================================================
   INITIALISIERUNG
========================================================== */

function initializePlayer() {

    // Canvas vorbereiten
    resizeCanvas();

    // Progress Ring initialisieren
    progressRing.style.strokeDasharray = CIRCUMFERENCE;
    progressRing.style.strokeDashoffset = CIRCUMFERENCE;

    // Anfangswerte
    progress.value = 0;
    currentTime.textContent = "0:00";

    audio.volume = clamp(Number(volume.value), 0, 1);

    // Titel setzen
    document.title = "❤️ Drei Nächte";

}

/* ==========================================================
   START
========================================================== */

initializePlayer();


/* ==========================================================
   DEBUG (optional)
========================================================== */

// console.log("Drei Nächte initialisiert");


/* ==========================================================
   ENDE
========================================================== */