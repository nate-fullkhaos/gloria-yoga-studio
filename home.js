/* Behaviour for every public page: menu, booking schedule, slideshow, scroll effects,
   review rail, class films. Each part only runs where its section exists. */
(() => {
  const BOOK_URL = "https://zohosecurepay.in/checkout/yiachpqm-qpbxptgtx6dac/Drop-In-Pass";
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const IST_OFFSET = 330 * 60000;
  const DAY_MS = 86400000;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([key, value]) => {
      if (key in node) node[key] = value;
      else node.setAttribute(key, value);
    });
    node.append(...children);
    return node;
  }

  const setAll = (name, value) => $$(`[data-next-${name}]`).forEach((node) => {
    if (node.textContent !== value) node.textContent = value;
  });

  /* ---------- Header and mobile menu ---------- */
  const header = $("[data-header]");
  const toggle = $("[data-nav-toggle]");
  function setMenu(open) {
    header.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
  }
  toggle.addEventListener("click", () => setMenu(!header.classList.contains("is-open")));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && header.classList.contains("is-open")) {
      setMenu(false);
      toggle.focus();
    }
  });

  /* ---------- Schedule ---------- */
  function minutes(label) {
    const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(label.trim());
    if (!match) return null;
    return ((Number(match[1]) % 12) + (/pm/i.test(match[3]) ? 12 : 0)) * 60 + Number(match[2]);
  }

  function parse(days) {
    return days.flatMap((day) => day.slots.map((slot) => {
      const [from, to] = slot.time.split(" - ");
      return { day: day.day, title: slot.title, mode: slot.mode, from, to, start: minutes(from), end: minutes(to) };
    })).filter((slot) => slot.start !== null && slot.end !== null);
  }

  const slotKey = (slot) => `${slot.day} ${slot.from}`;

  // Every weekly class at its next date, soonest first, on India Standard Time.
  // A class in session stays in the list until it ends.
  function occurrences(slots) {
    const ist = Date.now() + IST_OFFSET;
    const midnight = Math.floor(ist / DAY_MS) * DAY_MS;
    const found = new Map();
    for (let offset = 0; offset <= 7; offset += 1) {
      const date = new Date(midnight + offset * DAY_MS);
      slots.filter((slot) => slot.day === DAYS[date.getUTCDay()]).sort((x, y) => x.start - y.start).forEach((slot) => {
        const startAt = date.getTime() + slot.start * 60000;
        const endAt = date.getTime() + slot.end * 60000;
        if (ist < endAt && !found.has(slotKey(slot))) {
          found.set(slotKey(slot), { slot, date, live: ist >= startAt, wait: startAt - ist });
        }
      });
    }
    return [...found.values()];
  }

  const upcoming = (slots) => occurrences(slots)[0] || null;

  function remaining(ms) {
    const total = Math.floor(ms / 1000);
    const hours = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    if (hours) return `${hours}h ${String(mins).padStart(2, "0")}m`;
    return `${mins}m ${String(total % 60).padStart(2, "0")}s`;
  }

  function paintNext(slots) {
    const next = upcoming(slots);
    if (!next) return;
    const { slot, live, wait } = next;
    $$("[data-next]").forEach((strip) => { strip.dataset.state = live ? "live" : "next"; });
    setAll("kicker", live ? "Class in session" : "Next class");
    setAll("title", slot.title);
    setAll("meta", live ? `${slot.from} – ${slot.to} · ${slot.mode}` : `${slot.day} · ${slot.from} · ${slot.mode}`);
    setAll("count", live ? "Happening now in Mangaluru" : `Begins in ${remaining(wait)}`);
    setAll("cta", live ? "Join this class" : "Reserve your mat");
  }

  function buildPicker(slots) {
    const picker = $("[data-picker]");
    if (!picker) return;
    const days = [...new Set(slots.map((slot) => slot.day))];
    const next = upcoming(slots);
    const tabs = el("div", { className: "picker__days", role: "tablist", "aria-label": "Class day" });
    const panel = el("div", { className: "picker__panel", id: "picker-panel", role: "tabpanel" });

    function select(day, focus) {
      $$("button", tabs).forEach((tab) => {
        const on = tab.dataset.day === day;
        tab.setAttribute("aria-selected", String(on));
        tab.tabIndex = on ? 0 : -1;
        if (on) {
          panel.setAttribute("aria-labelledby", tab.id);
          if (focus) tab.focus();
        }
      });
      panel.replaceChildren(...slots.filter((slot) => slot.day === day).map((slot, index) => {
        const row = el("a", { className: "slot", href: BOOK_URL, target: "_blank", rel: "noopener noreferrer" },
          el("span", { className: "slot__time" }, slot.from),
          el("span", { className: "slot__name" }, el("strong", {}, slot.title), el("small", {}, slot.mode)),
          el("span", { className: "slot__go" }, "Reserve your mat"));
        row.style.setProperty("--i", index);
        row.dataset.slot = slotKey(slot);
        return row;
      }));
    }

    days.forEach((day) => {
      const tab = el("button", { type: "button", role: "tab", id: `tab-${day}`, "aria-controls": "picker-panel", "aria-label": day }, day.slice(0, 3));
      tab.dataset.day = day;
      tab.addEventListener("click", () => select(day));
      tabs.append(tab);
    });
    tabs.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const index = days.indexOf(document.activeElement.dataset.day);
      select(days[(index + step + days.length) % days.length], true);
    });

    picker.replaceChildren(tabs, panel);
    select(next ? next.slot.day : days[0]);
  }

  /* ---------- Reservation step: save who is coming to which class, then pay ----------
     Uses the same Google Sheet script as the contact form ("Contact" tab), so nothing
     needs redeploying: Program = "Class booking", Message = the chosen class. If this
     script or the schedule fails to load, booking links still open checkout directly. */
  function saveToSheet(payload) {
    return new Promise((resolve, reject) => {
      const endpoint = (window.GLORIA_SHEET_ENDPOINT || "").trim();
      if (!endpoint) {
        reject(new Error("no endpoint"));
        return;
      }
      const callback = `psyReserve_${Date.now()}`;
      const script = document.createElement("script");
      const finish = (settle, value) => {
        window.clearTimeout(timer);
        script.remove();
        window[callback] = () => {};
        settle(value);
      };
      const timer = window.setTimeout(() => finish(reject, new Error("timeout")), 15000);
      window[callback] = (result) => (result && result.ok ? finish(resolve) : finish(reject, new Error("rejected")));
      script.onerror = () => finish(reject, new Error("network"));
      script.src = `${endpoint}?callback=${callback}&payload=${encodeURIComponent(JSON.stringify(payload))}`;
      document.head.appendChild(script);
    });
  }

  function setUpReserve(slots) {
    const dialog = $("[data-reserve]");
    const form = $("form", dialog);
    const submit = $("[type=submit]", form);
    const problem = $("[data-reserve-problem]", dialog);
    const { name, phone, slot: choice } = form.elements;

    const describe = ({ slot, date }) => {
      const day = date.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
      return `${day}, ${slot.from} · ${slot.title}`;
    };
    const setBusy = (busy) => {
      submit.disabled = busy;
      submit.textContent = busy ? "Saving your mat…" : "Continue to payment";
    };

    document.addEventListener("click", (event) => {
      const link = event.target.closest(`a[href="${BOOK_URL}"]`);
      if (!link || dialog.contains(link) || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      choice.replaceChildren(...occurrences(slots).map((item) => el("option", { value: slotKey(item.slot) }, describe(item))));
      if (link.dataset.slot) choice.value = link.dataset.slot;
      problem.hidden = true;
      setBusy(false);
      dialog.showModal();
      name.focus();
    });

    $("[data-reserve-close]", dialog).addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });

    const digits = () => phone.value.replace(/\D/g, "");
    const checkPhone = () => {
      const count = digits().length;
      phone.setCustomValidity(count >= 10 && count <= 15 ? "" : "Please enter a phone number with at least 10 digits.");
    };
    phone.addEventListener("input", checkPhone);

    submit.addEventListener("click", checkPhone);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (submit.disabled) return;
      problem.hidden = true;
      setBusy(true);
      saveToSheet({
        form: "contact",
        // Spreadsheets read a leading = + - or @ as a formula, so those are dropped.
        name: name.value.trim().replace(/^[=+\-@\s]+/, ""),
        email: "",
        phone: digits(),
        program: "Class booking",
        message: `${choice.selectedOptions[0].textContent} (payment not confirmed here, check Zoho)`,
      }).then(() => {
        // Same tab on purpose: browsers block new tabs opened after a wait.
        if (dialog.open) window.location.assign(BOOK_URL);
      }).catch(() => {
        problem.hidden = false;
        setBusy(false);
      });
    });
    window.addEventListener("pageshow", (event) => { if (event.persisted) setBusy(false); });
  }

  fetch("/schedule.json")
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error("schedule"))))
    .then((days) => {
      const slots = parse(days);
      buildPicker(slots);
      setUpReserve(slots);
      paintNext(slots);
      window.setInterval(() => paintNext(slots), 1000);
    })
    .catch(() => {
      setAll("kicker", "Live in Mangaluru");
      setAll("title", "Yoga classes, morning to night");
      setAll("meta", "Online and in-studio · Monday to Saturday");
      setAll("count", "");
      $("[data-picker]")?.replaceChildren(
        el("a", { className: "btn btn-book", href: BOOK_URL, target: "_blank", rel: "noopener noreferrer" }, "Book a Class"));
    });

  /* ---------- Scroll-linked effects ---------- */
  const hero = $("[data-hero]");
  const expand = $("[data-expand]");
  const drift = $("[data-drift]");
  const finale = $("[data-finale]");
  const bar = $("[data-book-bar]");
  const lines = $$("[data-lines] li");
  const clamp = (value) => Math.min(1, Math.max(0, value));
  let queued = false;

  function onScroll() {
    queued = false;
    const vh = window.innerHeight;
    const heroBottom = hero.getBoundingClientRect().bottom;
    header.classList.toggle("is-solid", window.scrollY > 24);
    const showBar = heroBottom < 80 && (!finale || finale.getBoundingClientRect().bottom > vh * 1.1);
    bar.classList.toggle("is-on", showBar);
    bar.inert = !showBar;
    document.body.classList.toggle("bar-on", showBar);
    if (calm) return;

    if (heroBottom > 0) hero.style.setProperty("--p", clamp(window.scrollY / vh).toFixed(3));

    const box = expand?.getBoundingClientRect();
    if (box && box.top < vh && box.bottom > 0) {
      const travel = Math.max(1, box.height - vh);
      expand.style.setProperty("--p", clamp((vh * 0.55 - box.top) / (travel + vh * 0.25)).toFixed(3));
    }

    const strip = drift?.getBoundingClientRect();
    if (strip && strip.top < vh && strip.bottom > 0) {
      drift.style.setProperty("--p", ((vh - strip.top) / (vh + strip.height)).toFixed(3));
    }

    lines.forEach((line) => line.classList.toggle("is-lit", line.getBoundingClientRect().top < vh * 0.68));
  }

  function queue() {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(onScroll);
  }
  if (calm) lines.forEach((line) => line.classList.add("is-lit"));
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue, { passive: true });
  onScroll();

  /* ---------- Booking buttons lean toward the cursor ---------- */
  if (!calm && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    $$("[data-magnetic]").forEach((button) => {
      button.addEventListener("pointermove", (event) => {
        const box = button.getBoundingClientRect();
        const x = (event.clientX - box.left - box.width / 2) * 0.18;
        const y = (event.clientY - box.top - box.height / 2) * 0.28;
        button.style.translate = `${x}px ${y}px`;
      });
      button.addEventListener("pointerleave", () => { button.style.translate = ""; });
    });
  }

  /* ---------- Review rail (cards come from google-reviews.js) ---------- */
  function setUpRail(rail) {
    const slide = (direction) => {
      const card = $(".testimonial-card", rail);
      if (card) rail.scrollBy({ left: direction * (card.offsetWidth + 24), behavior: calm ? "auto" : "smooth" });
    };
    const previous = $("[data-rail-prev]");
    const following = $("[data-rail-next]");
    previous.addEventListener("click", () => slide(-1));
    following.addEventListener("click", () => slide(1));
    const railState = () => {
      previous.disabled = rail.scrollLeft < 8;
      following.disabled = rail.scrollLeft + rail.clientWidth > rail.scrollWidth - 8;
    };
    rail.addEventListener("scroll", railState, { passive: true });
    window.addEventListener("resize", railState, { passive: true });
    railState();
  }
  if ($(".reviews__rail")) setUpRail($(".reviews__rail"));

  /* ---------- Class films ---------- */
  function setUpFilms(films) {
    const grid = $("[data-films-grid]");
    const player = $("[data-player]");
    const frame = $("[data-player-frame]");
    const videoId = (url) => (/(?:v=|shorts\/|youtu\.be\/)([\w-]{6,})/.exec(url) || [])[1];

    // YouTube's automatic cover is often a poor moment, so these films use a better frame.
    // "wide" marks landscape films, with the part of the frame to keep in view.
    const covers = {
      t6vnYBFwC5k: { frame: "maxres1" },
      U8qy5zH3QSo: { frame: "maxres1", wide: "46% 50%" },
      uHNIUFd2amU: { frame: "maxres1" }
    };
    const cover = (post) => {
      const id = videoId(post.url);
      const pick = covers[id] || { frame: "maxresdefault" };
      const img = el("img", { src: `https://i.ytimg.com/vi/${id}/${pick.frame}.jpg`, alt: "", loading: "lazy" });
      if (pick.wide) {
        img.className = "is-wide";
        img.style.objectPosition = pick.wide;
      }
      const useFeedImage = () => { if (img.src !== post.image) img.src = post.image; };
      img.addEventListener("error", useFeedImage, { once: true });
      // YouTube answers a missing frame with a tiny grey placeholder.
      img.addEventListener("load", () => { if (img.naturalWidth < 200) useFeedImage(); });
      return img;
    };

    $("[data-player-close]").addEventListener("click", () => player.close());
    player.addEventListener("click", (event) => { if (event.target === player) player.close(); });
    player.addEventListener("close", () => { frame.src = "about:blank"; });

    fetch("/api/social-feed")
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("feed"))))
      .then((feed) => {
        const videos = feed.posts.filter((post) => post.network === "youtube" && videoId(post.url));
        // Live-stream recordings all share one placeholder thumbnail, so real films go first.
        const isStream = (post) => /\blive/i.test(post.title);
        const picks = [...videos.filter((post) => !isStream(post)), ...videos.filter(isStream)].slice(0, 3);
        if (!picks.length) throw new Error("empty");
        grid.replaceChildren(...picks.map((post) => {
          const button = el("button", { type: "button", className: "film" },
            cover(post),
            el("span", { className: "film__play", "aria-hidden": "true" }),
            el("span", { className: "film__title" }, post.title.replace(/\s*@psyyogshala\s*$/i, "")));
          button.addEventListener("click", () => {
            frame.src = `https://www.youtube.com/embed/${videoId(post.url)}?autoplay=1&rel=0`;
            player.showModal();
          });
          return button;
        }));
      })
      .catch(() => films.classList.add("films--empty"));
  }
  if ($("[data-films]")) setUpFilms($("[data-films]"));

  /* ---------- Hero slideshow ----------
     Photos (and reviews, where there are any) change together every 6 seconds. They stop
     on hover, with the pause button, or when the visitor prefers reduced motion. */
  function setUpSlides(card) {
    const photos = [...card.querySelectorAll("[data-hero-slides] img")];
    const quotes = [...card.querySelectorAll("[data-hero-quotes] figure")];
    const dots = [...card.querySelectorAll("[data-hero-dots] button:not(.hero__pause)")];
    const pause = card.querySelector(".hero__pause");
    let photo = 0;
    let quote = 0;
    let timer;
    let paused = calm;
    const show = (list, index) => list.forEach((node, i) => node.classList.toggle("is-on", i === index));
    const showPhoto = (index) => {
      photo = index;
      show(photos, photo);
      dots.forEach((dot, i) => (i === photo ? dot.setAttribute("aria-current", "true") : dot.removeAttribute("aria-current")));
    };
    const start = () => {
      clearInterval(timer);
      timer = setInterval(() => {
        const reading = card.querySelector("[data-hero-slides]:hover, [data-hero-quotes]:hover");
        if (paused || document.hidden || reading) return;
        showPhoto((photo + 1) % photos.length);
        if (!quotes.length) return;
        quote = (quote + 1) % quotes.length;
        show(quotes, quote);
      }, 6000);
    };
    const label = () => {
      pause.setAttribute("aria-pressed", String(paused));
      pause.setAttribute("aria-label", paused ? "Play slideshow" : "Pause slideshow");
    };
    dots.forEach((dot, i) => dot.addEventListener("click", () => { showPhoto(i); start(); }));
    pause.addEventListener("click", () => { paused = !paused; label(); start(); });
    label();
    start();
  }
  const slides = $("[data-hero-slides]");
  if (slides) setUpSlides(slides.closest(".hero-card"));
})();
