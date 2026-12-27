(() => {
  "use strict";

  /* =========================================================
     SOMNYAN IN-TER-FACE
     Main application =^ ^=
  ========================================================= */

  const config = window.SOMNYAN_CONFIG || {};
  const outlet = document.getElementById("page-content");


  if (!outlet) {
    console.error("Somnyan: #page-content not found.");
    return;
  }

  if ("scrollRestoration" in history) {
    history.scrollRestoration = "manual";
  }

  /* 01. Utilities
  --------------------------------------------------------- */

  const HTML_ESCAPES = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  };

  const escapeHTML = value =>
    String(value ?? "").replace(
      /[&<>"']/g,
      char => HTML_ESCAPES[char]
    );

  const safeURL = value => {
    if (typeof value !== "string" || !value.trim()) {
      return null;
    }

    try {
      const url = new URL(value.trim(), location.href);

      return ["http:", "https:"].includes(url.protocol)
        ? url.href
        : null;
    } catch {
      return null;
    }
  };

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );
  

/* =========================================================
   SCHEDULE API
   ========================================================= */

const SCHEDULE_API =
  config.scheduleApiUrl ||
  "https://a3.asurahosting.com/api/station/299/schedule";


const JST = "Asia/Tokyo";

const DAY_NAMES = [
  "SUNDAY 日曜日",
  "MONDAY 月曜日",
  "TUESDAY 火曜日",
  "WEDNESDAY 水曜日",
  "THURSDAY 木曜日",
  "FRIDAY 金曜日",
  "SATURDAY 土曜日"
];

const DAY_JP = [
  "日曜日",
  "月曜日",
  "火曜日",
  "水曜日",
  "木曜日",
  "金曜日",
  "土曜日"
];


/* JST date */

function getJSTDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: JST,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);

  const result = {};

  parts.forEach(part => {
    result[part.type] = part.value;
  });

  return {
    year: Number(result.year),
    month: Number(result.month),
    day: Number(result.day)
  };
}


function dateKey(date) {
  return [
    date.year,
    String(date.month).padStart(2, "0"),
    String(date.day).padStart(2, "0")
  ].join("-");
}


function addDays(date, amount) {
  const d = new Date(
    Date.UTC(date.year, date.month - 1, date.day + amount)
  );

  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate()
  };
}


function getWeekRange() {
  const today = getJSTDateParts();

  return {
    start: dateKey(today),
    end: dateKey(addDays(today, 7)),
    startDate: today
  };
}


/* Time formatting */

function formatScheduleTime(timestamp) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: JST,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).format(new Date(timestamp * 1000));
}


function getScheduleDate(timestamp) {
  return getJSTDateParts(new Date(timestamp * 1000));
}


/* Render schedule */

function renderSchedule(entries, container = document.querySelector("[data-schedule-week]")) {

  if (!container) return;

  const now = Date.now() / 1000;
  const range = getWeekRange();

  // 24時間の時間軸（JST）
  const HOUR_HEIGHT = 96;
  const DAY_SECONDS = 24 * 60 * 60;
  const JST_OFFSET = 9 * 60 * 60;

  const days = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(range.startDate, index);

    const start = Date.UTC(
      date.year,
      date.month - 1,
      date.day
    ) / 1000 - JST_OFFSET;

    return {
      date,
      key: dateKey(date),
      start,
      end: start + DAY_SECONDS,
      entries: []
    };
  });

  // 番組を各日の時間軸に分割して配置
  entries.forEach(entry => {

    const start = Number(entry.start_timestamp);
    const end = Number(entry.end_timestamp);

    if (!Number.isFinite(start) || !Number.isFinite(end)) return;
    if (end <= start) return;

    days.forEach(day => {

      const segmentStart = Math.max(start, day.start);
      const segmentEnd = Math.min(end, day.end);

      if (segmentEnd <= segmentStart) return;

      const startMinutes = (segmentStart - day.start) / 60;
      const durationMinutes = (segmentEnd - segmentStart) / 60;

      const isLive = start <= now && now < end;

      day.entries.push({
        title: entry.title || entry.name || "Untitled Programme",
        start: segmentStart,
        end: segmentEnd,
        top: (startMinutes / 1440) * 100,
        height: (durationMinutes / 1440) * 100,
        isLive,
        continues: start < day.start,
        continuesNext: end > day.end
      });

    });

  });

  // 各日の番組を開始時刻順に並べる
  days.forEach(day => {
    day.entries.sort((a, b) => a.start - b.start);
  });

  // 時刻ラベル
  const hourLabels = Array.from({ length: 24 }, (_, hour) => `
    <span
      class="schedule-hour-label"
      style="top: ${hour * HOUR_HEIGHT}px"
    >${String(hour).padStart(2, "0")}:00</span>
  `).join("");

  container.innerHTML = days.map(day => {

    const dateObject = new Date(
      Date.UTC(day.date.year, day.date.month - 1, day.date.day)
    );

    const weekday = dateObject.getUTCDay();

    const monthDay = new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC"
    }).format(dateObject).toUpperCase();

    const isToday = dateKey(getJSTDateParts()) === day.key;

    const items = day.entries.map(entry => {

      const title = escapeHTML(entry.title);

      const startTime = formatScheduleTime(entry.start);
      const endTime = formatScheduleTime(entry.end);

      return `
        <article
          class="schedule-item ${entry.isLive ? "is-live" : ""}"
          style="
            top: ${entry.top}%;
            height: ${entry.height}%;
          "
          title="${title}"
        >

          <div class="schedule-item-time">
            ${entry.continues ? "↳ " : ""}
            <time>${startTime}</time>
            <span>–</span>
            <time>${endTime}</time>
            ${entry.continuesNext ? " ↗" : ""}
          </div>

          <div class="schedule-item-info">
            <span class="schedule-item-title">${title}</span>

            ${entry.isLive
              ? `<span class="schedule-status">ON AIR</span>`
              : ""
            }
          </div>

        </article>
      `;

    }).join("");

    return `
      <section class="schedule-day ${isToday ? "is-today" : ""}">

        <header class="schedule-day-heading">
          <span class="schedule-day-name">${DAY_NAMES[weekday]}</span>
          <span class="schedule-day-date">${monthDay}</span>
        </header>

        <div class="schedule-day-items">

          <div class="schedule-timeline">

            <div class="schedule-hour-labels">
              ${hourLabels}
            </div>

            <div class="schedule-timeline-programmes">
              ${items || `
                <div class="schedule-empty">
                  NO PROGRAMME SCHEDULED
                </div>
              `}
            </div>

          </div>

        </div>

      </section>
    `;

  }).join("");

}


/* Fetch schedule */

async function initSchedule() {

  const container = document.querySelector("[data-schedule-week]");

  if (!container) return;

  const range = getWeekRange();

  // 前日から取得して、初日の深夜に続く番組も取得する
  const fetchStart = dateKey(addDays(range.startDate, -1));

  const url = new URL(SCHEDULE_API);

  url.searchParams.set("start", fetchStart);
  url.searchParams.set("end", range.end);

  try {

    const response = await fetch(url.toString(), {
      method: "GET",
      headers: {
        "Accept": "application/json"
      }
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();

    if (!Array.isArray(data)) {
      throw new Error("Invalid schedule data");
    }

    // ページを移動していた場合は古い表示を更新しない
    if (!container.isConnected) return;

    renderSchedule(data, container);

  } catch (error) {

    console.error("Schedule loading failed:", error);

    if (container.isConnected) {
      container.innerHTML = `
        <div class="schedule-error">
          <strong>SCHEDULE TEMPORARILY UNAVAILABLE</strong>
          <p>スケジュールを取得できませんでした。</p>
          <p>Please try again later.</p>
        </div>
      `;
    }

  }

}

  /* 02. Shared state
  --------------------------------------------------------- */

  let currentRoute = null;
  let renderSequence = 0;

  /* 03. Shared page components
  --------------------------------------------------------- */

  function englishJumpButton() {
    return `
      <button
        class="english-jump"
        type="button"
        data-english-jump
      >
        JUMP TO ENGLISH
        <span aria-hidden="true">↓</span>
      </button>
    `;
  }

  function setupEnglishJump() {
    const button = outlet.querySelector("[data-english-jump]");
    const target = outlet.querySelector("#english-content");

    if (!button || !target) return;

    button.addEventListener("click", () => {
      const targetTop =
        target.getBoundingClientRect().top + window.scrollY;

      window.scrollTo({
        top: targetTop - 180,
        behavior: reducedMotion.matches ? "auto" : "smooth"
      });
    });
  }


  

  /* 04. Artist Terms
  --------------------------------------------------------- */

  const artistTerms = {

    japanese: `
      <div class="language-tag">日本語</div>

      <h2>楽曲利用・権利ポリシー</h2>

      <p>
        Somnyan In-ter-faceは、音楽の権利者および創作者の権利を尊重し、適切な許諾またはライセンスに基づいて楽曲を放送します。
      </p>

      <p>
        本ポリシーは、当ラジオで放送する楽曲の選定、利用許諾、権利管理および放送停止の取り扱いについて定めるものです。
      </p>

      <h3>第1条　放送対象となる楽曲</h3>

      <p>
        当ラジオでは、以下のいずれかに該当し、必要な権利関係を確認できた音源を放送対象とします。
      </p>

      <ol>
        <li>アーティスト、レーベル、原盤権者その他の正当な権利者から、必要な利用許諾を得た音源。</li>
        <li>Creative Commons等のオープンライセンスに基づき、当ラジオでの利用が認められる音源。</li>
        <li>その他、適用される法律およびライセンスに基づき、必要な利用権限が確認できる音源。</li>
      </ol>

      <p>
        ジャンル、国籍、活動規模、所属の有無、制作手法などによる一律の制限は設けません。
      </p>

      <p>
        AIツールを制作過程で使用した楽曲についても、AIの使用のみを理由として放送対象から除外することはありません。楽曲の内容、権利関係および放送への適合性を確認したうえで選定します。
      </p>

      <h3>第2条　著作権管理団体等の管理楽曲</h3>

      <ol>
        <li>当ラジオでは、原則として、著作権管理団体またはその他の権利管理機関による管理対象となっている楽曲を放送対象外とします。</li>
        <li>ただし、対象楽曲に関する権利の管理範囲、権利者の許諾権限および必要な手続きを確認し、当ラジオでの配信に必要な許諾を適法に取得できた場合は、この限りではありません。</li>
        <li>管理団体等の制度に基づく例外申請、個別許諾その他の手続きが必要な場合は、当該手続きが完了したことを確認したうえで放送します。</li>
        <li>特定の権利者から許諾を得たことのみをもって、管理団体等が管理する他の権利についても許諾されたものとはみなしません。</li>
      </ol>

      <h3>第3条　必要な権利の確認</h3>

      <p>
        当ラジオは、楽曲を放送するにあたり、必要に応じて以下の権利関係を確認します。
      </p>

      <ol>
        <li>作詞・作曲等の著作権。</li>
        <li>録音された音源に関する原盤権その他の権利。</li>
        <li>歌唱・演奏等の実演に関する著作隣接権。</li>
        <li>音楽出版社、レーベル、管理団体その他の第三者が管理する権利。</li>
        <li>その他、当該音源のインターネット配信に必要な権利。</li>
      </ol>

      <p>
        楽曲を提供する者は、自身が必要な権利を保有していること、または必要な許諾を行う正当な権限を有していることを確認するものとします。
      </p>

      <h3>第4条　放送許諾の性質</h3>

      <ol>
        <li>当ラジオに対する放送許諾は、非独占的な利用許諾とします。</li>
        <li>放送許諾によって、著作権、原盤権、実演家の権利その他の権利が当ラジオまたは運営者に譲渡されることはありません。</li>
        <li>権利者は、当ラジオへの許諾後も、自身の楽曲を自由に販売、配信、公開、ライセンス供与、他の放送サービスへの提供その他の方法で利用できます。</li>
        <li>当ラジオは、許諾された利用範囲を超えて音源を利用しません。</li>
      </ol>

      <h3>第5条　許諾される利用範囲</h3>

      <p>
        個別の許諾に別段の定めがない限り、当ラジオへの許諾は、以下の利用に限定されます。
      </p>

      <ol>
        <li>Somnyan In-ter-faceのインターネットラジオにおけるリアルタイムのストリーミング配信。</li>
        <li>配信サーバーへの音源のアップロードおよび放送に必要な範囲での保存・複製。</li>
        <li>配信に必要な音声形式への変換、音量調整その他の技術的処理。</li>
        <li>放送に伴うアーティスト名、楽曲名、レーベル名等の表示。</li>
        <li>当ラジオの放送予定や活動を紹介するための、アーティスト名および楽曲名の告知。</li>
      </ol>

      <p>以下の利用は、別途明示的な許諾を得ない限り行いません。</p>

      <ul>
        <li>放送内容のアーカイブ化。</li>
        <li>オンデマンド配信。</li>
        <li>楽曲のダウンロード提供。</li>
        <li>楽曲のリミックス、編集、サンプリングその他の二次的な作品制作。</li>
        <li>楽曲音源を使用した広告・商業プロモーション。</li>
        <li>第三者への音源の提供または再許諾。</li>
      </ul>

      <h3>第6条　許諾期間および撤回</h3>

      <ol>
        <li>放送許諾は、個別の許諾に定めがない限り、権利者から撤回の申し出があるまで有効とします。</li>
        <li>権利者または正当な代理権限を有する者は、いつでも電子メール等によって放送停止を申し出ることができます。</li>
        <li>当ラジオは、申し出の内容および権限を確認したうえで、可能な限り速やかに対象楽曲の放送を停止し、プレイリストから削除します。</li>
        <li>技術上の理由によりサーバー上に残存する複製データについても、合理的な期間内に削除するよう努めます。</li>
        <li>放送停止および削除の申し出に対して、権利者に理由の説明や金銭的な負担を求めることはありません。</li>
      </ol>

      <h3>第7条　Creative Commons等のライセンス</h3>

      <ol>
        <li>Creative Commons等のオープンライセンスに基づく音源については、個別のライセンス条件を確認したうえで利用します。</li>
        <li>ライセンスの表示、作者の表示、リンクの掲載、改変の制限、非営利利用の条件、継承条件その他の義務を遵守します。</li>
        <li>ライセンス条件と当ラジオの運営形態が適合しない可能性がある場合は、権利者に直接確認するか、当該音源を放送対象外とします。</li>
        <li>Creative Commons等のライセンスが適用されていることだけをもって、音源に関係するすべての権利が許諾されているとはみなしません。</li>
      </ol>

      <h3>第8条　権利関係に関する申し出</h3>

      <ol>
        <li>権利者または正当な権限を有する代理人は、当ラジオで放送されている楽曲について、権利関係の確認、放送停止または削除を申し出ることができます。</li>
        <li>
          申し出には、可能な範囲で以下の情報を含めてください。
          <ul>
            <li>楽曲名およびアーティスト名</li>
            <li>申し出を行う者の氏名または組織名</li>
            <li>権利者との関係および申し出の権限</li>
            <li>問題となる権利または利用内容</li>
            <li>連絡先</li>
          </ul>
        </li>
        <li>当ラジオは、申し出の内容に応じて確認を行い、必要に応じて対象楽曲の一時停止または削除を行います。</li>
        <li>権利侵害の可能性があると判断した場合は、詳細な調査の完了を待たずに一時的な放送停止を行うことがあります。</li>
        <li>当ラジオは、個人運営のため、すべての申し出に対して即時の対応や個別の回答を保証するものではありません。ただし、権利侵害の具体的な申し出については、可能な限り速やかな確認と対応に努めます。</li>
      </ol>

      <h3>第9条　楽曲提供者への確認事項</h3>

      <p>楽曲を提供する者は、以下の事項を確認するものとします。</p>

      <ol>
        <li>提供する音源について、必要な利用許諾を行う権限を有していること。</li>
        <li>共同制作者、実演家、レーベル、音楽出版社その他の関係者の権利がある場合、必要な同意や許諾を得ていること。</li>
        <li>著作権管理団体等に委託している権利がある場合、その管理範囲と許諾可能な範囲を明らかにしていること。</li>
        <li>提供する音源が第三者の権利を不当に侵害するものではないこと。</li>
      </ol>

      <p>
        当ラジオは、提供者による申告だけに依存せず、必要に応じて権利関係を確認するよう努めます。
      </p>

      <h3>第10条　お問い合わせ</h3>

      <p>
        楽曲の提供、権利関係の確認、放送停止および削除の申し出は、以下の連絡先までご連絡ください。
      </p>

      <p>
        Somnyan In-ter-face<br>
        E-mail： somnyan.interface [at] gmail [dot] com 
      </p>

      <p>
        個人運営のため、返信までに時間を要する場合があります。
      </p>
    `,

    english: `
      <div class="language-tag">ENGLISH</div>

      <h2>Music & Rights Policy</h2>

      <p>
        Somnyan In-ter-face respects the rights of music creators and rights holders, and broadcasts music only on the basis of appropriate permissions or licenses.
      </p>

      <p>
        This policy sets out the principles governing music selection, permissions, rights management, and requests to stop broadcasting music on Somnyan In-ter-face.
      </p>

      <h3>Article 1 — Music Eligible for Broadcast</h3>

      <p>
        Somnyan In-ter-face may broadcast audio recordings that fall into one or more of the following categories, provided that the necessary rights have been confirmed:
      </p>

      <ol>
        <li>Recordings for which the necessary permissions have been obtained from the artist, record label, master rights holder, or other legitimate rights holder.</li>
        <li>Recordings whose use by Somnyan In-ter-face is permitted under open licenses such as Creative Commons.</li>
        <li>Other recordings for which the necessary rights of use have been confirmed in accordance with applicable laws and licenses.</li>
      </ol>

      <p>
        We do not impose blanket restrictions based on genre, nationality, the scale of an artist's activities, affiliation, or production methods.
      </p>

      <p>
        Music created with the use of AI tools during the production process will not be excluded from broadcast solely because AI tools were used. Such music will be considered based on its content, rights status, and suitability for broadcast.
      </p>

      <h3>Article 2 — Music Managed by Copyright Collecting Societies and Other Rights Management Organizations</h3>

      <ol>
        <li>As a general rule, music managed by copyright collecting societies or other rights management organizations is not eligible for broadcast.</li>
        <li>However, this restriction does not apply where the scope of rights managed in relation to the music, the rights holder's authority to grant permission, and any required procedures have been confirmed, and the necessary permissions for streaming by Somnyan In-ter-face have been lawfully obtained.</li>
        <li>Where an exception application, individual permission, or other procedure under the rules of a collecting society or rights management organization is required, the music will only be broadcast after that procedure has been completed and confirmed.</li>
        <li>Permission obtained from a particular rights holder does not imply that permission has also been obtained for other rights managed by a collecting society or other rights management organization.</li>
      </ol>

      <h3>Article 3 — Verification of Required Rights</h3>

      <p>
        When broadcasting music, Somnyan In-ter-face will verify the following rights as necessary:
      </p>

      <ol>
        <li>Copyright in the musical composition and lyrics.</li>
        <li>Master rights and other rights relating to the recorded audio.</li>
        <li>Neighboring rights relating to performances, including singing and instrumental performances.</li>
        <li>Rights managed by music publishers, record labels, collecting societies, or other third parties.</li>
        <li>Any other rights required for the online streaming of the recording.</li>
      </ol>

      <p>
        Anyone submitting music must confirm that they own the necessary rights or have the legitimate authority to grant the permissions required for its use.
      </p>

      <h3>Article 4 — Nature of the Broadcast Permission</h3>

      <ol>
        <li>Permission granted to Somnyan In-ter-face is non-exclusive.</li>
        <li>Granting broadcast permission does not transfer copyright, master rights, performers' rights, or any other rights to Somnyan In-ter-face or its operator.</li>
        <li>Rights holders remain free to sell, distribute, publish, license, provide their music to other broadcasting services, or otherwise use their music after granting permission to Somnyan In-ter-face.</li>
        <li>Somnyan In-ter-face will not use recordings beyond the scope of the permission granted.</li>
      </ol>

      <h3>Article 5 — Scope of Permitted Use</h3>

      <p>
        Unless otherwise specified in an individual permission agreement, permission granted to Somnyan In-ter-face is limited to the following uses:
      </p>

      <ol>
        <li>Real-time streaming on the Somnyan In-ter-face internet radio service.</li>
        <li>Uploading recordings to the streaming server and storing or reproducing them to the extent necessary for broadcasting.</li>
        <li>Technical processing required for streaming, including audio format conversion and volume adjustment.</li>
        <li>Displaying artist names, track titles, record label names, and related information in connection with broadcasts.</li>
        <li>Announcing artist names and track titles in order to introduce the radio schedule and activities of Somnyan In-ter-face.</li>
      </ol>

      <p>
        The following uses will not be made without separate, explicit permission:
      </p>

      <ul>
        <li>Creating archives of broadcast content.</li>
        <li>On-demand streaming.</li>
        <li>Making tracks available for download.</li>
        <li>Remixing, editing, sampling, or otherwise creating derivative works using the music.</li>
        <li>Using music recordings in advertising or commercial promotions.</li>
        <li>Providing recordings to third parties or sublicensing them.</li>
      </ul>

      <h3>Article 6 — Duration and Withdrawal of Permission</h3>

      <ol>
        <li>Unless otherwise specified in an individual permission agreement, broadcast permission remains valid until the rights holder requests its withdrawal.</li>
        <li>Rights holders, or persons with legitimate authority to represent them, may request that broadcasting be stopped at any time by email or other means of electronic communication.</li>
        <li>After verifying the content of the request and the authority of the person making it, Somnyan In-ter-face will stop broadcasting the relevant music and remove it from the playlist as promptly as reasonably possible.</li>
        <li>We will also make reasonable efforts to delete any remaining copies stored on our servers within a reasonable period of time, taking technical limitations into account.</li>
        <li>Rights holders will not be required to provide a reason or bear any financial cost when requesting that broadcasting be stopped or recordings be deleted.</li>
      </ol>

      <h3>Article 7 — Creative Commons and Other Open Licenses</h3>

      <ol>
        <li>Recordings made available under Creative Commons or other open licenses will be used only after the applicable license terms have been reviewed.</li>
        <li>We will comply with applicable obligations, including license notices, attribution, links, restrictions on modifications, non-commercial use conditions, and share-alike requirements.</li>
        <li>If the license terms may not be compatible with the operation of Somnyan In-ter-face, we will either seek direct confirmation from the rights holder or exclude the recording from broadcast.</li>
        <li>The fact that a recording is covered by a Creative Commons or other open license does not automatically mean that all rights relating to that recording have been cleared.</li>
      </ol>

      <h3>Article 8 — Rights-Related Requests</h3>

      <ol>
        <li>Rights holders or their duly authorized representatives may request verification of rights, suspension of broadcasting, or removal of music broadcast by Somnyan In-ter-face.</li>
        <li>
          Where possible, requests should include the following information:
          <ul>
            <li>Track title and artist name.</li>
            <li>Name of the person or organization making the request.</li>
            <li>Their relationship to the rights holder and the basis of their authority to make the request.</li>
            <li>The rights or uses in question.</li>
            <li>Contact information.</li>
          </ul>
        </li>
        <li>Somnyan In-ter-face will review each request according to its contents and may temporarily suspend or remove the relevant music where necessary.</li>
        <li>If a potential rights infringement is identified, we may temporarily stop broadcasting the music without waiting for a full investigation to be completed.</li>
        <li>As Somnyan In-ter-face is independently operated by an individual, we cannot guarantee immediate action or an individual response to every request. However, we will make every reasonable effort to review and respond to specific claims of rights infringement as promptly as possible.</li>
      </ol>

      <h3>Article 9 — Confirmation by Music Submitters</h3>

      <p>Anyone submitting music must confirm that:</p>

      <ol>
        <li>They have the authority to grant the necessary permissions for the submitted recording.</li>
        <li>Where rights belong to co-creators, performers, record labels, music publishers, or other parties, all necessary consents and permissions have been obtained.</li>
        <li>Where any rights have been entrusted to a copyright collecting society or other rights management organization, the scope of its management and the extent of the permissions that can be granted have been clearly identified.</li>
        <li>The submitted recording does not unlawfully infringe the rights of any third party.</li>
      </ol>

      <p>
        Somnyan In-ter-face will not rely solely on declarations made by submitters and will make reasonable efforts to verify rights where necessary.
      </p>

      <h3>Article 10 — Contact</h3>

      <p>
        For music submissions, rights-related inquiries, and requests to stop broadcasting or remove recordings, please contact us at:
      </p>

      <p>
        Somnyan In-ter-face<br>
        E-mail: somnyan.interface [at] gmail [dot] com 
      </p>

      <p>
        As Somnyan In-ter-face is independently operated by an individual, replies may take some time.
      </p>
    `
  };

  /* 05. Page templates
  --------------------------------------------------------- */

  const pages = {

    /* HOME */

    home: () => `
      <section class="home-hero">

        <img
          class="home-cat"
          src="./assets/somnyan-home-cat.webp"
          width="1333"
          height="1333"
          alt=""
          aria-hidden="true"
          data-home-cat
        >

        <h1 class="hero-title">
          SOMNYAN<br>
          <span>IN-TER-FACE</span>
        </h1>

        <div class="hero-kicker">
          INTERNET RADIO STATION <br>BASED IN JAPAN
        </div>

      </section>


    `,

    /* ABOUT */

    about: () => `
      <div class="page-heading">
        <h1>ABOUT</h1>
        <p>WHO WE ARE / 私たちについて</p>
      </div>

      ${englishJumpButton()}

      <section>

        <div class="panel-grid">

          <article class="panel">
            <div class="language-tag">日本語</div>
            <h2>私たちの理念</h2>
            <h3>インディペンデントアーティストのためのラジオ</h3>

            <p>
              Somnyan In-ter-faceは、日本を拠点とする独立系インターネットラジオであり、音楽、アイデア、そして人々が交差する、小さな独立したターミナルです。<br>

              私たちは、ジャンル、国境、活動規模、既存の音楽産業の枠組みにとらわれず、世界各地のさまざまな音楽を紹介します。<br>

              Somnyan In-ter-faceは、アーティストが自身の作品に対する権利や創作上の自由を保ちながら、新しいリスナーや他のアーティストと出会うための場所として運営されています。<br>

              放送される音楽は、権利者からの直接許諾、または適用されるオープンライセンスに基づいて選ばれます。<br><br>

              24時間毎日音楽を放送します。<br> 広告もスポンサーもありません。<br> ただ音楽が流れ続ける場所です。<br><br>

              私たちは独立した音楽活動には独立したまま繋がれる場所が必要だと考えています。<br>Somnyan In-ter-faceは、個人によって独立運営されている非営利の放送プロジェクトです。<br>運営は個人の時間と労力、そして活動を応援してくださる方々の支援によって成り立っています。<br>

              音楽が存在し、移動し、何かと出会うための場所をつくります。<br>
            </p>
          </article>

          <article class="panel" id="english-content">
            <div class="language-tag">ENGLISH</div>

            <h2>OUR STATEMENT</h2>
            <h3>Independent Radio for independent artists.</h3>

            <p>
              Somnyan In-ter-face is a Japan-based independent internet radio station and a small, independent hub where music, ideas and people intersect.<br> We introduce a diverse range of music from around the world, unconstrained by genre, national borders, scale of operation or the frameworks of the established music industry.<br> Somnyan In-ter-face operates as a space where artists can meet new listeners and fellow artists whilst retaining their rights to their work and their creative freedom. <br>The music broadcast is selected either with permission from the rights holders or under applicable open licences. <br>
              <br> We broadcast 24 hours a day, every day. <br>There are no adverts and no sponsors. <br>It is simply a place where the music keeps playing. <br><br>We believe that independent music initiatives need a space where they can remain independent whilst connecting with people. <br> Somnyan In-ter-face is a non-profit broadcasting project run independently by individuals. <br>Its operation relies on the time and effort of these individuals, as well as the support of those who back our activities. <br>We create a space for music to exist, to circulate, and to encounter other things.
            </p>
          </article>

        </div>

        <div class="panel">
          <p>MAKE SOMETHING. SEND IT OUT.</p>

          <a class="text-link" href="#submit">
            SUBMIT YOUR MUSIC ↗
          </a>
        </div>

      </section>
    `,

    
  /* SCHEDULE */

  schedule: () => {
    return `
      <div class="page-heading">
        <h1>SCHEDULE</h1>
        <p>PROGRAMMES / 放送スケジュール</p>
      </div>

      <section class="panel schedule-panel">

        <div class="schedule-intro">
          <span class="schedule-intro-text">
            WEEKLY SCHEDULE (JST)
          </span>

          <span class="schedule-clock">
            ---- IT'S
            <time data-jst-clock>00:00:00</time>
            JST RIGHT NOW
          </span>
        </div>

        <div class="schedule-content" data-schedule-week>
          <div class="schedule-loading">
            <span>LOADING WEEKLY SCHEDULE...</span>
          </div>
        </div>

      </section>

    `;
  },

    /* SUBMIT */

    submit: () => `
      <div class="page-heading">
        <h1>SUBMIT</h1>
        <p>FOR ARTISTS / アーティストの方へ</p>
      </div>

      ${englishJumpButton()}

      <section class="panel-grid">

        <article class="panel">
          <div class="language-tag">日本語</div>

          <h2>楽曲応募について</h2>

          <p>
            Somnyan In-ter-faceでは、独立して活動するアーティスト、レーベルからの楽曲提供を受け付けています。</p>
          <p><strong>☆必要な連絡が取れないケースが多いため、第三者のプロモーション業者、楽曲紹介代行業者、仲介サービスからの応募は受付対象外です。</strong></p>

          <p>
            MP3音源をメールに添付し、アーティスト名、楽曲名、作品やレーベルに関する情報、権利関係についての説明を添えてご連絡ください。
          </p>

          <p>
            受付はメールのみです。ウェブサイト上のフォームは設置していません。
          </p>

          <h3>送付先</h3>

          <p>
            E-mail:
            somnyan.interface [at] gmail [dot] com 
          </p>

          <h3>送っていただきたい情報</h3>

          <ul>
            <li>アーティスト名</li>
            <li>楽曲名</li>
            <li>音源ファイル（MP3推奨）</li>
            <li>レーベル名・作品情報（該当する場合）</li>
            <li>著作権・原盤権・実演に関する権利関係</li>
            <li>放送に必要な許諾を行う権限についての説明</li>
          </ul>

          <p>
            すべての応募に対して、採用や返信を保証するものではありません。個人運営のため、確認や返信に時間を要する場合があります。
          </p>

          <p>
            <strong>送信前に、以下の楽曲利用・権利ポリシーをご確認ください。返信にお時間をいただく場合があるので、お問合せ前にFAQもお読みください。</strong>
          </p>

          <a class="text-link" href="#artist-terms">
            楽曲利用・権利ポリシーを読む ↗
          </a>

          <a class="text-link" href="#faq">
            FAQを読む ↗
          </a>
        </article>

        <article class="panel" id="english-content">
          <div class="language-tag">ENGLISH</div>

          <h2>Send us your music</h2>

          <p>
            Somnyan In-ter-face welcomes music submissions from independent artists, labels and music professionals.</p>
            <p><strong>☆As we are often unable to make the necessary contact, applications from third-party promotion agencies, music promotion agents or intermediary services will not be accepted.</strong></p>

          <p>
            Please email us your audio MP3 file along with the artist name, track title, release or label information, and details regarding the relevant rights.
          </p>

          <p>
            Submissions are accepted by email only. We do not provide a submission form on this website.
          </p>

          <h3>Send your submission to</h3>

          <p>
            E-mail:
            somnyan.interface [at] gmail [dot] com 
          </p>

          <h3>Information to include</h3>

          <ul>
            <li>Artist name</li>
            <li>Track title</li>
            <li>Audio file (MP3 preferred)</li>
            <li>Label and release information, if applicable</li>
            <li>Details of copyright, master rights and performers' rights</li>
            <li>Confirmation that you have the authority to grant the necessary permissions</li>
          </ul>

          <p>
            We cannot guarantee that every submission will be selected or receive a reply. As this is an independently operated project, it may take some time for us to review submissions and respond.
          </p>

          <p>
            <strong>Please check the following our Music and Rights policy before sending your enquiry. As it may take some time for us to reply, please also read the FAQs before contacting us!! </strong>
          </p>

          <a class="text-link" href="#artist-terms">
            READ THE MUSIC & RIGHTS POLICY ↗
          </a>

          <a class="text-link" href="#faq">
            READ THE FAQ ↗
          </a>
        </article>

      </section>
    `,

    /* ARTIST TERMS */

    "artist-terms": () => `
      <div class="page-heading">
        <h1>ARTIST TERMS</h1>
        <p>MUSIC & RIGHTS POLICY / 楽曲利用・権利ポリシー</p>
      </div>

      ${englishJumpButton()}

      <section class="panel-grid">

        <article class="panel">
          ${artistTerms.japanese}
        </article>

        <article class="panel" id="english-content">
          ${artistTerms.english}
        </article>

      </section>

      <section class="panel">
        <p>
          楽曲の提供・権利関係のお問い合わせはこちら。
        </p>

        <p>
          For music submissions and rights-related enquiries:
        </p>

         somnyan.interface [at] gmail [dot] com 

        <a class="text-link" href="#submit">
          BACK TO SUBMISSION ↗
        </a>
      </section>
    `,

    /* FAQ */

    faq: () => {
      const groups = [
        {
          title: "ABOUT THE RADIO",
          subtitle: "私たちについて",
          questions: [
            [
              "Somnyan In-ter-faceとは何ですか？",
              "Somnyan In-ter-faceは、日本を拠点とする独立系インターネットラジオです。ジャンルや国境にとらわれず、世界各地のさまざまな音楽を24時間配信しています。",
              "What is Somnyan In-ter-face?",
              "Somnyan In-ter-face is an independent internet radio station based in Japan. It broadcasts a wide variety of music from around the world 24 hours a day, without being confined by genre or national borders."
            ],
            [
              "どのような方法で聴けますか？",
              "ウェブサイト上のプレイヤーのほか、対応する音楽プレイヤーを使用して聴くことができます。",
              "How can I listen to it?",
              "As well as using the player on the website, you can listen using a compatible music player. It also supports playlists in PLS and M3U formats.<a class=\"text-link\" href=\"https://a3.asurahosting.com/public/somnyan_in-ter-face/playlist.m3u\" download>DOWNLOAD M3U.</a> <a class=\"text-link\" href=\"https://a3.asurahosting.com/public/somnyan_in-ter-face/playlist.pls\" download>DOWNLOAD PLS.</a>"
            ],
            [
              "放送はいつ行われていますか？",
              "原則として24時間365日、ノンストップで放送しています。ただし、個人運営のため、メンテナンス、システム障害、運営者の事情などにより停止する場合があります。",
              "When are the programmes broadcast?",
              "As a general rule, we broadcast non-stop, 24 hours a day, 365 days a year. However, as this is a privately run service, it may be suspended due to maintenance, system failures or circumstances relating to the operator."
            ],
            [
              "どの国からでも聴けますか？",
              "原則として世界中からアクセスできます。ただし、通信環境や各地域のネットワーク制限などによって聴取できない場合があります。",
              "Can I listen to it from any country?",
              "In principle, the service can be accessed from anywhere in the world. However, you may be unable to listen depending on your connection or regional network restrictions."
            ],
            [
              "視聴に料金はかかりますか？",
              "いいえ。ラジオの視聴は無料です。会員登録も必要ありません。",
              "Is there a charge for listening?",
              "No. Listening to the radio is free. You do not need to register as a member."
            ],
            [
              "どのような音楽が放送されていますか？",
              "ジャンルや国籍による制限はありません。独立した環境で活動するアーティストやレーベルの音楽を大切にしています。",
              "What kind of music do you play?",
              "There are no restrictions based on genre or nationality. We place great value on music from artists and labels operating independently."
            ],
             [
              "番組のアーカイブは行っていますか？",
              "いいえ。放送はリアルタイム配信のみです。外部でのアーカイブや過去の放送音源のダウンロード提供は行っていません。",
              "Can I listen to archives?",
              "No. Broadcasts are available via live streaming only. We do not provide archives, on-demand playback or downloads of past broadcasts."
            ],
              [
              "外部プレイヤー用のプレイリストはダウンロードできますか？",
              "ウェブサイト上のプレイヤーのほか、対応する音楽プレイヤーを使用して聴くことができます。<a class=\"text-link\" href=\"https://a3.asurahosting.com/public/somnyan_in-ter-face/playlist.m3u\" download>DOWNLOAD M3U.</a> <a class=\"text-link\" href=\"https://a3.asurahosting.com/public/somnyan_in-ter-face/playlist.pls\" download>DOWNLOAD PLS.</a>",
              "Can I download playlists for external players?",
              "It also supports playlists in PLS and M3U formats.<a class=\"text-link\" href=\"https://a3.asurahosting.com/public/somnyan_in-ter-face/playlist.m3u\" download>DOWNLOAD M3U.</a> <a class=\"text-link\" href=\"https://a3.asurahosting.com/public/somnyan_in-ter-face/playlist.pls\" download>DOWNLOAD PLS.</a>"
            ]
          ]
        },
        {
          title: "FOR ARTISTS",
          subtitle: "アーティストの方へ",
          questions: [
            [
              "楽曲を応募することはできますか？",
              "はい。アーティスト、レーベル、音楽関係者からの楽曲提供を受け付けています。音源および権利関係に関する情報を添えて、メールでご連絡ください。すべての応募に対して採用や返信を保証するものではありません。",
              "Can I submit a track?",
              "Yes. We accept track submissions from artists, labels and music industry professionals. Please contact us by email, attaching the audio file and details regarding the rights. We cannot guarantee that every submission will be selected or receive a reply."
            ],
            [
              "AIを使用して制作した楽曲も応募できますか？",
              "はい。AIツールを使用していることだけを理由に、応募を拒否することはありません。制作方法よりも、楽曲そのものの内容やラジオとの相性を重視します。ただし、必要な権利関係が確認できることを条件とします。",
              "Can I submit tracks produced using AI?",
              "Yes. We will not reject a submission solely on the grounds that AI tools were used. We place greater emphasis on the content of the track itself and its suitability for radio than on the method of production. However, this is subject to confirmation that the necessary rights have been secured."
            ],
            [
              "日本のアーティスト以外も応募できますか？",
              "もちろんです。Somnyan In-ter-faceは日本を拠点としていますが、特定の国や地域に限定していません。世界中のアーティストやレーベルからの連絡を歓迎します。",
              "Can artists from outside Japan submit entries?",
              "Of course. Whilst Somnyan In-ter-face is based in Japan, we do not limit ourselves to any specific country or region. We welcome enquiries from artists and labels worldwide."
            ],
            [
              "放送に費用はかかりますか？",
              "いいえ。楽曲の応募、選曲および放送に対して料金を請求することはありません。また、放送に際してアーティストやレーベルに報酬をお支払いする仕組みも設けていません。",
              "Is there a fee for broadcast?",
              "No. We do not charge any fees for song submissions, selection or broadcast. Furthermore, we do not have a system in place to pay royalties to artists or labels for broadcasts."
            ],
          
            [
              "楽曲の著作権はどうなりますか？",
              "楽曲、録音音源および実演に関する権利は、それぞれの権利者に帰属します。Somnyan In-ter-faceへの放送許諾は非独占的なものであり、権利の譲渡を意味しません。アーティストやレーベルは、引き続き自身の作品を自由に利用・販売・配信できます。",
              "What happens to the copyright of the tracks?",
              "Rights relating to the tracks, sound recordings and performances remain with their respective rights holders. The licence granted to Somnyan In-ter-face for broadcast is non-exclusive and does not constitute a transfer of rights. Artists and labels may continue to freely use, sell and distribute their own works."
            ],
            [
              "著作権管理団体に登録している楽曲も放送できますか？",
              "原則として、著作権管理団体等による管理対象楽曲は放送していません。ただし、必要な権利の管理状況と許諾範囲を確認し、必要な手続きを完了した場合は例外的に放送することがあります。",
              "Can tracks registered with copyright management organisations be broadcast?",
              "As a general rule, we do not broadcast tracks managed by copyright management organisations or similar bodies. However, we may broadcast such tracks on an exceptional basis if we have verified the rights management status and scope of authorisation, and completed the necessary procedures."
            ],
            [
              "Creative Commonsの楽曲は放送できますか？",
              "はい。適用されるライセンスの条件を確認し、Somnyan In-ter-faceでの利用が認められる場合に放送します。ライセンスの種類によって条件が異なるため、すべてのCreative Commons楽曲が自動的に放送対象となるわけではありません。",
              "Can Creative Commons tracks be submitted?",
              "Yes. We will broadcast them provided we have verified the terms of the applicable licence and confirmed that their use on Somnyan In-ter-face is permitted. As conditions vary depending on the type of licence, not all Creative Commons tracks are automatically eligible for broadcast."
            ],
            [
              "自分の楽曲を放送から外してもらうことはできますか？",
              "はい。権利者または正当な権限を持つ代理人から連絡をいただければ、内容を確認したうえで放送停止・プレイリストからの削除に対応します。",
              "Can I have my own music removed from the broadcast?",
              "Yes. If you, as the rights holder or a duly authorised representative, contact us, we will verify the details and take action to suspend the broadcast or remove the track from the playlist."
            ],
            [
              "DistroKidなどの音楽配信代行サービスを利用している楽曲も応募できますか？",
"はい。DistroKidなどのディストリビューションサービスを利用していること自体は、放送の妨げになりません。ただし、配信代行サービスや関連サービスに放送・配信に関する権利を委託している場合は、必要な許諾を得られることを事前にご確認ください。",
"Can I submit tracks that are distributed via music distribution services such as DistroKid?",
"Yes. The fact that you are using a distribution service such as DistroKid does not in itself prevent the broadcast. However, if you have entrusted the rights relating to broadcasting and distribution to a distribution service or related service, please ensure in advance that you can obtain the necessary authorisation. "
            ],
            [
              "SoundExchangeやPPLなど、実演家の権利管理団体に登録している場合、放送できますか？",
"団体への登録のみを理由に、放送対象外となることはありません。ただし、団体に委託している権利の種類や管理地域によっては、個別の許諾が必要となる場合があります。応募の際は、登録団体と委託している権利の範囲をお知らせください。",
"If I am registered with a performers’ rights organisation such as SoundExchange or PPL, can I broadcast my music?",
"Registration with such an organisation alone does not disqualify you from broadcasting. However, depending on the type of rights you have entrusted to the organisation and the geographical area covered, individual authorisation may be required. When submitting your entry, please inform us of the organisation with which you are registered and the scope of the rights you have entrusted to them."
            ]
            

          ]
        },
        {
          title: "SUPPORT & CONTACT",
          subtitle: "運営・連絡について",
          questions: [
            [
              "放送された楽曲から収益は発生しますか？",
              "いいえ。広告、スポンサー、楽曲の販売や有料配信による収益はありません。Somnyan In-ter-faceは、音楽の放送から直接的な利益を得ることを目的としていません。",
              "Does broadcasting the music generate any revenue?",
              "No. There is no revenue from advertising, sponsorship, or the sale or paid distribution of music. Somnyan In-ter-face does not aim to derive direct profit from the broadcasting of music."
            ],
            [
              "広告やスポンサーはありますか？",
              "ありません。Somnyan In-ter-faceは広告やスポンサーに依存しない独立運営を基本としています。",
              "Do you have any adverts or sponsors?",
              "No. Somnyan In-ter-face operates on the principle of independence and does not rely on advertising or sponsors."
            ],
            [
              "問い合わせへの返信にはどれくらいかかりますか？",
              "個人運営のため、返信には時間がかかる場合があります。特に楽曲の確認や権利関係に関するお問い合わせについては、内容を確認するために時間をいただくことがあります。",
              "How long does it take to receive a reply to an enquiry?",
              "As this is a personally operated website,, replies may take some time. In particular, enquiries regarding the verification of music tracks or rights-related matters may require some time for us to review the details."

            ],
            [
              "ラジオが突然停止している場合は？",
              "個人運営のため、運営者の事情や外部サービスの障害などにより、予告なく放送が停止する場合があります。復旧や再開については、必要に応じてウェブサイトまたはSNSでお知らせします。",
              "What should I do if the radio suddenly stops?",
              "As this is a privately run service, broadcasts may be suspended without notice due to circumstances affecting the operator or faults with external services. We will provide updates regarding restoration or resumption via our website or social media as necessary."


            ],
            [
              "Somnyan In-ter-faceを支援する方法はありますか？",
              "ありがとうございます。ラジオの運営は個人の時間と費用によって支えられています。活動を応援していただける場合は、別サイトで販売しているオリジナルグッズの購入や、任意の寄付によって支援することができます。支援は完全に任意であり、視聴や楽曲応募の条件ではありません。グッズは作りたいから作ってるようなところがあります。",
              "Is there a way to support Somnyan In-ter-face?",
              "Thank you very much. The running of the radio programme is supported by individuals. If you would like to support our activities, you can do so by purchasing original merchandise sold on a separate website or by making a voluntary donation. Support is entirely voluntary and is not a condition for listening to the programme or submitting songs. We make the merchandise largely because we enjoy making it."
            ],
            [
              "なぜSomnyan In-ter-faceという名前なのですか？",
              "Somnia（夢）と猫をモチーフにしたインターフェイスであり、In-yer-face劇場のフィロソフィーに影響を受けたIndependent Terminal for Facetiousness(ふざけた独立ターミナル)だからです。",
              "Why is it called Somnyan In-ter-face?",
              "This is because it is an interface featuring motifs of somnia and cats(nyan), and is an ‘Independent Terminal for Facetiousness’influenced by the philosophy of In-yer-face theatre."
            ]
            
          ]
        }
      ];

      function renderQuestion(item) {
        return `
          <details class="faq-item">

            <summary>
              <span>Q.</span>

              <span class="faq-question">
                <b>${escapeHTML(item[0])}</b>
                <b class="faq-question-en">${escapeHTML(item[2])}</b>
              </span>

              <i aria-hidden="true">＋</i>
            </summary>

            <div class="faq-answer">
              <p>${item[1]}</p>
              <p class="english">${item[3]}</p>
            </div>

          </details>
        `;
      }

      return `
        <div class="page-heading">
          <h1>FAQ</h1>
          <p>FREQUENTLY ASKED QUESTIONS / よくある質問</p>
        </div>

        <section class="faq-list">

          ${groups.map(group => `
            <div class="faq-group">

              <div class="faq-group-heading">
                <h2>${escapeHTML(group.title)}</h2>
                <p>${escapeHTML(group.subtitle)}</p>
              </div>

              ${group.questions.map(renderQuestion).join("")}

            </div>
          `).join("")}

        </section>

        <a class="text-link" href="#artist-terms">
          READ THE MUSIC & RIGHTS POLICY ↗
        </a>
      `;
    },

    /* TERMS */

    terms: () => `
      <div class="page-heading">
        <h1>TERMS OF USE</h1>
        <p>TERMS & DISCLAIMER / 利用規約・免責事項</p>
      </div>

      ${englishJumpButton()}

      <section class="panel">

        <article class="panel">
          <div class="language-tag">日本語</div>

          <h2>利用規約</h2>

          <p>
            最終更新日：［2026年12月26日］
          </p>

          <p>
            本利用規約は、Somnyan In-ter-face（以下「当ラジオ」）が提供するウェブサイトおよびインターネットラジオ配信サービス（以下「本サービス」）の利用条件を定めるものです。

            本サービスを利用する方（以下「利用者」）は、本規約の内容を確認のうえ利用するものとします。
          </p>

          <h3>第1条　運営について</h3>

          <ol>
            <li>当ラジオは、日本を拠点として個人が独立運営するインターネットラジオです。</li>
            <li>本サービスは、特定の企業、放送事業者、音楽レーベル、著作権管理団体その他の団体によって運営されるものではありません。ただし、外部サービスを利用する場合があります。</li>
            <li>当ラジオは、広告掲載およびスポンサー契約を原則として行わず、音楽の放送から直接的な収益を得ることを目的としていません。</li>
          </ol>

          <h3>第2条　サービスの内容</h3>

          <ol>
            <li>本サービスは、インターネットを通じた音楽主体のストリーミング配信を提供します。</li>
            <li>放送内容は、運営者が事前に編成したプレイリストに基づきます。</li>
            <li>本サービスは、原則として24時間365日の連続配信を予定していますが、常時の稼働を保証するものではありません。</li>
            <li>本サービスは、リアルタイムのストリーミング配信を基本とし、放送内容のアーカイブ、オンデマンド再生および楽曲のダウンロード提供は行いません。</li>
            <li>配信は無料で利用できます。ただし、インターネット接続や利用者側の通信環境に必要な費用は利用者の負担となります。</li>
            <li>本サービスは、世界各地からのアクセスを想定していますが、すべての国・地域での利用可能性を保証するものではありません。</li>
          </ol>

          <h3>第3条　知的財産権</h3>

          <ol>
            <li>本サービスで放送される楽曲、音源、歌詞、アートワークその他の著作物に関する権利は、それぞれの権利者に帰属します。</li>
            <li>当ラジオは、権利者からの許諾または適用されるライセンスに基づき、必要な範囲で音源を利用します。</li>
            <li>本サービスの利用によって、利用者に楽曲や音源の著作権、原盤に関する権利その他の知的財産権が移転することはありません。</li>
            <li>利用者は、権利者の許可または法律上認められる場合を除き、配信音源を録音、複製、再配布、公開、販売またはその他の方法で二次利用してはなりません。</li>
            <li>当ラジオの名称、ロゴ、ウェブサイトのデザインおよび運営者が制作したコンテンツについても、権利者の許可なく無断で複製・転用することを禁止します。</li>
          </ol>

          <h3>第4条　禁止事項</h3>

          <p>利用者は、本サービスの利用にあたり、以下の行為を行ってはなりません。</p>

          <ol>
            <li>配信音源の無断録音、保存、再配布または販売。</li>
            <li>本サービスのサーバー、配信設備、ウェブサイトに対する不正アクセスや運営妨害。</li>
            <li>本サービスの正常な提供を妨げる行為。</li>
            <li>他者の著作権、著作隣接権、プライバシーその他の権利を侵害する行為。</li>
            <li>法令または公序良俗に反する行為。</li>
            <li>その他、運営者が本サービスの運営に不適切と判断する行為。</li>
          </ol>

          <h3>第5条　サービスの変更・停止・終了</h3>

          <ol>
            <li>運営者は、必要に応じて本サービスの内容、放送時間、プレイリスト、配信方法などを変更することがあります。</li>
            <li>メンテナンス、システム障害、外部サービスの停止、通信環境の問題、運営者の事情その他の理由により、予告なく配信を停止することがあります。</li>
            <li>運営者は、個人運営の事情により、本サービスを一時停止、長期間停止または終了することがあります。</li>
            <li>可能な場合はウェブサイト等を通じて変更や停止について告知しますが、すべての事前告知を保証するものではありません。</li>
          </ol>

          <h3>第6条　外部サービス</h3>

          <ol>
            <li>本サービスは、音声配信、ウェブサイトの公開、ネットワーク接続その他の機能に外部サービスを利用する場合があります。</li>
            <li>外部サービスの障害、仕様変更、利用条件の変更、サービス終了その他の事情によって、本サービスの一部または全部が利用できなくなる場合があります。</li>
            <li>外部サービスの利用については、各サービス提供者が定める規約およびプライバシーポリシーが適用される場合があります。</li>
          </ol>

          <h3>第7条　免責および責任の範囲</h3>

          <ol>
            <li>運営者は、本サービスの継続性、完全性、正確性、特定目的への適合性およびすべての環境での動作を保証しません。</li>
            <li>本サービスの利用または利用不能によって利用者に損害が発生した場合の運営者の責任は、適用される法令の範囲に従うものとします。</li>
            <li>運営者の故意または重大な過失による損害、その他法令上免責が認められない責任については、本条によって免除されません。</li>
            <li>利用者と第三者との間で発生した紛争について、運営者は法令上責任を負う場合を除き、当事者間での解決を基本とします。</li>
          </ol>

          <h3>第8条　規約の変更</h3>

          <p>
            運営者は、必要に応じて本規約を変更することがあります。変更後の規約は、ウェブサイト上に掲載した時点から適用されます。ただし、法令上必要な場合には、適切な告知その他の手続きを行います。
          </p>

          <h3>第9条　準拠法および管轄</h3>

          <ol>
            <li>本規約は、日本法を準拠法とします。</li>
            <li>本サービスに関して紛争が生じた場合は、適用される法令に従い、適切な管轄裁判所において解決するものとします。</li>
          </ol>

          <h3>第10条　お問い合わせ</h3>

          <p>
            本規約または本サービスに関するお問い合わせは、以下の連絡先までご連絡ください。
          </p>

          <p>
            運営：Somnyan In-ter-face<br>
            所在地：日本<br>
            連絡先：somnyan.interface [at] gmail [dot] com 
          </p>

          <p>
            個人運営のため、すべてのお問い合わせに回答できるとは限らず、返信までに時間を要する場合があります。
          </p>

          <h2>免責事項</h2>

          <p>
            Somnyan In-ter-faceは、個人によって運営される独立系インターネットラジオです。

            本サービスの利用にあたり、以下の事項をご確認ください。
          </p>

          <h3>1. 放送の継続性</h3>

          <p>
            当ラジオは、原則として24時間365日の配信を予定していますが、常時の稼働、通信の安定性およびサービスの継続を保証するものではありません。

            システム障害、メンテナンス、外部サービスの停止、通信障害、運営者の体調不良その他の事情により、予告なく放送が停止する場合があります。
          </p>

          <h3>2. 個人運営について</h3>

          <p>
            当ラジオは個人による運営であり、専任のスタッフやカスタマーサポート体制を有していません。

            お問い合わせへの返信、楽曲の確認、放送内容の更新などに時間を要する場合があります。また、運営者の事情により、これらの業務を一時的に行えない場合があります。
          </p>

          <h3>3. 放送内容について</h3>

          <p>
            放送内容およびプレイリストは、運営者の判断によって編成されます。

            楽曲の放送、放送期間、放送頻度および特定の時間帯での再生について、事前の保証はありません。

            また、放送内容がすべてのリスナーの嗜好、価値観または意見と一致することを保証するものではありません。
          </p>

          <h3>4. 権利関係について</h3>

          <p>
            当ラジオは、放送する音源について必要な許諾または適用されるライセンスの確認に努めています。

            ただし、権利関係の申告や管理情報に誤りがあった場合、または確認後に権利状況が変更された場合など、運営者の認識と実際の権利関係が異なる可能性があります。

            権利関係に問題があるとの申し出を受けた場合は、必要に応じて放送停止、削除その他の対応を行います。
          </p>

          <h3>5. 外部サービス</h3>

          <p>
            当ラジオは、外部のホスティングサービス、配信システム、ウェブサイト公開サービス、ネットワークサービス等を利用しています。

            これらのサービスの障害、仕様変更、利用制限、サービス終了その他の事情により、本サービスの利用に影響が生じる場合があります。

            外部サービスの提供者が定める利用条件やプライバシーポリシーについては、それぞれの提供者の案内をご確認ください。
          </p>

          <h3>6. 損害および責任</h3>

          <p>
            当ラジオの利用または利用不能によって生じた損害について、運営者は適用される法令上認められる範囲で責任を負うものとします。

            ただし、運営者の故意または重大な過失による損害、その他法令上免責が認められない責任については、この限りではありません。
          </p>

          <h3>7. 内容の変更</h3>

          <p>
            本免責事項は、必要に応じて変更される場合があります。変更後の内容はウェブサイト上に掲載します。
          </p>

          <p>
            お問い合わせ： somnyan.interface [at] gmail [dot] com 
          </p>
        </article>

        <article class="panel" id="english-content">
          <div class="language-tag">ENGLISH</div>

          <h2>Terms</h2>

          <p>
            Last updated: [26 December 2027]
          </p>

          <p>
            These Terms of Use set out the conditions for using the website and internet radio streaming service (hereinafter referred to as ‘the Service’) provided by Somnyan In-ter-face (hereinafter referred to as ‘this radio station’).

            Users of the Service (hereinafter referred to as ‘Users’) shall use the Service after confirming the contents of these Terms.
          </p>

          <h3>Article 1: Operation</h3>

          <ol>
            <li>This Radio is an internet radio station independently operated by an individual based in Japan.</li>
            <li>The Service is not operated by any specific company, broadcaster, music label, copyright management organisation or any other entity. However, external services may be utilised.</li>
            <li>As a general rule, this radio station does not carry advertisements or enter into sponsorship agreements, and does not aim to derive direct revenue from the broadcasting of music.</li>
          </ol>

          <h3>Article 2: Content of the Service</h3>

          <ol>
            <li>This Service provides music-centred streaming via the internet.</li>
            <li>The broadcast content is based on playlists compiled in advance by the operator.</li>
            <li>Whilst this service is scheduled to operate continuously 24 hours a day, 365 days a year, it does not guarantee uninterrupted operation.</li>
            <li>This service is based on real-time streaming and does not provide archives of broadcast content, on-demand playback or music downloads.</li>
            <li>The service is available free of charge. However, users are responsible for any costs associated with their internet connection and communication environment.</li>
            <li>Whilst this service is designed to be accessible from around the world, availability in all countries and regions is not guaranteed.</li>
          </ol>

          <h3>Article 3: Intellectual Property Rights</h3>

          <ol>
            <li>Rights relating to musical tracks, audio recordings, lyrics, artwork and other copyrighted works broadcast via this service belong to their respective rights holders.</li>
            <li>This radio station utilises audio recordings to the extent necessary, based on authorisation from the rights holders or applicable licences.</li>
            <li>Use of this service does not result in the transfer of copyright, master rights or any other intellectual property rights relating to musical works or audio recordings to the user.</li>
            <li>Users must not record, reproduce, redistribute, publish, sell or otherwise reuse the broadcast audio recordings, except where authorised by the rights holder or permitted by law.</li>
            <li>Unauthorised reproduction or reuse of this radio station’s name, logo, website design and content produced by the operator is also prohibited without the rights holder’s permission.</li>
          </ol>

          <h3>Article 4: Prohibited Acts</h3>

          <p>When using this service, users must not engage in the following acts.</p>

          <ol>
            <li>Unauthorised recording, saving, redistribution or sale of streamed audio.</li>
            <li>Unauthorised access to, or interference with, the Service’s servers, streaming equipment or website.</li>
            <li>Acts that hinder the normal provision of the Service.</li>
            <li>Acts that infringe the copyright, neighbouring rights, privacy or other rights of others.</li>
            <li>Acts that contravene laws and regulations or public order and morals.</li>
            <li>Any other acts deemed inappropriate for the operation of the Service by the operator.</li>
          </ol>

          <h3>Article 5: Changes, Suspension and Termination of the Service</h3>

          <ol>
            <li>The Operator may, as necessary, make changes to the content, broadcast times, playlists, distribution methods and other aspects of this Service.</li>
            <li>The Operator may suspend the Service without prior notice due to maintenance, system failures, the suspension of external services, problems with the communication environment, the Operator’s circumstances or other reasons.</li>
            <li>The Operator may temporarily suspend, suspend for an extended period, or terminate this Service due to personal circumstances.</li>
            <li>Where possible, notice of any changes or suspensions will be provided via the website or other means; however, the Operator does not guarantee that all such notice will be given in advance.</li>
          </ol>

          <h3>Article 6: External Services</h3>

          <ol>
            <li>This Service may utilise external services for audio streaming, website publication, network connectivity and other functions.</li>
            <li>Part or all of this Service may become unavailable due to faults in external services, changes to specifications, amendments to terms of use, service termination or other circumstances.</li>
            <li>The terms and conditions and privacy policies stipulated by each service provider may apply to the use of external services.</li>
          </ol>

          <h3>Article 7: Disclaimer and Scope of Liability</h3>

          <ol>
            <li>The Operator does not guarantee the continuity, completeness, accuracy, fitness for a particular purpose, or operation of this Service in all environments.</li>
            <li>The Operator’s liability for any damage incurred by a User as a result of the use or inability to use this Service shall be limited to the extent permitted by applicable laws and regulations.</li>
            <li>This Article shall not exempt the Operator from liability for damages resulting from the Operator’s wilful misconduct or gross negligence, or for any other liability for which exemption is not permitted under applicable laws and regulations.</li>
            <li>With regard to disputes arising between Users and third parties, the Operator shall, in principle, leave the resolution to the parties concerned, except where the Operator is liable under applicable laws and regulations.</li>
          </ol>

          <h3>Article 8: Amendments to the Terms and Conditions</h3>

          <p>
            The Operator may amend these Terms and Conditions as necessary. The amended Terms and Conditions shall apply from the time they are posted on the website. However, where required by law, the Operator shall provide appropriate notice or take other necessary procedures.
          </p>

          <h3>Article 9: Governing Law and Jurisdiction</h3>

          <ol>
            <li>These Terms and Conditions shall be governed by the laws of Japan.</li>
            <li>Any dispute arising in connection with the Service shall be resolved in the appropriate court of competent jurisdiction in accordance with applicable laws.</li>
          </ol>

          <h3>Article 10: Enquiries</h3>

          <p>
            Please direct any enquiries regarding these Terms and Conditions or the Service to the contact details below.
          </p>

          <p>
            Operator: Somnyan In-ter-face<br>
            Location: Japan<br>
            Contact:  somnyan.interface [at] gmail [dot] com 
          </p>

          <p>
            As this is a privately run service, we cannot guarantee that we will be able to respond to all enquiries, and it may take some time for us to reply.
          </p>

          <h2>Disclaimer</h2>

          <p>
            Somnyan In-ter-face is an independent internet radio station run by an individual.

            Please note the following points when using this service.
          </p>

          <h3>1. Continuity of Broadcasting</h3>

          <p>
            Whilst this radio station is scheduled to broadcast 24 hours a day, 365 days a year in principle, we do not guarantee continuous operation, stable connectivity or the continuity of the service.

            Broadcasts may be suspended without prior notice due to system failures, maintenance, the suspension of external services, communication faults, the operator’s ill health or other circumstances.
          </p>

          <h3>2. Regarding Individual Operation</h3>

          <p>
            This radio station is operated by an individual and does not have dedicated staff or a customer support system.

            It may take some time to respond to enquiries, verify tracks or update broadcast content. Furthermore, depending on the operator’s circumstances, these tasks may be temporarily suspended.
          </p>

          <h3>3. Regarding Broadcast Content</h3>

          <p>
            Broadcast content and playlists are curated at the operator’s discretion.

            No prior guarantee is given regarding the broadcast of specific tracks, broadcast periods, broadcast frequency or playback during specific time slots.

            Furthermore, we do not guarantee that the broadcast content will align with the tastes, values or opinions of all listeners.
          </p>

          <h3>4. Intellectual Property Rights</h3>

          <p>
            This radio station endeavours to obtain the necessary permissions or verify the applicable licences for the audio sources it broadcasts.

            However, there may be discrepancies between the operator’s understanding and the actual rights situation, for example, in the event of errors in rights declarations or management information, or if the rights status changes after verification.

            Should we receive a report of a rights-related issue, we will suspend broadcasting, remove the content or take other appropriate action as necessary.
          </p>

          <h3>5. External Services</h3>

          <p>
            This radio station utilises external hosting services, distribution systems, website publishing services, network services and similar services.

            The use of this service may be affected by disruptions to these services, changes to their specifications, usage restrictions, service termination or other circumstances.

            Please refer to the information provided by the respective providers regarding the terms of use and privacy policies set by the providers of external services.
          </p>

          <h3>6. Damages and Liability</h3>

          <p>
            The operator shall be liable for damages arising from the use of, or inability to use, this radio service to the extent permitted by applicable laws and regulations.

            However, this shall not apply to damages resulting from the operator’s wilful misconduct or gross negligence, or to any other liability for which exemption from liability is not permitted under law.
          </p>

          <h3>7. Changes to Content</h3>

          <p>
            This disclaimer may be amended as necessary. The amended version will be published on the website.
          </p>

          <p>
            Enquiries: somnyan.interface [at] gmail [dot] com 
          </p>
        </article>

      </section>
    `,

    /* Support */

    shop: () => {
      const shopURL = safeURL(config.shopUrl);

      return `
        <div class="page-heading">
          <h1>SUPPORT</h1>
          <p>SUPPORT OUR RADIO STATION / ご支援について</p>
        </div>

        <section class="panel">

          <p>
          We aim to be a non-profit radio station that stands together with independent artists.<br>
          If you share our vision, we would appreciate your donation for operating funds and to further develop this radio.<br>
          Donations will be used to sustain and expand the activities of this radio, such as server upgrades and site maintenance.<br>

          私たちは非営利であり、独立して活動するアーティストと共にあるラジオを目指しています。</br>
          私たちの理念に共感してくださるならば、このラジオを存続させるために運営資金のご寄付をいただけると幸いです。
          </p>

                <p><a
                  class="shop-button"
                  href="https://www.paypal.com/paypalme/somnyan" 
                  target="_blank" 
                  rel="noopener noreferrer">
                  CLICK HERE TO SUPPORT US ↗</a></p>

       
          


          <p>
            Would you like to show your love of music and cats by wearing our T-shirts and merchandise?<br>
            We’d be delighted if you found something you like.<br>
            ラジオのグッズも作っています。リンクからどうぞ。
          </p>

         

          ${
            shopURL
              ? `
                <a
                  class="shop-button"
                  href="${escapeHTML(shopURL)}"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  VIEW OUR MERCHANDISING ↗
                </a>
              `
              : ""
          }
          <br>
           <div class="merch-section">
            <iframe class="merch-items" frameborder="0" src="https://catfeeder.theshop.jp/items/169675666/widget" ></iframe>
            <iframe class="merch-items" frameborder="0" src="https://catfeeder.theshop.jp/items/169677687/widget" ></iframe>
            <iframe class="merch-items" frameborder="0" src="https://catfeeder.theshop.jp/items/169676736/widget" ></iframe>
            <iframe class="merch-items" frameborder="0" src="https://catfeeder.theshop.jp/items/169678400/widget" ></iframe>
            <iframe class="merch-items" frameborder="0" src="https://catfeeder.theshop.jp/items/169677268/widget" ></iframe>
            <iframe class="merch-items" frameborder="0" src="https://catfeeder.theshop.jp/items/169684790/widget/" ></iframe>
            <iframe class="merch-items" frameborder="0" src="https://catfeeder.theshop.jp/items/169676339/widget" ></iframe>
            <iframe class="merch-items" frameborder="0" src="https://catfeeder.theshop.jp/items/169675828/widget" ></iframe>
          </div>
        </section>
      `;
    }

  };

  /* 06. Navigation
  --------------------------------------------------------- */

  function getRoute() {
    const route = (location.hash || "#home")
      .slice(1)
      .toLowerCase();

    return Object.hasOwn(pages, route)
      ? route
      : "home";
  }

  function updateNavigation(route) {
    document.querySelectorAll("[data-route]").forEach(link => {
      const active = link.dataset.route === route;

      link.classList.toggle("active", active);

      if (active) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }

  function updateRobots(route) {
    let robots = document.querySelector('meta[name="robots"]');

    if (!robots) {
      robots = document.createElement("meta");
      robots.name = "robots";
      document.head.appendChild(robots);
    }

    robots.content = route === "submit"
      ? "noindex,nofollow"
      : "index,follow";
  }

  

  /* 07. Page transitions
  --------------------------------------------------------- */

  const CAT_OUT_DURATION = 650;
  const CAT_IN_DURATION = 450;

  /* Cat slides out horizontally */

  function animateCatOut() {
    const cat = outlet.querySelector("[data-home-cat]");



    const animation = cat.animate(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(150vw)" }
      ],
      {
        duration: CAT_OUT_DURATION,
        easing: "linear",
        fill: "forwards"
      }
    );

    return animation.finished.catch(() => {});
  }

  /* Create a temporary cat for incoming transition */

  function createIncomingCat() {
    const template = document.createElement("template");
    template.innerHTML = pages.home();

    const cat = template.content.querySelector("[data-home-cat]");

    if (!cat) return null;

    const layer = document.createElement("div");
    layer.className = "home-hero home-cat-transition-layer";
    layer.appendChild(cat);

    document.body.appendChild(layer);

    return { cat, layer };
  }

  /* Cat slides in horizontally */

  function animateCatIn(cat) {
    


    const animation = cat.animate(
      [
        { transform: "translateX(100vw)" },
        { transform: "translateX(0)" }
      ],
      {
        duration: CAT_IN_DURATION,
        easing: "linear",
        fill: "forwards"
      }
    );

    return animation.finished.catch(() => {});
  }

  /* Main render function */

  async function render() {
    const sequence = ++renderSequence;
    const route = getRoute();

    // Remove any unfinished temporary cat.
    document.querySelectorAll(".home-cat-transition-layer").forEach(layer => {
      layer.remove();
    });

    const isPageChange = currentRoute !== route;
    const isInitialRender = currentRoute === null;

    const leavingHome =
      currentRoute === "home" && route !== "home";

    const enteringHome =
      currentRoute !== null &&
      currentRoute !== "home" &&
      route === "home";

    // Cancel previous animations inside page content.
    outlet.getAnimations?.({ subtree: true }).forEach(animation => {
      animation.cancel();
    });

    /* HOME → another page */

    if (leavingHome) {
      await animateCatOut();

      if (sequence !== renderSequence) return;
    }

    /* Another page → HOME */

    else if (enteringHome) {
      const incomingCat = createIncomingCat();

      await animateCatIn(incomingCat?.cat);

      if (sequence !== renderSequence) {
        incomingCat?.layer.remove();
        return;
      }

      // Remove the temporary cat before rendering HOME.
      incomingCat?.layer.remove();
    }

    // Ignore outdated navigation requests.
    if (sequence !== renderSequence) return;

    // Render destination page.
    outlet.innerHTML = pages[route]();

    currentRoute = route;

    updateNavigation(route);
    updateRobots(route);

    if (currentRoute === "schedule") {
  initSchedule();
}

    // Reset scroll position.
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: "auto"
    });

    outlet.focus({ preventScroll: true });

    // Notify other scripts.
    window.dispatchEvent(
      new Event("somnyan:page-rendered")
    );

    setupEnglishJump();
  }

  /* 08. Initialization
  --------------------------------------------------------- */

  window.addEventListener("hashchange", render);

  render();

})();