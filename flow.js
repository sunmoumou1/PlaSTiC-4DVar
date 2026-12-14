const number = value => String(value).padStart(2, "0");

function setupHorizon() {
  const horizon = document.querySelector(".horizon");
  const pulse = horizon.querySelector(".pulse");
  const pulseLabel = horizon.querySelector(".pulse-label");
  const toggle = horizon.querySelector(".motion-toggle");
  if (!pulse.animate) return;

  // Sample the same ellipse as .atmosphere, moving from J back to x₀.
  // Percentage translations follow resizing without a per-frame layout read.
  const pulseFrames = [];
  const labelFrames = [];
  for (let step = 0; step <= 100; step++) {
    const t = step / 100;
    const travel = Math.max(0, Math.min(1, (t - .05) / .84));
    const dx = .357 * Math.cos(Math.PI * travel);
    const radius = Math.sqrt(1.3 ** 2 - dx ** 2);
    const x = (dx + .5) * 100;
    const y = (13 - 10 * radius) * 100;
    const tilt = `atan2(calc(${10 * dx / radius} * var(--rise)), 100vw)`;
    const opacity = Math.min(1, t / .05, (1 - t) / .08);
    pulseFrames.push({ transform: `translate(${x}%, ${y}%) rotate(${tilt})`, opacity });
    labelFrames.push({ transform: `translate(${x}%, ${y}%)`, opacity });
  }
  const duration = 9000;
  const animations = [
    pulse.animate(pulseFrames, { duration, iterations: Infinity }),
    pulseLabel.animate(labelFrames, { duration, iterations: Infinity })
  ];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = reduced.matches;
  let visible = true;

  function sync() {
    for (const motion of animations) {
      if (paused || !visible || document.hidden) motion.pause();
      else motion.play();
    }
    toggle.classList.toggle("paused", paused);
    toggle.setAttribute("aria-label", paused ? "Play gradient animation" : "Pause gradient animation");
  }
  function start() {
    paused = reduced.matches;
    for (const motion of animations) {
      motion.currentTime = duration * (paused ? .25 : .05);
    }
    sync();
  }
  start();
  toggle.hidden = false;
  toggle.addEventListener("click", () => {
    paused = !paused;
    sync();
  });
  reduced.addEventListener("change", start);
  document.addEventListener("visibilitychange", sync);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(horizon);
}

function setupNavigation() {
  const slides = [...document.querySelectorAll(".slide")];
  const menu = document.querySelector(".menu-toggle");
  const links = slides.map(slide =>
    document.querySelector(`.site-header a[href="#${slide.dataset.section || slide.id}"]`)
  );
  const rail = document.querySelector(".pagination");
  const current = document.createElement("span");
  const total = document.createElement("span");
  total.textContent = number(slides.length);
  rail.append(current);
  const dots = slides.map((slide, index) => {
    const dot = document.createElement("a");
    dot.href = "#" + slide.id;
    const directLink = document.querySelector(`.site-header a[href="#${slide.id}"]`);
    dot.dataset.label = index === 0 ? "Home" : directLink?.textContent ?? slide.querySelector("h2").textContent;
    dot.setAttribute("aria-label", `${index + 1} of ${slides.length}, ${dot.dataset.label}`);
    rail.append(dot);
    return dot;
  });
  rail.append(total);
  rail.hidden = menu.hidden = false;

  function closeMenu() {
    menu.setAttribute("aria-expanded", "false");
  }
  menu.addEventListener("click", () => {
    menu.setAttribute("aria-expanded", String(menu.getAttribute("aria-expanded") !== "true"));
  });
  document.addEventListener("click", event => {
    if (!menu.contains(event.target)) closeMenu();
    const notes = document.querySelector(".notes[open]");
    if (notes && !notes.contains(event.target)) {
      notes.open = false;
    }
  });

  let active = -1;
  function syncPage() {
    const index = slides.findIndex(slide => slide.getBoundingClientRect().bottom > innerHeight / 2);
    if (index < 0 || index === active) return;
    if (active >= 0) {
      const notes = slides[active].querySelector(".notes");
      if (notes) notes.open = false;
      links[active]?.removeAttribute("aria-current");
      dots[active].removeAttribute("aria-current");
    }
    active = index;
    closeMenu();
    document.body.classList.toggle("on-cover", index === 0);
    current.textContent = number(index + 1);
    links[index]?.setAttribute("aria-current", "page");
    dots[index].setAttribute("aria-current", "page");
  }
  syncPage();
  window.addEventListener("resize", syncPage);
  // A wheel gesture can finish just as a menu link starts a new scroll.
  // Wait for both to settle before updating the address.
  let hashTimer;
  window.addEventListener("scroll", () => {
    syncPage();
    clearTimeout(hashTimer);
    hashTimer = setTimeout(() => {
      const hash = "#" + slides[active].id;
      if (location.hash !== hash) history.replaceState(null, "", hash);
    }, 120);
  }, { passive: true });

  function goTo(index) {
    slides[index]?.scrollIntoView({ block: "start" });
  }
  // A trackpad sends many wheel events, including a tail of inertial movement.
  // Consume the whole gesture, but leave zoom and nested scrolling to the browser.
  let lastWheel = 0;
  let distance = 0;
  let turned = false;
  window.addEventListener("wheel", event => {
    if (document.querySelector("dialog[open]")) return;
    const panel = event.target.closest?.(".note-body, #sections");
    if (event.ctrlKey || event.metaKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX) ||
        (panel && panel.scrollHeight > panel.clientHeight) || slides[active].offsetHeight > innerHeight + 1) return;
    event.preventDefault();
    const now = performance.now();
    if (now - lastWheel > 180) {
      turned = false;
      distance = 0;
    }
    lastWheel = now;
    if (turned) return;
    distance += event.deltaY * (event.deltaMode === 0 ? 1 : 32);
    if (Math.abs(distance) < 12) return;
    turned = true;
    goTo(active + Math.sign(distance));
  }, { passive: false });

  document.addEventListener("keydown", event => {
    if (document.querySelector("dialog[open]")) return;
    if (event.key === "Escape") {
      if (menu.getAttribute("aria-expanded") === "true") {
        closeMenu();
        menu.focus();
      }
      const notes = document.querySelector(".notes[open]");
      if (notes) {
        notes.open = false;
        notes.querySelector("summary").focus();
      }
      return;
    }
    if (event.altKey || event.metaKey || event.ctrlKey || event.target.closest(".note-body")) return;
    const destinations = {
      ArrowDown: active + 1, PageDown: active + 1,
      ArrowUp: active - 1, PageUp: active - 1,
      Home: 0, End: slides.length - 1
    };
    if (!Object.hasOwn(destinations, event.key)) return;
    event.preventDefault();
    if (!event.repeat) goTo(destinations[event.key]);
  });
}

function setupZoom(zoom) {
  const viewport = zoom.parentElement;
  let dragged = false;
  // Touch screens can pan natively. Allow the same gesture with a mouse.
  zoom.addEventListener("dragstart", event => event.preventDefault());
  zoom.addEventListener("pointerdown", event => {
    dragged = false;
    if (event.pointerType !== "mouse" || event.button !== 0 || !zoom.classList.contains("enlarged")) return;
    const left = viewport.scrollLeft;
    const top = viewport.scrollTop;
    zoom.setPointerCapture(event.pointerId);
    zoom.onpointermove = move => {
      const dx = move.clientX - event.clientX;
      const dy = move.clientY - event.clientY;
      if (Math.hypot(dx, dy) > 4) dragged = true;
      if (dragged) viewport.scrollTo(left - dx, top - dy);
    };
    zoom.onlostpointercapture = () => { zoom.onpointermove = null; };
  });
  zoom.addEventListener("click", event => {
    if (dragged && event.detail) return;
    const bounds = zoom.getBoundingClientRect();
    const enlarged = zoom.classList.toggle("enlarged");
    zoom.setAttribute("aria-label", enlarged ? "Zoom out" : "Zoom in");
    if (!enlarged) return;
    // Centre the selected panel, or the whole image for keyboard activation.
    const x = event.detail ? (event.clientX - bounds.left) / bounds.width : .5;
    const y = event.detail ? (event.clientY - bounds.top) / bounds.height : .5;
    viewport.scrollLeft = x * zoom.offsetWidth - viewport.clientWidth / 2;
    viewport.scrollTop = y * zoom.offsetHeight - viewport.clientHeight / 2;
  });
}

function setupGallery() {
  const viewer = document.querySelector("#figure-viewer");
  if (!viewer.showModal) return; // The cards also link directly to the original PNGs.

  const cards = [...document.querySelectorAll(".figure-card")];
  const figure = viewer.querySelector(".expanded-figure");
  let current = 0;

  function showFigure(index) {
    current = (index + cards.length) % cards.length;
    const card = cards[current];
    viewer.querySelector("#viewer-title").textContent = card.querySelector(".figure-number").textContent;
    viewer.querySelector(".original-figure").href = card.href;
    const template = card.parentElement.querySelector("template");
    if (figure.contains(document.activeElement)) viewer.querySelector(".next-figure").focus();
    figure.replaceChildren(template.content.cloneNode(true));
    setupZoom(figure.querySelector(".figure-zoom"));
    figure.scrollTop = 0;
    if (!viewer.open) viewer.showModal();
  }

  cards.forEach((card, index) => {
    card.addEventListener("click", event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      showFigure(index);
    });
  });
  viewer.querySelector(".previous-figure").addEventListener("click", () => showFigure(current - 1));
  viewer.querySelector(".next-figure").addEventListener("click", () => showFigure(current + 1));
  viewer.addEventListener("keydown", event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    showFigure(current + (event.key === "ArrowLeft" ? -1 : 1));
  });
  viewer.addEventListener("close", () => figure.replaceChildren());

  const findings = document.querySelector("#findings-viewer");
  const summary = document.querySelector(".show-findings");
  summary.hidden = false;
  summary.addEventListener("click", () => {
    findings.showModal();
    findings.querySelector(".findings-content").scrollTop = 0;
  });
  for (const dialog of [viewer, findings]) {
    dialog.querySelector(".close-viewer").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", event => {
      if (event.target === dialog) dialog.close();
    });
  }
}

setupNavigation();
setupGallery();
setupHorizon();
