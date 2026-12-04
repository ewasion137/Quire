/* Ribbon viewport physics solver, video controls and latest release resolver */

const Ribbon = {
    currentX: 0,
    targetX: 0,
    velocity: 0,
    stiffness: 180,
    damping: 24,
    mass: 1.0,
    activeIdx: 0,
    presets: ["col-large", "col-medium", "col-half"],
    labels: {
        "col-large": "100%",
        "col-medium": "66%",
        "col-half": "50%",
    },
};

function integrateSpring(pos, vel, target, k, d, m, dt) {
    const subSteps = 4;
    const sdt = dt / subSteps;
    for (let i = 0; i < subSteps; i++) {
        const force = -k * (pos - target) - d * vel;
        vel += (force / m) * sdt;
        pos += vel * sdt;
    }
    return { pos, vel };
}

function initTapeSimulator() {
    const stage = document.getElementById("stage");
    const track = document.getElementById("track");
    const counter = document.getElementById("viewport-counter");
    const widthLabel = document.getElementById("viewport-width");
    const cols = Array.from(document.querySelectorAll(".tape-column"));

    if (!stage || !track || cols.length === 0) return;

    function setFocus(idx) {
        Ribbon.activeIdx = Math.max(0, Math.min(cols.length - 1, idx));
        const targetCol = cols[Ribbon.activeIdx];

        cols.forEach((c, i) => {
            const win = c.querySelector(".app-window");
            if (win) {
                win.classList.toggle("active", i === Ribbon.activeIdx);
            }
        });

        const stageWidth = stage.clientWidth;
        const colLeft = targetCol.offsetLeft;
        const colWidth = targetCol.clientWidth;
        const totalTrackWidth = track.scrollWidth;
        const maxScroll = Math.max(0, totalTrackWidth - stageWidth + 24);

        let desiredX = colLeft - (stageWidth - colWidth) / 2;
        if (desiredX < 0) desiredX = 0;
        if (desiredX > maxScroll) desiredX = maxScroll;

        Ribbon.targetX = desiredX;

        if (counter) {
            counter.textContent = `Col ${Ribbon.activeIdx + 1} of ${cols.length}`;
        }

        if (widthLabel) {
            const match =
                Ribbon.presets.find((p) => targetCol.classList.contains(p)) ||
                "col-medium";
            widthLabel.textContent = `Width: ${Ribbon.labels[match]}`;
        }
    }

    function cyclePreset() {
        const current = cols[Ribbon.activeIdx];
        let found = -1;
        for (let i = 0; i < Ribbon.presets.length; i++) {
            if (current.classList.contains(Ribbon.presets[i])) {
                found = i;
                break;
            }
        }

        const nextPreset = Ribbon.presets[(found + 1) % Ribbon.presets.length];
        Ribbon.presets.forEach((p) => current.classList.remove(p));
        current.classList.add(nextPreset);

        requestAnimationFrame(() => setFocus(Ribbon.activeIdx));
    }

    let lastTime = performance.now();
    function engineLoop(now) {
        const dt = Math.min((now - lastTime) / 1000, 0.05);
        lastTime = now;

        const res = integrateSpring(
            Ribbon.currentX,
            Ribbon.velocity,
            Ribbon.targetX,
            Ribbon.stiffness,
            Ribbon.damping,
            Ribbon.mass,
            dt,
        );

        Ribbon.currentX = res.pos;
        Ribbon.velocity = res.vel;

        track.style.transform = `translate3d(${-Ribbon.currentX}px, 0, 0)`;
        requestAnimationFrame(engineLoop);
    }
    requestAnimationFrame(engineLoop);

    document
        .getElementById("btn-left")
        ?.addEventListener("click", () => setFocus(Ribbon.activeIdx - 1));
    document
        .getElementById("btn-right")
        ?.addEventListener("click", () => setFocus(Ribbon.activeIdx + 1));
    document
        .getElementById("btn-preset")
        ?.addEventListener("click", cyclePreset);

    cols.forEach((col, idx) => {
        col.addEventListener("click", () => setFocus(idx));
    });

    window.addEventListener("keydown", (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")
            return;
        const key = e.key.toLowerCase();
        if (key === "h" || key === "arrowleft") setFocus(Ribbon.activeIdx - 1);
        if (key === "l" || key === "arrowright") setFocus(Ribbon.activeIdx + 1);
        if (key === "d") cyclePreset();
    });

    window.addEventListener("resize", () => setFocus(Ribbon.activeIdx));
    setFocus(0);
}

function initVideoPreview() {
    const video = document.getElementById("preview-video");
    const fallback = document.getElementById("video-fallback");
    if (!video) return;

    video.addEventListener(
        "error",
        () => {
            video.classList.add("is-hidden");
            if (fallback) fallback.classList.remove("is-hidden");
        },
        true,
    );
}

async function initLatestRelease() {
    const heroBtn = document.getElementById("hero-download-btn");
    const heroLabel = document.getElementById("hero-download-label");
    const navBtn = document.getElementById("nav-download-btn");
    const versionTag = document.getElementById("nav-version-tag");
    const releaseMeta = document.getElementById("release-meta");
    const releaseLink = document.getElementById("video-release-link");

    try {
        const res = await fetch(
            "https://api.github.com/repos/ewasion137/QuireTWM/releases/latest",
            {
                headers: { Accept: "application/vnd.github+json" },
            },
        );
        if (!res.ok) return;
        const data = await res.json();

        if (data.tag_name && versionTag) {
            versionTag.textContent = data.tag_name.replace(/^v/i, "");
        }
        if (data.html_url && releaseLink) {
            releaseLink.href = data.html_url;
        }

        const assets = Array.isArray(data.assets) ? data.assets : [];
        const preferred =
            assets.find((a) => /\.exe$/i.test(a.name)) ||
            assets.find((a) => /\.msi$/i.test(a.name)) ||
            assets.find((a) => /\.zip$/i.test(a.name)) ||
            assets[0];

        if (preferred && preferred.browser_download_url) {
            if (heroBtn) heroBtn.href = preferred.browser_download_url;
            if (navBtn) navBtn.href = preferred.browser_download_url;
            if (heroLabel && data.tag_name) {
                heroLabel.textContent = `Download ${data.tag_name}`;
            }
            if (releaseMeta) {
                const sizeMb = (preferred.size / (1024 * 1024)).toFixed(2);
                releaseMeta.textContent = `${preferred.name} · ${sizeMb} MB · MIT License`;
            }
        }
    } catch (_) {
        // Keep static /releases/latest fallback URL
    }
}

document.addEventListener("DOMContentLoaded", () => {
    initTapeSimulator();
    initVideoPreview();
    initLatestRelease();
});
