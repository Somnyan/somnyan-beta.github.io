
(() => {
  "use strict";

  /* =========================================================
     SOMNYAN IN-TER-FACE
     Lightweight Music Player =^ ^=
  ========================================================= */

  // 01. Elements and configuration

  const config = window.SOMNYAN_CONFIG || {};

  const audio = document.getElementById("radio-audio");
  const play = document.getElementById("play-button");
  const volume = document.getElementById("volume");

  const artworkWrap = document.querySelector(".artwork-wrap");
  const program = document.getElementById("program-name");
  const trackLine = document.getElementById("track-line");
  const status = document.getElementById("player-status");

  if (!audio || !play) return;

  const API_URL =
    "https://a3.asurahosting.com/api/nowplaying/somnyan_in-ter-face";

  const STREAM_URL =
    config.streamUrl ||
    "https://a3.asurahosting.com/listen/somnyan_in-ter-face/radio.mp3";

  const REFRESH_MS = 1000;

  const MARQUEE_GAP = 48;
  const MARQUEE_SPEED = 35;
  const MARQUEE_MIN_DURATION = 8;

  const DEFAULT_VOLUME = 0.5;

  let refreshTimer = null;
  let fetching = false;
  let playRequestId = 0;

  let lastArtwork = "";
  let artwork = null;
  let pendingArtwork = null;
  let currentMediaMetadata = null;


  // 02. Helpers

  function setStatus(message) {
    if (status) status.textContent = message;
  }

  function safeText(value, fallback) {
    return typeof value === "string" && value.trim()
      ? value.trim()
      : fallback;
  }


  // 03. Volume

  function loadVolume() {
    try {
      const saved = localStorage.getItem("somnyan-volume");

      if (saved === null) return DEFAULT_VOLUME;

      const value = Number(saved);

      if (Number.isFinite(value) && value >= 0 && value <= 1) {
        return value;
      }
    } catch {}

    return DEFAULT_VOLUME;
  }

  function saveVolume(value) {
    try {
      localStorage.setItem("somnyan-volume", String(value));
    } catch {}
  }

  // 音量だけ復元。自動再生はしない。
  audio.volume = loadVolume();
  audio.muted = false;
  audio.preload = "none";

  if (volume) {
    volume.value = String(audio.volume);

    volume.addEventListener("input", () => {
      const value = Number(volume.value);

      if (!Number.isFinite(value)) return;

      audio.volume = Math.min(1, Math.max(0, value));
      saveVolume(audio.volume);
    });
  }

// 04. Media Session

  const mediaSession = navigator.mediaSession || null;

  function updateMediaPlaybackState() {
    if (!mediaSession) return;

    try {
     mediaSession.playbackState =
        audio.paused ? "paused" : "playing";
    } catch (error) {
     console.warn("Media playback state update failed:", error);
    }
  }

  function updateMediaMetadata(artist, title, playlist, artworkURL) {
  if (!mediaSession || typeof MediaMetadata === "undefined") return;

  const metadata = {
    title,
    artist,
    album: playlist,
    artwork: []
  };

  if (typeof artworkURL === "string" && artworkURL.trim()) {
    try {
      const image = new URL(artworkURL.trim());

      if (image.protocol === "https:") {
        metadata.artwork = [{
          src: image.href,
          sizes: "512x512"
        }];
      }
    } catch (error) {
      console.warn("Invalid artwork URL:", error);
    }
  }

  currentMediaMetadata = metadata;

  // 再生中なら即座に反映
  if (!audio.paused) {
    publishMediaMetadata();
  }
}

function publishMediaMetadata() {
  if (!mediaSession || !currentMediaMetadata) return;

  try {
    mediaSession.metadata = new MediaMetadata(currentMediaMetadata);
  } catch (error) {
    console.warn("Media metadata update failed:", error);
  }
}

  // OS側の再生・一時停止操作
  if (mediaSession && typeof mediaSession.setActionHandler === "function") {
    try {
      mediaSession.setActionHandler("play", () => {
        if (audio.paused) {
          startPlayback();
        } else {
          audio.muted = false;
          updatePlaybackStatus();
        }
      });

      mediaSession.setActionHandler("pause", () => {
        if (!audio.paused) {
          audio.muted = true;
          updatePlaybackStatus();
        }
      });
    } catch (error) {
      console.warn("Media action handler setup failed:", error);
    }
  }


  // 04. Playback and mute

  function updatePlayButton() {
    const paused = audio.paused;
    const muted = audio.muted;

    // 停止中またはミュート中は再生マークを表示
    play.textContent = paused || muted ? "▶" : "Ⅱ";

    let label = "Play radio";

    if (!paused) {
      label = muted ? "Unmute radio" : "Mute radio";
    }

    play.setAttribute("aria-label", label);
  }

  

  function updatePlaybackStatus() {
    if (audio.paused) {
      setStatus("PAUSED");
    } else if (audio.muted) {
      setStatus("MUTED");
    } else {
      setStatus("LIVE");
    }

    updatePlayButton();
    updateMediaPlaybackState();
  }


function startPlayback() {
  if (!audio.src) {
    audio.src = STREAM_URL;
  }

  // Safari向け：再生操作時にセッションを初期化
  if (mediaSession) {
    try {
      mediaSession.playbackState = "none";
      publishMediaMetadata();
    } catch (error) {
      console.warn("Media session initialization failed:", error);
    }
  }

  audio.muted = false;

  const requestId = ++playRequestId;

  setStatus("CONNECTING");
  updatePlayButton();

  audio.play()
    .then(() => {
      if (requestId !== playRequestId) return;
      publishMediaMetadata();
      updatePlaybackStatus();
    })
    .catch((error) => {
      if (requestId !== playRequestId) return;

      console.warn("Radio playback failed:", error);

      if (error.name === "NotAllowedError") {
        setStatus("TAP TO LISTEN");
      } else {
        setStatus("PLAYBACK ERROR");
      }

      updatePlayButton();
    });
}

  function toggleMute() {
    // まだ再生していない場合は、最初の再生を開始
    if (audio.paused) {
      startPlayback();
      return;
    }

    // 再生中はストリームを止めず、音声だけ切り替える
    audio.muted = !audio.muted;

    updatePlaybackStatus();
  }

  play.addEventListener("click", toggleMute);

  audio.addEventListener("playing", () => {
    publishMediaMetadata();
    updatePlaybackStatus();
  });

  audio.addEventListener("pause", updatePlaybackStatus);

  audio.addEventListener("waiting", () => {
    setStatus("BUFFERING");
  });

  audio.addEventListener("error", () => {
    console.warn("Radio stream error:", audio.error);
    setStatus("STREAM ERROR");
    updatePlayButton();
  });

  


  // 05. Marquee

  function renderMarquee(element) {
    if (!element) return;

    const text = element.dataset.marqueeText || "";

    element.classList.remove("is-marquee");
    element.replaceChildren();
    element.style.removeProperty("--marquee-duration");

    if (!text) return;

    const track = document.createElement("span");
    track.className = "marquee-track";

    const first = document.createElement("span");
    first.textContent = text;

    track.appendChild(first);
    element.appendChild(track);

    if (first.scrollWidth <= element.clientWidth + 1) return;

    const second = first.cloneNode(true);
    second.setAttribute("aria-hidden", "true");
    track.appendChild(second);

    const distance = first.scrollWidth + MARQUEE_GAP;

    const duration = Math.max(
      MARQUEE_MIN_DURATION,
      distance / MARQUEE_SPEED
    );

    element.style.setProperty("--marquee-duration", `${duration}s`);
    element.classList.add("is-marquee");
  }

  function setMarqueeText(element, value) {
    if (!element) return;

    const text = String(value ?? "").trim();

    if (element.dataset.marqueeText === text) return;

    element.dataset.marqueeText = text;
    renderMarquee(element);
  }

  if (typeof ResizeObserver !== "undefined") {
    const marqueeObserver = new ResizeObserver((entries) => {
      entries.forEach(({ target }) => renderMarquee(target));
    });

    [program, trackLine].forEach((element) => {
      if (element) marqueeObserver.observe(element);
    });
  }

  setMarqueeText(program, "SOMNYAN ROTATION");
  setMarqueeText(trackLine, "Waiting for signal...");


  // 06. Artwork

  function updateArtwork(url) {
    if (!artworkWrap) return;

    let imageURL = "";

    if (typeof url === "string" && url.trim()) {
      try {
        const parsed = new URL(url.trim());

        if (parsed.protocol === "https:") {
          imageURL = parsed.href;
        }
      } catch {}
    }

    if (imageURL === lastArtwork) return;

    lastArtwork = imageURL;

    artwork?.remove();
    artwork = null;

    if (pendingArtwork) {
      pendingArtwork.onload = null;
      pendingArtwork.onerror = null;
      pendingArtwork = null;
    }

    if (!imageURL) {
      artworkWrap.classList.remove("is-loading");
      return;
    }

    artworkWrap.classList.add("is-loading");

    const image = new Image();

    image.id = "artwork";
    image.alt = "Current track artwork";
    image.decoding = "async";
    image.fetchPriority = "low";

    pendingArtwork = image;

    image.onload = () => {
      if (pendingArtwork !== image) return;

      artworkWrap.replaceChildren(image);

      artwork = image;
      pendingArtwork = null;

      artworkWrap.classList.remove("is-loading");
    };

    image.onerror = () => {
      if (pendingArtwork !== image) return;

      pendingArtwork = null;
      artworkWrap.classList.remove("is-loading");
    };

    image.src = imageURL;
  }


  // 07. Now Playing API

  async function updateNowPlaying() {
    if (fetching) return;

    fetching = true;

    try {
      const response = await fetch(API_URL, {
        cache: "no-store"
      });

      if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
      }

      const data = await response.json();

      const nowPlaying = data.now_playing || {};
      const song = nowPlaying.song || {};

      const artist = safeText(song.artist, "Unknown artist");
      const title = safeText(song.title, "Unknown track");
      const playlist = safeText(nowPlaying.playlist, "SOMNYAN RADIO");


  setMarqueeText(program, playlist);
  setMarqueeText(trackLine, `♪ ${artist} — ${title}`);

  updateArtwork(song.art);

  // スマホのロック画面などに楽曲情報を送信
  updateMediaMetadata(
    artist,
    title,
    playlist,
    song.art
  );

    } catch (error) {
      console.warn("Now Playing unavailable:", error);
    } finally {
      fetching = false;
    }
  }


  // 08. Refresh scheduler

  function stopRefresh() {
    if (refreshTimer !== null) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
  }

  function scheduleRefresh() {
    stopRefresh();

    if (document.visibilityState !== "visible") return;

    refreshTimer = setTimeout(async () => {
      await updateNowPlaying();
      scheduleRefresh();
    }, REFRESH_MS);
  }


  // 09. Visibility

  document.addEventListener("visibilitychange", () => {
    stopRefresh();

    if (document.visibilityState === "visible") {
      updateNowPlaying().then(scheduleRefresh);
    }
  });


  // 10. Initial load

  // 自動再生はせず、再生ボタンを待つ
  setStatus("READY");
  updatePlayButton();

  updateNowPlaying().then(scheduleRefresh);

})();
