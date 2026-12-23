
(() => {
  "use strict";

  const formatter = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  });

  let timer = null;
  let lastTime = "";

  function updateClock() {
    const now = formatter.format(new Date());

    if (now === lastTime) return;

    lastTime = now;

    document.querySelectorAll("[data-jst-clock]").forEach((clock) => {
      clock.textContent = now;
    });
  }

  function startClock() {
    if (timer !== null) return;

    updateClock();
    timer = window.setInterval(updateClock, 1000);
  }

  function stopClock() {
    if (timer === null) return;

    window.clearInterval(timer);
    timer = null;
  }

  // タブが非表示のときは時計を停止
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopClock();
    } else {
      startClock();
    }
  });

  // SPAのページ遷移後にも時計を更新
  window.addEventListener("hashchange", updateClock);

  // app.jsがページを生成した直後にも時計を更新
  const observer = new MutationObserver(() => {
    updateClock();
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });

  startClock();
})();
