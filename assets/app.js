/* ============================================================
   Ship It — End to End · player behaviour
   ============================================================ */

(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const video = $("#video");
  const card = $("#playerCard");
  const bigPlay = $("#bigPlay");
  const label = $(".bp-label", bigPlay);
  const playBtn = $("#playBtn");
  const muteBtn = $("#muteBtn");
  const fsBtn = $("#fsBtn");
  const scrub = $("#scrub");
  const scrubWrap = $(".scrub");
  const scrubTip = $("#scrubTip");
  const ticks = $("#ticks");
  const timeNow = $("#timeNow");
  const timeEnd = $("#timeEnd");
  const runStateText = $("#runStateText");
  const runlog = $("#runlog");
  const preview = $("#stagePreview");
  const previewImg = $("img", preview);
  const previewText = $("span", preview);

  const stages = $$(".stage");
  const chapters = stages.map((el) => ({
    el,
    start: parseFloat(el.dataset.start) || 0,
    name: el.dataset.name || "",
    title: el.dataset.title || "",
    thumb: el.dataset.thumb || "",
    log: null,
  }));

  const FALLBACK_DURATION = 366.33;
  const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), hi);

  const fmt = (seconds) => {
    if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
    const total = Math.floor(seconds);
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  };

  const duration = () => (Number.isFinite(video.duration) && video.duration > 0 ? video.duration : FALLBACK_DURATION);

  /* ---------------- run log ---------------- */

  chapters.forEach((chapter) => {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "log-line";
    button.setAttribute("aria-label", `Jump to ${chapter.name} at ${fmt(chapter.start)}`);
    button.innerHTML =
      `<span class="ok">✓</span>` +
      `<span class="t">${fmt(chapter.start)}</span>` +
      `<span class="k">${chapter.name}</span>` +
      `<span>${chapter.title}</span>`;
    button.addEventListener("click", () => seekTo(chapter.start, true));
    li.appendChild(button);
    runlog.appendChild(li);
    chapter.log = li;
  });

  /* ---------------- ticks ---------------- */

  const buildTicks = () => {
    const total = duration();
    ticks.innerHTML = "";
    chapters.slice(1).forEach((chapter) => {
      const tick = document.createElement("span");
      tick.style.left = `${(chapter.start / total) * 100}%`;
      ticks.appendChild(tick);
    });
  };

  buildTicks();

  /* ---------------- state ---------------- */

  const labels = {
    idle: "production",
    playing: "live · playing",
    paused: "paused",
    ended: "released ✓",
  };

  const setState = (state) => {
    if (card.dataset.state === state) return;
    card.dataset.state = state;
    runStateText.textContent = labels[state] || labels.idle;
    playBtn.setAttribute("aria-label", state === "playing" ? "Pause" : "Play");
  };

  /* ---------------- boot intro ---------------- */

  const boot = $("#boot");
  const bootLog = $("#bootLog");
  const bootSkip = $("#bootSkip");

  const bootSteps = [
    { cmd: "docker build -t notes-api:capstone .", tag: "build", text: "2 stages · no pip, no root", ms: "4.2s" },
    { cmd: "pytest --cov-fail-under=80", tag: "test", text: "42 passed · coverage 87%", ms: "1.8s" },
    { cmd: "trivy image --severity CRITICAL,HIGH notes-api:capstone", tag: "scan", text: "0 critical · 0 high", ms: "3.1s" },
    { cmd: "molecule test", tag: "staging", text: "converge · idempotence · verify", ms: "12.6s" },
    { cmd: "ansible-playbook -i inventories/production compose_v2.yml", tag: "deploy", text: "changed=0 · /health 200", ms: "2.1s" },
  ];

  let bootActive = false;
  let bootCancelled = false;
  let bootTimers = [];

  const bootSleep = (ms) => new Promise((resolve) => bootTimers.push(setTimeout(resolve, ms)));

  const bootLine = (className = "") => {
    const line = document.createElement("div");
    line.className = `bl ${className}`.trim();
    bootLog.appendChild(line);
    return line;
  };

  const bootCommand = (text = "") => {
    const line = bootLine();
    line.innerHTML = `<span class="prompt">$</span><span class="cmd"></span><span class="caret"></span>`;
    const cmd = $(".cmd", line);
    cmd.textContent = text;
    return { line, cmd, caret: $(".caret", line) };
  };

  const bootResult = (step) => {
    const line = bootLine("result");
    line.innerHTML =
      `<span class="check">✓</span><span class="tag">${step.tag}</span>` +
      `<span class="rest">${step.text}</span><span class="ms">${step.ms}</span>`;
    return line;
  };

  const bootLive = () => {
    const line = bootLine("live");
    line.innerHTML = `<i></i><span>production — live</span>`;
    return line;
  };

  const renderBootFinal = () => {
    bootLog.innerHTML = "";
    bootSteps.forEach((step) => {
      bootCommand(step.cmd).caret.remove();
      bootResult(step).classList.add("in");
    });
    bootLive().classList.add("in");
  };

  function finishBoot(skipped) {
    if (!bootActive) return;
    bootActive = false;
    bootCancelled = true;
    bootTimers.forEach(clearTimeout);
    bootTimers = [];
    window.removeEventListener("keydown", onBootKey, true);

    renderBootFinal();

    setTimeout(() => {
      boot.classList.add("is-out");
      document.documentElement.classList.remove("is-booting");
      setState("idle");
      card.classList.add("boot-reveal");
      setTimeout(() => boot.classList.remove("is-on", "is-out"), 460);
    }, skipped ? 170 : 0);
  }

  function onBootKey(event) {
    if (!bootActive) return;
    if (event.key === "Escape" || event.key === "Enter" || event.key === " " || event.key === "Spacebar") {
      event.preventDefault();
      event.stopPropagation();
      finishBoot(true);
    }
  }

  async function startBoot() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (new URLSearchParams(location.search).has("nointro") || location.hash === "#nointro") return;
    if (document.hidden) return;

    bootActive = true;
    boot.classList.add("is-on");
    document.documentElement.classList.add("is-booting");
    card.dataset.state = "building";
    runStateText.textContent = "deploying";

    window.addEventListener("keydown", onBootKey, true);
    boot.addEventListener("click", () => finishBoot(true));
    bootSkip.addEventListener("click", () => finishBoot(true));
    setTimeout(() => finishBoot(true), 4400);

    await bootSleep(140);

    for (const step of bootSteps) {
      if (bootCancelled) return;
      const { cmd, caret } = bootCommand();
      for (let i = 0; i < step.cmd.length; i++) {
        if (bootCancelled) return;
        cmd.textContent = step.cmd.slice(0, i + 1);
        await bootSleep(6 + Math.random() * 5);
      }
      caret.remove();
      if (bootCancelled) return;
      await bootSleep(45);
      const result = bootResult(step);
      await bootSleep(35);
      result.classList.add("in");
      await bootSleep(65);
    }

    if (bootCancelled) return;
    const live = bootLive();
    await bootSleep(80);
    live.classList.add("in");
    await bootSleep(1250);
    if (bootCancelled) return;
    finishBoot(false);
  }

  /* ---------------- seeking ---------------- */

  let pendingSeek = null;

  const applySeek = (time) => {
    video.currentTime = clamp(time, 0, Math.max(0, duration() - 0.15));
  };

  const seekTo = (time, play = true) => {
    pendingSeek = null;
    if (video.readyState < 1) {
      pendingSeek = { time, play };
      video.load();
      return;
    }
    applySeek(time);
    if (play) video.play().catch(() => {});
  };

  video.addEventListener("loadedmetadata", () => {
    if (pendingSeek) {
      applySeek(pendingSeek.time);
      if (pendingSeek.play) video.play().catch(() => {});
      pendingSeek = null;
    }
    timeEnd.textContent = fmt(video.duration || FALLBACK_DURATION);
    buildTicks();
  });

  /* ---------------- playback UI ---------------- */

  let activeIndex = -1;

  const syncProgress = () => {
    const total = duration();
    const time = video.currentTime || 0;
    const ratio = clamp(time / total, 0, 1);

    scrub.value = String(Math.round(ratio * 1000));
    scrub.style.setProperty("--p", (ratio * 100).toFixed(2));
    timeNow.textContent = fmt(time);

    let index = 0;
    chapters.forEach((chapter, i) => {
      if (time + 0.15 >= chapter.start) index = i;
    });

    chapters.forEach((chapter, i) => {
      const next = chapters[i + 1];
      const sliceEnd = next ? next.start : total;
      const fill = i < index ? 100 : i === index ? clamp(((time - chapter.start) / (sliceEnd - chapter.start)) * 100, 0, 100) : 0;

      chapter.el.style.setProperty("--fill", `${fill.toFixed(1)}%`);
      chapter.el.classList.toggle("is-done", i < index);
      chapter.el.classList.toggle("is-active", i === index);

      if (chapter.log) chapter.log.classList.toggle("on", i <= index);
    });

    if (index !== activeIndex) {
      activeIndex = index;
      if (runlog.scrollHeight > runlog.clientHeight) {
        const line = chapters[index].log;
        runlog.scrollTo({ top: line.offsetTop - runlog.offsetTop - 24, behavior: "smooth" });
      }
    }
  };

  video.addEventListener("timeupdate", syncProgress);
  video.addEventListener("seeked", syncProgress);
  video.addEventListener("loadedmetadata", syncProgress);

  video.addEventListener("play", () => setState("playing"));
  video.addEventListener("playing", () => setState("playing"));
  video.addEventListener("play", () => {
    card.dataset.started = "true";
    label.textContent = "Play the run";
  });
  video.addEventListener("pause", () => {
    if (!video.ended) setState("paused");
  });
  video.addEventListener("ended", () => {
    setState("ended");
    label.textContent = "Watch again";
    syncProgress();
  });

  const togglePlay = () => {
    if (video.paused || video.ended) {
      if (video.ended) applySeek(0);
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  };

  playBtn.addEventListener("click", togglePlay);
  bigPlay.addEventListener("click", () => {
    if (video.ended) applySeek(0);
    video.play().catch(() => {});
  });
  video.addEventListener("click", togglePlay);

  /* ---------------- scrub ---------------- */

  scrub.addEventListener("input", () => {
    const ratio = Number(scrub.value) / 1000;
    scrub.style.setProperty("--p", (ratio * 100).toFixed(2));
    const time = ratio * duration();
    timeNow.textContent = fmt(time);
    applySeek(time);
  });

  const tipMove = (event) => {
    const rect = scrubWrap.getBoundingClientRect();
    const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1);
    scrubTip.textContent = fmt(ratio * duration());
    scrubTip.style.left = `${ratio * 100}%`;
  };

  scrubWrap.addEventListener("pointerenter", () => scrubWrap.classList.add("is-hovering"));
  scrubWrap.addEventListener("pointerleave", () => scrubWrap.classList.remove("is-hovering"));
  scrubWrap.addEventListener("pointermove", tipMove);

  /* ---------------- mute + fullscreen ---------------- */

  muteBtn.addEventListener("click", () => {
    video.muted = !video.muted;
    muteBtn.classList.toggle("is-muted", video.muted);
    muteBtn.setAttribute("aria-label", video.muted ? "Unmute" : "Mute");
  });

  const fsTarget = () => card;
  const isFullscreen = () => document.fullscreenElement || document.webkitFullscreenElement;

  fsBtn.addEventListener("click", () => {
    if (isFullscreen()) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else {
      const fn = fsTarget().requestFullscreen || fsTarget().webkitRequestFullscreen;
      if (fn) fn.call(fsTarget());
    }
  });

  /* ---------------- chapters ---------------- */

  stages.forEach((el) => {
    el.addEventListener("click", () => {
      seekTo(parseFloat(el.dataset.start) || 0, true);
      if (window.innerWidth < 980) el.scrollIntoView({ block: "nearest", inline: "start", behavior: "smooth" });
    });
  });

  $$(".jump").forEach((btn) => {
    btn.addEventListener("click", () => {
      seekTo(parseFloat(btn.dataset.start) || 0, true);
      const notes = btn.closest("details");
      if (notes) notes.open = false;
      card.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  });

  /* ---------------- hover preview ---------------- */

  const canHover = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  let hoveredStage = null;

  const placePreview = (stage) => {
    const rect = stage.getBoundingClientRect();
    const width = preview.offsetWidth || 300;
    const height = preview.offsetHeight || 200;
    const left = clamp(rect.left + rect.width / 2 - width / 2, 10, window.innerWidth - width - 10);
    let top = rect.top - height - 10;
    if (top < 10) top = rect.bottom + 10;
    preview.style.left = `${left}px`;
    preview.style.top = `${top}px`;
  };

  const hidePreview = () => {
    hoveredStage = null;
    preview.classList.remove("on");
  };

  const showPreview = (stage) => {
    if (!canHover()) return;
    hoveredStage = stage;
    previewImg.src = stage.dataset.thumb || "";
    previewImg.alt = stage.dataset.title || "";
    previewText.textContent = `${stage.dataset.name} — ${stage.dataset.title}`;
    preview.classList.add("on");
    placePreview(stage);
  };

  stages.forEach((el, i) => {
    el.addEventListener("pointerenter", () => showPreview(el));
    el.addEventListener("pointerleave", hidePreview);
    el.addEventListener("focus", () => {
      if (el.matches(":focus-visible")) showPreview(el);
    });
    el.addEventListener("blur", hidePreview);
    el.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        el.click();
      }
      if (event.key === "ArrowRight" && stages[i + 1]) stages[i + 1].focus();
      if (event.key === "ArrowLeft" && stages[i - 1]) stages[i - 1].focus();
    });
  });

  window.addEventListener("scroll", () => {
    if (hoveredStage) placePreview(hoveredStage);
  }, { passive: true });

  window.addEventListener("resize", () => {
    if (hoveredStage) placePreview(hoveredStage);
  });

  /* ---------------- keyboard ---------------- */

  document.addEventListener("keydown", (event) => {
    const tag = (event.target.tagName || "").toLowerCase();
    if (["input", "textarea", "select", "button", "a"].includes(tag) || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target.isContentEditable) return;

    switch (event.key) {
      case " ":
      case "k":
        event.preventDefault();
        togglePlay();
        break;
      case "ArrowRight":
        event.preventDefault();
        seekTo(video.currentTime + 5, !video.paused);
        break;
      case "ArrowLeft":
        event.preventDefault();
        seekTo(video.currentTime - 5, !video.paused);
        break;
      case "m":
        muteBtn.click();
        break;
      case "f":
        fsBtn.click();
        break;
      default: {
        const n = Number(event.key);
        if (n >= 1 && n <= chapters.length) {
          event.preventDefault();
          seekTo(chapters[n - 1].start, true);
        }
      }
    }
  });

  /* ---------------- start ---------------- */

  setState("idle");
  syncProgress();
  startBoot();
})();
