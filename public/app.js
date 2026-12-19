(function () {
  "use strict";
  var doc = document.documentElement;
  doc.classList.remove("no-js");
  doc.classList.add("js");
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (x, a, b) { return Math.min(b, Math.max(a, x)); };
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var mobile = matchMedia("(max-width: 820px)");

  /* ---------- catalog (display only; the server recomputes every price) ---------- */
  var FORMULAS = {
    antibacterial: { name: "Antibacterial", note: "With salicylic acid", img: "/assets/sachets-front.webp" },
    gentle: { name: "Gentle", note: "Aloe vera and chamomile", img: "/assets/pouches.webp" }
  };
  // scents per formula; the first is the default. Anti-sweat (peppermint) is coming soon and can't be ordered yet.
  var SCENTS = {
    antibacterial: [["lemon", "Lemon", "Fresh citrus"]],
    gentle: [["scentless", "Scentless", "No added fragrance"], ["rose", "Rose water", "Soft and floral"]]
  };
  function scentOf(f, sc) { var l = SCENTS[f] || []; for (var k = 0; k < l.length; k++) if (l[k][0] === sc) return l[k]; return null; }
  function variantName(f, sc) { var x = scentOf(f, sc); return FORMULAS[f].name + (x ? " · " + x[1] : ""); }
  var PACKS = { 10: 500, 20: 900, 50: 2000 };
  var FREE_SHIP_FROM = 2000;
  var SHIPPING = {
    standard: { label: "Standard UK delivery", note: "2 to 4 working days after dispatch", price: 350 },
    express: { label: "Express UK delivery", note: "Next working day after dispatch", price: 595 }
  };
  var CONFIG = { stripe: false, shipWindow: "early 2027" };
  var apiMeta = document.querySelector('meta[name="afterset-api"]');
  var API = (apiMeta && apiMeta.content.trim().replace(/\/$/, "")) || "/api";
  var gbp = function (p) { return "£" + (p / 100).toFixed(2); };
  var gbpShort = function (p) { return p % 100 ? gbp(p) : "£" + p / 100; };

  /* ---------- toast ---------- */
  var toastT;
  function toast(msg) {
    var t = $("#toast"); t.textContent = msg; t.classList.add("on");
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("on"); }, 2400);
  }

  /* ---------- smooth scroll ---------- */
  var lenis = null;
  function initLenis() {
    if (reduce || !window.Lenis) return;
    try {
      lenis = new window.Lenis({ lerp: 0.1, smoothWheel: true });
      var raf = function (t) { lenis.raf(t); requestAnimationFrame(raf); };
      requestAnimationFrame(raf);
    } catch (e) { lenis = null; }
  }
  function scrollToEl(el) {
    if (!el) return;
    if (lenis) { lenis.start(); lenis.scrollTo(el, { offset: -10, duration: 1.4 }); }
    else el.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = a.getAttribute("href");
    if (id.length < 2) return;
    var el = document.querySelector(id);
    if (!el) return;
    e.preventDefault();
    if (a.dataset.quickLink) setFormula(a.dataset.quickLink);
    scrollToEl(el);
  });

  /* ---------- loader ---------- */
  var film = $("#film");
  function runLoader(done) {
    var L = $("#loader");
    if (reduce || !L) { doc.classList.add("no-loader"); done(); return; }
    var num = $("#loadNum"), bar = $("#loadBar"), t0 = performance.now(), p = 0, fin = false;
    function end() {
      if (fin) return; fin = true;
      num.textContent = "30"; bar.style.transform = "scaleX(1)";
      setTimeout(function () { L.classList.add("out"); done(); setTimeout(function () { L.remove(); }, 1100); }, 220);
    }
    (function tick() {
      var el = performance.now() - t0, ready = film && film.readyState >= 2;
      var target = ready ? 100 : Math.min(85, el / 22);
      p += (target - p) * 0.12;
      num.textContent = String(Math.round(p * 0.3)).padStart(2, "0");
      bar.style.transform = "scaleX(" + p / 100 + ")";
      if ((ready && el > 700 && p > 97) || el > 2600) return end();
      requestAnimationFrame(tick);
    })();
  }

  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  if (!location.hash) window.scrollTo(0, 0);

  /* ---------- film scrub ---------- */
  var filmSec = $(".film"), chaps = $$(".chap"), tc = $("#tc"), hudBar = $("#hudBar");
  var cur = 0, filmP = 0, lastT = -1, blobbed = false, autoplay = false, scrub = false, animT0 = 0, useAnim = function () { return false; };
  // Both sizes: the film plays through in full by itself and holds on the wipe. Scroll only adds parallax.
  function loadFilm() {
    if (!film) return;
    var src = mobile.matches ? film.dataset.srcMobile : film.dataset.src;
    if (mobile.matches && film.dataset.posterMobile) film.poster = film.dataset.posterMobile;
    if (reduce) return; // keep the poster only
    autoplay = true;
    // the film runs faster than it was rendered so it finishes before you scroll on (about 3.4 s)
    var RATE = 1.4;
    film.defaultPlaybackRate = RATE; film.playbackRate = RATE;
    film.addEventListener("loadedmetadata", function () { film.playbackRate = RATE; });
    film.addEventListener("play", function () { if (film.playbackRate !== RATE) film.playbackRate = RATE; });
    // phones that refuse to autoplay video (Low Power Mode, in-app browsers) get the burst as an animated image instead
    var anim = $(".film__anim"), animURL = "";
    if (mobile.matches && anim) fetch(anim.dataset.src).then(function (r) { if (!r.ok) throw 0; return r.blob(); })
      .then(function (b) { animURL = URL.createObjectURL(b); }).catch(function () { animURL = anim.dataset.src; });
    useAnim = function () {
      if (animT0 || !anim || !mobile.matches) return false;
      film.pause(); anim.src = animURL || anim.dataset.src;
      filmSec.classList.add("anim"); animT0 = performance.now();
      return true;
    };
    var play = function () { var q = film.play(); if (q && q.catch) q.catch(function () {}); };
    // Headline first over a dimmed still; the first scroll fades it and the film plays in full (phone and desktop).
    filmSec.classList.add("intro");
    var start = function (force) {
      if (!filmSec.classList.contains("intro") || (force !== true && scrollY < 6)) return;
      filmSec.classList.remove("intro");
      if (film.readyState > 1) play(); else film.addEventListener("loadeddata", play, { once: true });
      if (mobile.matches) setTimeout(function () { if (!animT0 && film.currentTime < 0.05) useAnim(); }, 1200); // video never got going
      // the gesture that starts the film doesn't move the page, so the burst always happens on screen
      setTimeout(function () { gate = false; if (lenis && !document.body.classList.contains("lock")) lenis.start(); }, 900);
    };
    var gate = scrollY < 6; if (gate && lenis) lenis.stop();
    var hold = function (e) {
      if (!gate) return;
      if (e.cancelable) e.preventDefault();
      if (e.type !== "wheel" || e.deltaY > 0) start(true);
    };
    addEventListener("wheel", hold, { passive: false });
    addEventListener("touchmove", hold, { passive: false });
    addEventListener("keydown", function (e) { if (gate && /^(ArrowDown|PageDown| )$/.test(e.key)) { e.preventDefault(); start(true); } });
    // Phone: hold the page still while the film runs so it always plays in full, then hand scroll back.
    var locked = false, unlockT = 0;
    var stopTouch = function (e) { if (locked && e.cancelable) e.preventDefault(); };
    var unlock = function () {
      if (!locked) return; locked = false; clearTimeout(unlockT);
      document.documentElement.classList.remove("film-lock");
      removeEventListener("touchmove", stopTouch);
      if (lenis) lenis.start();
    };
    var lockFilm = function () {}; // no scroll freeze: it made the page feel stuck on phones
    film.addEventListener("ended", unlock);
    var retry = function () {
      if (filmSec.classList.contains("intro") || !film.paused || film.ended || held || animT0) return;
      var q = film.play(); if (q && q.then) q.then(function () { scrub = false; }).catch(function () {});
    };
    addEventListener("touchend", retry, { passive: true });
    addEventListener("click", retry, { passive: true });
    film.addEventListener("timeupdate", function () { if (film.duration && film.currentTime > film.duration - 0.12) unlock(); });
    play = (function (orig) {
      return function () {
        var q = film.play();
        if (q && q.catch) q.catch(function () { unlock(); if (!useAnim()) scrub = true; }); // autoplay refused (e.g. Low Power Mode): scroll drives the film instead
      };
    })(play);
    addEventListener("scroll", function () { start(); }, { passive: true });
    // scrolled away mid-film: pause, and pick up again when the hero is back on screen
    var held = false;
    if ("IntersectionObserver" in window) new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (filmSec.classList.contains("intro")) return;
        if (!en.isIntersecting && !film.paused && !film.ended) { held = true; film.pause(); }
        else if (en.isIntersecting && held) { held = false; play(); }
      });
    }, { threshold: 0.5 }).observe(film.parentNode);
    addEventListener("wheel", function (e) { if (e.deltaY > 0) setTimeout(start, 60); }, { passive: true });
    addEventListener("touchmove", function () { setTimeout(start, 60); }, { passive: true });
    fetch(src).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (b) {
      film.src = URL.createObjectURL(b); blobbed = true;
    }).catch(function () { film.src = src; });
    film.addEventListener("error", function () { if (blobbed) { blobbed = false; film.src = src; } });
  }
  function progress(el) {
    var r = el.getBoundingClientRect();
    return clamp(-r.top / (r.height - innerHeight), 0, 1);
  }
  var lastChap = -1;
  function filmFrame() {
    if (!film) return;
    var d = film.duration || 0;
    // scroll position through the hero, 0..1 (desktop: sticky stage; phone: hero leaving the screen)
    var p = mobile.matches ? clamp(scrollY / Math.max(1, filmSec.offsetHeight * 0.7), 0, 1) : progress(filmSec);
    filmP = p;
    // hero scroll progress drives a gentle parallax / dim (desktop: the sticky stage; phone: the hero leaving)
    var hp = p;
    if (!mobile.matches) filmSec.style.setProperty("--hp", hp.toFixed(4));
    cur += (p - cur) * (reduce ? 1 : 0.12);
    if (Math.abs(p - cur) < 0.0005) cur = p;
    if (scrub && film.paused && d && Math.abs(film.currentTime - cur * d) > 0.04) film.currentTime = Math.min(d - 0.05, cur * d);
    var f = animT0 ? Math.min(1, (performance.now() - animT0) / 3450) : d ? film.currentTime / d : 0;
    var idx = -1;
    if (reduce || !autoplay) idx = 0;
    else if (filmSec.classList.contains("intro") || (!mobile.matches && f > 0.9)) idx = 0; // headline on the calm opening and the closing wipe; it fades the moment the burst starts
    filmSec.classList.toggle("is-end", f > 0.9);
    if (idx !== lastChap) {
      lastChap = idx;
      chaps.forEach(function (c, i) { c.classList.toggle("is-on", i === idx); });
    }
    tc.textContent = String(Math.round(f * 30)).padStart(2, "0");
    hudBar.style.transform = "scaleX(" + f.toFixed(4) + ")";
  }

  /* ---------- What's inside, phone: pop the tiles in as they scroll into view ---------- */
  (function () {
    var sec = $(".inside"), items = $$(".inside__item");
    if (!sec || reduce || !("IntersectionObserver" in window) || !mobile.matches) return;
    sec.classList.add("inside--anim");
    var po = new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("pop"); po.unobserve(en.target); } });
    }, { threshold: 0.18, rootMargin: "0px 0px -6% 0px" });
    items.forEach(function (it) { po.observe(it); });
  })();

  /* ---------- footer wordmark fills slowly as you reach the bottom ---------- */
  var giant = $(".foot__giant");
  // fit the wordmark edge to edge
  function fitGiant() {
    if (!giant) return;
    giant.style.fontSize = "100px";
    var w = giant.scrollWidth, avail = document.documentElement.clientWidth;
    var span = document.createElement("span"); span.textContent = giant.textContent; span.style.cssText = "display:inline-block;white-space:nowrap;letter-spacing:inherit;font:inherit";
    giant.textContent = ""; giant.appendChild(span); var tw = span.getBoundingClientRect().width; giant.textContent = span.textContent;
    if (tw > 0) giant.style.fontSize = (100 * avail * 0.93 / tw).toFixed(2) + "px";
  }
  fitGiant(); addEventListener("resize", fitGiant);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitGiant);
  if (giant) {
    var gFill = 0, gOn = false, gRaf = 0;
    var gTarget = function () {
      var start = giant.getBoundingClientRect().top + scrollY - innerHeight;
      var end = document.documentElement.scrollHeight - innerHeight;
      return clamp((scrollY - start) / Math.max(1, end - start), 0, 1);
    };
    var gTick = function () {
      var t = gTarget();
      gFill += (t - gFill) * (reduce ? 1 : 0.025);
      if (Math.abs(t - gFill) < 0.001) gFill = t;
      giant.style.setProperty("--fill", (gFill * 104).toFixed(2) + "%");
      giant.style.setProperty("--wave", (gFill * 1.04 * giant.offsetHeight).toFixed(1) + "px");
      giant.style.setProperty("--wx", (-(performance.now() * 0.04) % 240).toFixed(1) + "px"); // the wave drifts sideways
      gRaf = gOn || Math.abs(t - gFill) > 0.001 ? requestAnimationFrame(gTick) : 0;
    };
    if ("IntersectionObserver" in window) new IntersectionObserver(function (es) {
      gOn = es[0].isIntersecting; if (gOn && !gRaf) gRaf = requestAnimationFrame(gTick);
    }).observe(giant);
    else giant.style.setProperty("--fill", "104%");
  }

  /* ---------- nav, fab, marquee ---------- */
  var navProg = $("#navProg");
  /* ---------- phone menu ---------- */
  var menu = $("#menu"), menuBtn = $("#menuBtn");
  function setMenu(open) {
    if (!menu) return;
    menuBtn.setAttribute("aria-expanded", String(open));
    menu.setAttribute("aria-hidden", String(!open));
    $("#nav").classList.toggle("menu-open", open);
    if (open) { menu.hidden = false; requestAnimationFrame(function () { menu.classList.add("on"); }); if (lenis) lenis.stop(); }
    else { menu.classList.remove("on"); setTimeout(function () { if (!menu.classList.contains("on")) menu.hidden = true; }, 400); if (lenis) lenis.start(); }
  }
  if (menuBtn) {
    menuBtn.addEventListener("click", function () { setMenu(menuBtn.getAttribute("aria-expanded") !== "true"); });
    menu.addEventListener("click", function (e) { if (e.target.closest("a")) setMenu(false); });
    addEventListener("keydown", function (e) { if (e.key === "Escape") setMenu(false); });
  }
  var nav = $("#nav"), fab = $("#fab"), shop = $("#shop"), track = $(".marquee__track"), half = 0, lastY = 0;
  if (track) {
    track.innerHTML += track.innerHTML;
    var mh = function () { half = track.scrollWidth / 2; };
    mh(); addEventListener("resize", mh); if (document.fonts) document.fonts.ready.then(mh);
  }
  function chromeFrame() {
    var y = scrollY, filmEnd = filmSec.offsetTop + filmSec.offsetHeight - innerHeight;
    nav.classList.toggle("solid", y > filmEnd - 40);
    if (navProg) { var dh = document.documentElement.scrollHeight - innerHeight; navProg.style.transform = "scaleX(" + (dh > 0 ? y / dh : 0).toFixed(4) + ")"; }
    lastY = y;
    var sr = shop.getBoundingClientRect();
    fab.classList.toggle("on", y > filmEnd + innerHeight * 0.3 && sr.top > innerHeight * 0.8 && !(sr.bottom < 0 && y > document.body.scrollHeight - innerHeight * 2));
    if (track && half && !reduce) track.style.transform = "translate3d(" + -((y * 0.4) % half) + "px,0,0)";
  }

  /* ---------- statement word highlight ---------- */
  var words = [];
  var st = $("[data-split]");
  if (st) {
    st.innerHTML = st.textContent.trim().split(/\s+/).map(function (w) { return '<span class="w">' + w + "</span>"; }).join(" ");
    words = $$(".w", st);
  }
  function statementFrame() {
    if (!words.length) return;
    var r = st.getBoundingClientRect();
    var p = clamp((innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.35), 0, 1);
    var n = Math.round(p * words.length);
    for (var i = 0; i < words.length; i++) words[i].classList.toggle("on", i < n || reduce);
  }

  /* ---------- ingredients active row ---------- */
  var ingr = $$(".inside__item"), shots = $$(".inside__shot"), insideN = $("#insideN"), lastIn = -1;
  function ingrFrame() {
    var mid = innerHeight * 0.5, best = -1, bd = 1e9;
    ingr.forEach(function (li, i) { var r = li.getBoundingClientRect(), d = Math.abs(r.top + r.height / 2 - mid); if (d < bd) { bd = d; best = i; } });
    if (mobile.matches) return; // phone: a swipe carousel, no pinned stage
    if (best < 0 || best === lastIn) return; lastIn = best;
    ingr.forEach(function (li, i) { li.classList.toggle("on", i === best); });
    shots.forEach(function (im, i) { im.classList.toggle("is-on", i === best); });
    if (insideN) insideN.textContent = "0" + (best + 1);
  }

  /* ---------- main loop ---------- */
  var ly = -1, idle = 0;
  function loop() {
    var y = scrollY;
    if (y === ly && idle > 30 && (!autoplay || film.paused) && !(animT0 && performance.now() - animT0 < 3900) && Math.abs(filmP - cur) < 0.001) { requestAnimationFrame(loop); return; }
    idle = y === ly ? idle + 1 : 0; ly = y;
    filmFrame(); chromeFrame(); statementFrame(); ingrFrame();
    requestAnimationFrame(loop);
  }
  addEventListener("resize", function () { idle = 0; });

  /* ---------- reveals + counters ---------- */
  function initReveals() {
    if (!("IntersectionObserver" in window)) { $$(".reveal-img").forEach(function (e) { e.classList.add("in"); }); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { threshold: 0.15 });
    $$(".reveal-img, .stats--viz").forEach(function (e) { io.observe(e); });
    var cio = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return; cio.unobserve(e.target);
        var el = e.target, to = +el.dataset.count, t0 = performance.now();
        if (reduce || to === 0) return;
        (function f(now) { var k = clamp((now - t0) / 1200, 0, 1); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); })(t0);
      });
    }, { threshold: 0.6 });
    $$("[data-count]").forEach(function (e) { cio.observe(e); });
  }

  /* ---------- formula tabs ---------- */
  var ftabs = $(".ftabs"), tabs = $$(".ftabs [role=tab]");
  function selectTab(i, focus) {
    tabs.forEach(function (t, k) {
      var on = k === i; t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1;
      $("#" + t.getAttribute("aria-controls")).hidden = !on;
    });
    ftabs.dataset.i = i; if (focus) tabs[i].focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { selectTab(i); });
    t.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); selectTab((i + 1) % tabs.length, true); }
    });
  });
  $$("[data-quick]").forEach(function (b) {
    b.addEventListener("click", function () { setFormula(b.dataset.quick); scrollToEl(shop); });
  });

  /* ---------- configurator ---------- */
  var qty = 1;
  function sel() {
    var f = $('input[name=formula]:checked').value, sc = $('input[name=scent]:checked');
    return { formula: f, scent: sc ? sc.value : SCENTS[f][0][0], pack: +$('input[name=pack]:checked').value, qty: qty };
  }
  function setFormula(f) {
    var r = $('input[name=formula][value="' + f + '"]'); if (r) { r.checked = true; updateShop(); }
  }
  var scentFor = "";
  function renderScents() {
    var f = $('input[name=formula]:checked').value; if (f === scentFor) return;
    var prev = $('input[name=scent]:checked'), keep = prev && scentOf(f, prev.value) ? prev.value : SCENTS[f][0][0];
    scentFor = f;
    $("#segScent").innerHTML = SCENTS[f].map(function (x) {
      return '<label title="' + x[2] + '"><input type="radio" name="scent" value="' + x[0] + '"' + (x[0] === keep ? " checked" : "") + '><span><i class="dot dot--' + x[0] + '" aria-hidden="true"></i>' + x[1] + '</span></label>';
    }).join("");
  }
  $("#segScent").addEventListener("change", function () { updateShop(); });
  function updateShop() {
    renderScents();
    var s = sel(), price = PACKS[s.pack] * s.qty;
    $("#qty").textContent = s.qty;
    $("#shopSummary").textContent = (s.qty > 1 ? s.qty + " × " : "") + s.pack + " " + variantName(s.formula, s.scent) + " wipes";
    var pr = $("#shopPrice"); pr.textContent = gbp(price); pr.classList.remove("tick"); void pr.offsetWidth; pr.classList.add("tick");
    $("#addMsg").textContent = "";
    var lv = function (k, t) { var el = $('[data-val="' + k + '"]'); if (el) el.textContent = t; };
    var fb = $('input[name=formula]:checked + span b'), sb = $('input[name=scent]:checked + span');
    lv("formula", fb ? fb.textContent : ""); lv("scent", sb ? sb.textContent : ""); lv("pack", Math.round(PACKS[s.pack] / s.pack) + "p a wipe");
    drawPack(s);
  }
  /* ---------- pack visual: one pouch per 10 wipes, fanned out (pattern from Norma's store) ---------- */
  var packViz = $("#packViz"), packKey = "";
  function drawPack(s) {
    if (!packViz) return;
    var n = s.pack / 10 * s.qty, show = Math.min(n, 6), key = s.formula + n;
    var th = $('.gal__thumbs [data-v="0"] img'), base = th ? th.getAttribute("src").replace(/pouch-[a-z]+\.webp$/, "") : "";
    var img = base + "pouch-" + (s.formula === "gentle" ? "gentle" : "anti") + ".webp";
    $("#packCapN").textContent = n + (n === 1 ? " pouch" : " pouches");
    $("#packCapW").textContent = (n * 10) + " wipes · " + variantName(s.formula, s.scent);
    if (th) th.setAttribute("src", img);
    if (key === packKey) return; packKey = key;
    var html = "";
    for (var i = 0; i < show; i++) {
      var mid = (show - 1) / 2, off = i - mid;
      html += '<img src="' + img + '" alt="" style="--o:' + off.toFixed(2) + ';--a:' + Math.round(Math.abs(off) * 2) + ';--i:' + i + ';--n:' + show + '">';
    }
    if (n > show) html += '<span class="packviz__more">+' + (n - show) + '</span>';
    packViz.innerHTML = html;
    packViz.style.setProperty("--n", show);
  }
  // phone: swipe the gallery left / right to move between images
  (function () {
    var st = $(".gal__stage"); if (!st) return;
    var x0 = null, y0 = 0;
    st.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    st.addEventListener("touchend", function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
      var bs = $$(".gal__thumbs button"), i = bs.findIndex(function (b) { return b.classList.contains("is-on"); });
      var n = (i + (dx < 0 ? 1 : -1) + bs.length) % bs.length; bs[n].click();
    }, { passive: true });
  })();
  $$(".gal__thumbs button").forEach(function (b) {
    b.addEventListener("click", function () {
      var v = b.dataset.v;
      $$(".gal__thumbs button").forEach(function (x) { var on = x === b; x.classList.toggle("is-on", on); x.setAttribute("aria-selected", on); });
      $$(".gal__view").forEach(function (x) { x.classList.toggle("is-on", x.dataset.v === v); });
    });
  });
  // picking a formula or pack brings the pack view back
  $$('input[name=formula], input[name=pack], .shop [data-step]').forEach(function (r) {
    r.addEventListener(r.tagName === "BUTTON" ? "click" : "change", function () { var t = $('.gal__thumbs [data-v="0"]'); if (t && !t.classList.contains("is-on")) t.click(); });
  });
  $$('input[name=formula], input[name=pack]').forEach(function (r) { r.addEventListener("change", updateShop); });
  $$(".shop [data-step]").forEach(function (b) {
    b.addEventListener("click", function () { qty = clamp(qty + +b.dataset.step, 1, 10); updateShop(); });
  });

  /* ---------- cart ---------- */
  var CART_KEY = "afterset.bag.v1";
  var cart = [];
  try { cart = JSON.parse(localStorage.getItem(CART_KEY) || "[]").filter(validLine); } catch (e) { cart = []; }
  function validLine(l) {
    if (!l || !FORMULAS[l.formula] || !SCENTS[l.formula] || !PACKS[l.pack] || !(l.qty >= 1 && l.qty <= 10)) return false;
    if (!scentOf(l.formula, l.scent)) l.scent = SCENTS[l.formula][0][0]; // bags saved before scents existed
    return true;
  }
  // fold together lines that became the same variant and pack
  function mergeCart() {
    var out = [];
    cart.forEach(function (l) {
      var ex = out.find(function (o) { return o.formula === l.formula && o.scent === l.scent && o.pack === l.pack; });
      if (ex) ex.qty = clamp(ex.qty + l.qty, 1, 10); else out.push(l);
    });
    cart = out;
  }
  var VARIANTS = [];
  Object.keys(SCENTS).forEach(function (f) { SCENTS[f].forEach(function (x) { VARIANTS.push([f, x[0]]); }); });
  function save() { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) {} }
  function addToCart(s) {
    var at = cart.findIndex(function (l) { return l.formula === s.formula && l.scent === s.scent && l.pack === s.pack; });
    if (at > -1) cart[at].qty = clamp(cart[at].qty + s.qty, 1, 10); else { cart.push({ formula: s.formula, scent: s.scent, pack: s.pack, qty: s.qty }); at = cart.length - 1; }
    save(); renderCart(true, at);
  }
  function subtotal() { return cart.reduce(function (a, l) { return a + PACKS[l.pack] * l.qty; }, 0); }
  function count() { return cart.reduce(function (a, l) { return a + l.qty; }, 0); }
  function lineHTML(l, i, editable, isNew) {
    var f = FORMULAS[l.formula] || FORMULAS.antibacterial, sc = scentOf(l.formula, l.scent);
    var opts = editable ? '<div class="line__opts"><select data-vi="' + i + '" aria-label="Formula and scent">' + VARIANTS.map(function (v) {
        return '<option value="' + v[0] + ":" + v[1] + '"' + (v[0] === l.formula && v[1] === l.scent ? " selected" : "") + ">" + variantName(v[0], v[1]) + "</option>";
      }).join("") + '</select><select data-pi="' + i + '" aria-label="Pack size">' + Object.keys(PACKS).map(function (k) {
        return '<option value="' + k + '"' + (+k === l.pack ? " selected" : "") + ">" + k + " wipes</option>";
      }).join("") + "</select></div>" : "";
    return '<div class="line' + (isNew ? " line--new" : "") + '"><img src="' + f.img + '" alt="" width="72" height="72" loading="lazy"><div><b>' + f.name + (sc ? " · " + sc[1] : "") + "</b><small>" + l.pack + " wipes" + (editable ? "" : " · Qty " + l.qty) + "</small>" + opts +
      (editable ? '<div class="line__ctrl"><div class="stepper" role="group" aria-label="Quantity"><button type="button" data-i="' + i + '" data-d="-1" aria-label="Decrease">−</button><output>' + l.qty + '</output><button type="button" data-i="' + i + '" data-d="1" aria-label="Increase">+</button></div><button class="line__rm" data-rm="' + i + '">Remove</button></div>' : "") +
      '</div><span class="line__price">' + gbp(PACKS[l.pack] * l.qty) + "</span></div>";
  }
  function renderCart(bump, newIdx) {
    var n = count(), b = $("#bagBtn");
    $("#bagCount").textContent = n; b.classList.toggle("has", n > 0);
    if (bump) { b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); }
    var body = $("#bagLines");
    if (!cart.length) {
      body.innerHTML = '<div class="empty"><p>Your bag is empty.</p><a class="cta-ghost" href="#shop" data-close-bag>Build your pack</a></div>';
      $("#bagFoot").hidden = true;
    } else {
      body.innerHTML = cart.map(function (l, i) { return lineHTML(l, i, true, i === newIdx); }).join("");
      $("#bagFoot").hidden = false;
    }
    var sub = subtotal();
    $("#bagSubtotal").textContent = gbp(sub);
    var left = FREE_SHIP_FROM - sub;
    $("#shipMeterTxt").textContent = left > 0 ? "Add " + gbp(left) + " for free UK delivery" : "You've unlocked free UK delivery";
    $("#shipMeterBar").style.transform = "scaleX(" + clamp(sub / FREE_SHIP_FROM, 0, 1) + ")";
  }
  $("#bagLines").addEventListener("click", function (e) {
    var t = e.target;
    if (t.dataset.d) { var l = cart[+t.dataset.i]; l.qty = clamp(l.qty + +t.dataset.d, 1, 10); save(); renderCart(); }
    else if (t.dataset.rm) { cart.splice(+t.dataset.rm, 1); save(); renderCart(); }
    else if (t.hasAttribute("data-close-bag")) closeBag();
  });
  // change formula, scent or pack size right in the bag
  $("#bagLines").addEventListener("change", function (e) {
    var t = e.target, l;
    if (t.dataset.vi) { l = cart[+t.dataset.vi]; var v = t.value.split(":"); l.formula = v[0]; l.scent = v[1]; }
    else if (t.dataset.pi) { l = cart[+t.dataset.pi]; l.pack = +t.value; }
    else return;
    mergeCart(); save(); renderCart();
    $("#bagAdded").textContent = "Bag updated";
  });

  /* drawer */
  var bagOpen = false, lastFocus = null;
  var drawer = $("#drawer"), scrim = $("#scrim");
  function openBag() {
    bagOpen = true; lastFocus = document.activeElement;
    scrim.hidden = false; requestAnimationFrame(function () { scrim.classList.add("on"); drawer.classList.add("on"); });
    drawer.setAttribute("aria-hidden", "false"); $("#bagBtn").setAttribute("aria-expanded", "true");
    document.body.classList.add("lock"); if (lenis) lenis.stop();
    setTimeout(function () { drawer.focus(); }, 50);
  }
  function closeBag() {
    if (!bagOpen) return; bagOpen = false;
    scrim.classList.remove("on"); drawer.classList.remove("on");
    drawer.setAttribute("aria-hidden", "true"); $("#bagBtn").setAttribute("aria-expanded", "false");
    setTimeout(function () { scrim.hidden = true; }, 450);
    if ($("#checkout").hidden) { document.body.classList.remove("lock"); if (lenis) lenis.start(); }
    if (lastFocus) lastFocus.focus();
  }
  $("#bagBtn").addEventListener("click", function () { $("#bagAdded").textContent = ""; openBag(); });
  scrim.addEventListener("click", closeBag);
  $$("[data-close]").forEach(function (b) { b.addEventListener("click", closeBag); });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (!$("#checkout").hidden) { if (step < 4) closeCheckout(); } else closeBag();
  });

  $("#addBtn").addEventListener("click", function () {
    var s = sel(); addToCart(s);
    $("#addMsg").textContent = "Added " + (s.qty > 1 ? s.qty + " × " : "") + s.pack + " " + variantName(s.formula, s.scent) + " to your bag.";
    // open the bag so it's clear what went in
    $("#bagAdded").textContent = "Added " + (s.qty > 1 ? s.qty + " × " : "") + s.pack + " " + variantName(s.formula, s.scent);
    openBag();
  });
  $("#buyBtn").addEventListener("click", function () { addToCart(sel()); openCheckout(); });
  $("#checkoutBtn").addEventListener("click", function () { openCheckout(); });

  /* ---------- checkout ---------- */
  var co = $("#checkout"), step = 1, details = {}, shipMethod = "standard", payMethod = null, placing = false;
  var DKEY = "afterset.details.v1";
  try { details = JSON.parse(sessionStorage.getItem(DKEY) || "{}"); } catch (e) { details = {}; }

  function totals() {
    var sub = subtotal();
    var ship = shipMethod === "express" ? SHIPPING.express.price : (sub >= FREE_SHIP_FROM ? 0 : SHIPPING.standard.price);
    return { sub: sub, ship: ship, total: sub + ship };
  }
  function renderSummary(lines, t) {
    $("#sumLines").innerHTML = lines.map(function (l, i) { return lineHTML(l, i, false); }).join("");
    $("#sumSub").textContent = gbp(t.sub);
    $("#sumShip").textContent = t.ship === 0 ? "Free" : gbp(t.ship);
    $("#sumTotal").textContent = gbp(t.total);
    $("#sumTotalTop").textContent = gbp(t.total);
  }
  function goStep(n) {
    step = n; co.dataset.step = n;
    $$(".co__pane").forEach(function (p) { p.hidden = +p.dataset.pane !== n; });
    $$("#coSteps li").forEach(function (li) { var s = +li.dataset.s; li.classList.toggle("on", s === n); li.classList.toggle("done", s < n); });
    $("#coClose").hidden = n === 4;
    co.scrollTo({ top: 0 });
    if (n === 1) fillDetails();
    if (n === 2) renderShip();
    if (n === 3) renderPay();
    if (n < 4) renderSummary(cart, totals());
    var first = $('.co__pane[data-pane="' + n + '"] input, .co__pane[data-pane="' + n + '"] button');
    if (first && n !== 4 && matchMedia("(hover:hover)").matches) setTimeout(function () { first.focus({ preventScroll: true }); }, 60);
  }
  function openCheckout() {
    if (!cart.length) { toast("Your bag is empty"); return; }
    if (bagOpen) { bagOpen = false; scrim.classList.remove("on"); drawer.classList.remove("on"); drawer.setAttribute("aria-hidden", "true"); setTimeout(function () { scrim.hidden = true; }, 450); }
    co.hidden = false; co.classList.remove("closing");
    document.body.classList.add("lock"); if (lenis) lenis.stop();
    goStep(1);
  }
  function closeCheckout() {
    co.classList.add("closing");
    setTimeout(function () { co.hidden = true; co.classList.remove("closing"); document.body.classList.remove("lock"); if (lenis) lenis.start(); }, 520);
  }
  $("#coClose").addEventListener("click", closeCheckout);
  $("#sumToggle").addEventListener("click", function () { var s = $(".co__sum"), o = !s.classList.contains("open"); s.classList.toggle("open", o); this.setAttribute("aria-expanded", o); });
  $("#doneClose").addEventListener("click", function () {
    if (history.replaceState) history.replaceState(null, "", location.pathname);
    closeCheckout();
  });
  $$("[data-back]").forEach(function (b) { b.addEventListener("click", function () { goStep(+b.dataset.back); }); });

  /* step 1: details */
  var dForm = $("#paneDetails");
  var RULES = {
    email: function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? "" : "Enter a valid email address."; },
    firstName: function (v) { return v ? "" : "Enter your first name."; },
    lastName: function (v) { return v ? "" : "Enter your last name."; },
    line1: function (v) { return v.length > 2 ? "" : "Enter your street address."; },
    city: function (v) { return v ? "" : "Enter your town or city."; },
    postcode: function (v) { return /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i.test(v) ? "" : "Enter a valid UK postcode."; }
  };
  function fillDetails() {
    Object.keys(details).forEach(function (k) {
      var el = dForm.elements[k]; if (!el) return;
      if (el.type === "checkbox") el.checked = !!details[k]; else el.value = details[k];
    });
  }
  function checkField(el) {
    var rule = RULES[el.name]; if (!rule) return true;
    var msg = rule(el.value.trim()), wrap = el.closest(".in");
    wrap.classList.toggle("bad", !!msg); $("em", wrap).textContent = msg;
    el.setAttribute("aria-invalid", msg ? "true" : "false");
    return !msg;
  }
  $$("input", dForm).forEach(function (el) {
    el.addEventListener("blur", function () { if (el.value) checkField(el); });
    el.addEventListener("input", function () { if (el.closest(".in") && el.closest(".in").classList.contains("bad")) checkField(el); });
  });
  dForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var firstBad = null;
    Object.keys(RULES).forEach(function (k) { var el = dForm.elements[k]; if (!checkField(el) && !firstBad) firstBad = el; });
    if (firstBad) { firstBad.focus(); return; }
    details = {};
    ["email", "firstName", "lastName", "line1", "line2", "city", "postcode", "phone"].forEach(function (k) { details[k] = dForm.elements[k].value.trim(); });
    details.postcode = details.postcode.toUpperCase().replace(/\s+/g, "").replace(/^(.+)(\d[A-Z]{2})$/, "$1 $2");
    details.marketing = dForm.elements.marketing.checked;
    try { sessionStorage.setItem(DKEY, JSON.stringify(details)); } catch (er) {}
    goStep(2);
  });

  /* step 2: delivery */
  function renderShip() {
    var sub = subtotal();
    $("#shipOpts").innerHTML = Object.keys(SHIPPING).map(function (k) {
      var o = SHIPPING[k], price = k === "standard" && sub >= FREE_SHIP_FROM ? 0 : o.price;
      return '<label class="radio"><input type="radio" name="ship" value="' + k + '"' + (k === shipMethod ? " checked" : "") + '><span><b>' + o.label + "</b><small>" + o.note + "</small></span><i>" + (price ? gbp(price) : "Free") + "</i></label>";
    }).join("");
    $("#shipTo").innerHTML = "<span>Ship to <b>" + esc(details.firstName + " " + details.lastName) + "</b>, " + esc([details.line1, details.line2, details.city, details.postcode].filter(Boolean).join(", ")) + '</span><button type="button" data-back="1">Change</button>';
    $("#shipTo button").addEventListener("click", function () { goStep(1); });
  }
  $("#shipOpts").addEventListener("change", function (e) { shipMethod = e.target.value; renderSummary(cart, totals()); });
  $("#paneDelivery").addEventListener("submit", function (e) { e.preventDefault(); goStep(3); });

  /* step 3: payment */
  var pForm = $("#panePayment");
  function renderPay() {
    var cardOpt = $("#payCardOpt"), cardIn = $("input[value=card]", cardOpt);
    cardOpt.classList.toggle("off", !CONFIG.stripe);
    cardIn.disabled = !CONFIG.stripe;
    $("#payCardNote").textContent = CONFIG.stripe ? "Secure payment by Stripe. Apple Pay and Google Pay where available." : CONFIG.preview ? "Switches on when the live site connects to Stripe." : "Card payments open soon. Reserve now and we'll email a payment link.";
    if (!payMethod || (payMethod === "card" && !CONFIG.stripe)) payMethod = CONFIG.stripe ? "card" : "reserve";
    $('input[name=pay][value="' + payMethod + '"]', pForm).checked = true;
    updatePlaceBtn();
    $("#payErr").textContent = "";
  }
  function updatePlaceBtn() {
    var t = totals();
    $("#placeTxt").textContent = payMethod === "card" ? "Pay " + gbp(t.total) + " securely" : "Reserve pre-order · £0 today";
  }
  $("#payOpts").addEventListener("change", function (e) { payMethod = e.target.value; updatePlaceBtn(); });
  pForm.addEventListener("submit", function (e) {
    e.preventDefault();
    if (placing) return;
    var terms = pForm.elements.terms;
    terms.closest(".check").classList.toggle("bad", !terms.checked);
    if (!terms.checked) { $("#payErr").textContent = "Please confirm you understand the pre-order terms."; terms.focus(); return; }
    placeOrder();
  });
  function placeOrder() {
    placing = true;
    var btn = $("#placeBtn"), txt = $("#placeTxt"), prev = txt.textContent;
    btn.disabled = true; txt.innerHTML = '<span class="spin" aria-hidden="true"></span> Placing order';
    $("#payErr").textContent = "";
    var req = CONFIG.preview ? previewOrder() : fetch(API + "/orders", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ items: cart, customer: details, shipping: shipMethod, payment: payMethod })
    }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || "Something went wrong."); return j; }); });
    req
      .then(function (o) {
        try { localStorage.setItem("afterset.lastOrder", JSON.stringify({ id: o.id, token: o.token })); } catch (e) {}
        if (o.checkoutUrl) { location.href = o.checkoutUrl; return; }
        cart = []; save(); renderCart();
        showDone(o);
      })
      .catch(function (err) {
        $("#payErr").textContent = err.message || "We couldn't place your order. Please try again.";
      })
      .finally(function () { placing = false; btn.disabled = false; txt.textContent = prev; });
  }

  /* preview mode: no server behind the page (static preview link). Mirrors the server's pricing. */
  function previewOrder() {
    return new Promise(function (res) {
      setTimeout(function () {
        var t = totals(), A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", id = "AFT-";
        for (var i = 0; i < 6; i++) id += A[Math.floor(Math.random() * A.length)];
        res({ id: id, token: "preview", status: "reserved", payment: "reserve", shipping: shipMethod,
          items: cart.map(function (l) { return { formula: l.formula, scent: l.scent, pack: l.pack, qty: l.qty }; }),
          subtotal: t.sub, shippingCost: t.ship, total: t.total, email: details.email, firstName: details.firstName, checkoutUrl: null });
      }, 900);
    });
  }

  /* step 4: confirmation */
  function showDone(o) {
    co.hidden = false; document.body.classList.add("lock"); if (lenis) lenis.stop();
    var paid = o.status === "paid";
    $("#doneKicker").textContent = paid ? "Payment received" : o.status === "payment_pending" ? "Payment processing" : "Pre-order reserved";
    $("#doneTitle").textContent = "You're in the first batch.";
    $("#doneId").textContent = o.id;
    $("#doneStatus").textContent = paid ? "Paid " + gbp(o.total) : o.status === "payment_pending" ? "Confirming payment" : "£0 paid today";
    $("#doneEmail").textContent = o.email;
    $("#doneMsg").textContent = paid
      ? "Thanks, " + o.firstName + ". Your payment went through and your pack is reserved."
      : o.status === "payment_pending"
        ? "Thanks, " + o.firstName + ". We're confirming your payment with the bank. Refresh in a moment if this doesn't update."
        : "Thanks, " + o.firstName + ". Your pack is reserved. We'll email a secure payment link for " + gbp(o.total) + " before it ships.";
    $("#doneNext2").textContent = paid ? "We email you when your batch is packed" : "We email your payment link before dispatch";
    renderSummary(o.items, { sub: o.subtotal, ship: o.shippingCost, total: o.total });
    goStep(4);
  }
  function handleReturn() {
    var q = new URLSearchParams(location.search), id = q.get("order"), token = q.get("t");
    if (!id || !token) {
      if (q.get("checkout") === "cancelled") { toast("Payment cancelled. Your bag is saved."); history.replaceState && history.replaceState(null, "", location.pathname); }
      return;
    }
    fetch(API + "/orders/" + encodeURIComponent(id) + "?t=" + encodeURIComponent(token)).then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (o) { if (o.status === "paid" || o.status === "payment_pending") { cart = []; save(); renderCart(); } showDone(o); })
      .catch(function () { toast("We couldn't find that order."); });
  }

  function esc(s) { return String(s || "").replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  /* ---------- config ---------- */
  function applyShip() { $$("[data-ship]").forEach(function (e) { e.textContent = CONFIG.shipWindow; }); }
  fetch(API + "/config").then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (c) { CONFIG = Object.assign(CONFIG, c); applyShip(); if (!co.hidden && step === 3) renderPay(); })
    .catch(function () { CONFIG.preview = true; CONFIG.stripe = false; applyShip(); var n = $("#previewNote"); if (n) n.hidden = false; });
  applyShip();

  /* ---------- boot ---------- */
  renderCart(); updateShop(); loadFilm(); initReveals();
  runLoader(function () {
    doc.classList.add("ready");
    initLenis();
    if (lenis && filmSec && filmSec.classList.contains("intro") && scrollY < 6) lenis.stop(); // the first scroll starts the film, not the page
    requestAnimationFrame(loop);
    handleReturn();
  });
})();
