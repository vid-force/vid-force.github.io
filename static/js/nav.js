/* Clean 5-part Spot teaser intro video sync, Night/Day translucent glass toggle, sticky nav, lightbox & BibTeX copy */
(function () {
  "use strict";

  /* Videos rendered once per theme on the same timeline (data-src-night / data-src-day):
     swap the file with the theme and keep the playback position and the play state. */
  function syncThemeVideos(mode) {
    document.querySelectorAll("video[data-src-night][data-src-day]").forEach(function (v) {
      var day = mode === "day";
      var src = v.getAttribute(day ? "data-src-day" : "data-src-night");
      var poster = v.getAttribute(day ? "data-poster-day" : "data-poster-night");
      var s = v.querySelector("source");
      if (!src || !s || s.getAttribute("src") === src) return;
      var pending = v._themeSwap; /* a swap still waiting for its metadata keeps its position */
      var started = !!pending || (v.played && v.played.length > 0);
      var t = pending ? pending.t : (v.currentTime || 0);
      var playing = pending ? pending.playing : !v.paused;
      s.setAttribute("src", src);
      if (!started) {
        /* not played yet: show the matching poster, the autoplay attribute does the rest */
        if (poster) v.setAttribute("poster", poster);
        v.load();
        return;
      }
      v.removeAttribute("poster"); /* no flash of the poster frame in the middle of playback */
      if (!pending) {
        v.addEventListener("loadedmetadata", function () {
          var sw = v._themeSwap; v._themeSwap = null;
          if (!sw) return;
          try { v.currentTime = Math.min(sw.t, Math.max(0, (v.duration || sw.t) - 0.05)); } catch (e) {}
          if (sw.poster) v.setAttribute("poster", sw.poster);
          if (sw.playing) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
          else v.pause();
        }, { once: true });
      }
      v._themeSwap = { t: t, playing: playing, poster: poster };
      v.load();
    });
  }

  /* Theme switcher (Dark default, 1-click Light mode) */
  function setTheme(mode) {
    if (mode === "day") document.documentElement.setAttribute("data-theme", "day");
    else document.documentElement.removeAttribute("data-theme");
    document.querySelectorAll("[data-theme-toggle]").forEach(function (b) {
      b.textContent = mode === "day" ? "Dark" : "Light";
    });
    syncThemeVideos(mode);
    try { localStorage.setItem("vidforce.theme", mode); } catch (e) {}
  }
  try {
    if (localStorage.getItem("vidforce.theme") === "day") setTheme("day");
  } catch (e) {}
  document.querySelectorAll("[data-theme-toggle]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var cur = document.documentElement.getAttribute("data-theme") === "day" ? "day" : "night";
      setTheme(cur === "day" ? "night" : "day");
    });
  });

  /* Full-screen Clean Spot Opening Teaser Video (#intro: 0s Oven, 12s Drawer, 24s Constant 20/50/60 N; 37.08s 60N safety limit hit) */
  var introVid = document.getElementById("introSpotVideo");
  var introProg = document.getElementById("introProgBar");
  var constHud = document.getElementById("introConstHud");
  var constVal = document.getElementById("introConstVal");
  var chBtns = Array.prototype.slice.call(document.querySelectorAll("[data-intro-t]"));
  var CUTS = [0.0, 12.0, 24.0];

  function updateIntroTabs(t) {
    var activeIdx = 0;
    for (var i = 0; i < CUTS.length; i++) {
      if (t >= CUTS[i] - 0.08) activeIdx = i;
    }
    chBtns.forEach(function (b, idx) {
      b.setAttribute("aria-selected", idx === activeIdx ? "true" : "false");
    });
    if (constHud && constVal) {
      if (t >= 23.95) {
        constHud.classList.add("on");
        var lvl = t < 29.8 ? "20 N" : (t < 35.5 ? "50 N" : "60 N");
        constVal.textContent = "Constant " + lvl;
        constHud.classList.toggle("limit", t >= 37.08);
        /* outcome colour, as the sweep video: 20 N never opens (red); 50 and 60 N open, but the door does not stay open (yellow) */
        constHud.classList.toggle("st-fail", t < 29.8);
        constHud.classList.toggle("st-part", t >= 29.8);
      } else {
        constHud.classList.remove("on");
        constHud.classList.remove("limit");
        constHud.classList.remove("st-fail");
        constHud.classList.remove("st-part");
      }
    }
  }

  chBtns.forEach(function (b) {
    b.addEventListener("click", function () {
      if (!introVid) return;
      var t = parseFloat(b.getAttribute("data-intro-t") || "0");
      introVid.currentTime = t;
      updateIntroTabs(t);
      var p = introVid.play(); if (p && p.catch) p.catch(function () {});
    });
  });

  if (introVid) {
    var syncIntro = function () {
      var t = introVid.currentTime || 0;
      var dur = introVid.duration || 39.3;
      if (introProg) introProg.style.width = Math.min(100, (t / dur) * 100).toFixed(2) + "%";
      updateIntroTabs(t);
    };
    introVid.addEventListener("timeupdate", syncIntro);
    var rafIntro = function () {
      if (!introVid.paused && (window.scrollY || 0) < window.innerHeight * 1.2) syncIntro();
      requestAnimationFrame(rafIntro);
    };
    requestAnimationFrame(rafIntro);
  }

  /* Sticky topbar & scroll-spy */
  var topbar = document.querySelector(".topbar");
  var progBar = document.querySelector(".topbar-progress span");
  var introSec = document.getElementById("intro");
  var navLinks = Array.prototype.slice.call(document.querySelectorAll(".top-nav a[href^='#']"));
  var targets = navLinks.map(function (a) {
    return { link: a, el: document.getElementById(a.getAttribute("href").slice(1)) };
  }).filter(function (t) { return !!t.el; });

  /* On narrow screens the section links scroll sideways: keep the current one centred */
  var topNav = document.querySelector(".top-nav");
  var lastActiveLink = null;
  function centerNavLink(a) {
    if (!topNav || !a || topNav.scrollWidth <= topNav.clientWidth + 1) return;
    var nr = topNav.getBoundingClientRect(), lr = a.getBoundingClientRect();
    var left = topNav.scrollLeft + (lr.left + lr.width / 2) - (nr.left + nr.width / 2);
    try { topNav.scrollTo({ left: left, behavior: "smooth" }); } catch (e) { topNav.scrollLeft = left; }
  }

  function onScroll() {
    var y = window.scrollY || window.pageYOffset || 0;
    var docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    var p = Math.max(0, Math.min(1, y / docH));
    var threshold = introSec ? Math.max(260, introSec.offsetHeight - 90) : 260;
    if (topbar) topbar.classList.toggle("scrolled", y > threshold);
    if (progBar) progBar.style.setProperty("--prog", p.toFixed(4));

    var probe = y + window.innerHeight * 0.28;
    var active = targets[0] || null;
    for (var i = 0; i < targets.length; i++) {
      if (targets[i].el.getBoundingClientRect().top + y <= probe) active = targets[i];
    }
    navLinks.forEach(function (a) { a.classList.toggle("current", active ? a === active.link : false); });
    var cur = active ? active.link : null;
    if (cur !== lastActiveLink) { lastActiveLink = cur; centerNavLink(cur); }
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  onScroll();

  /* Lightbox zoom for figures */
  var lb = document.getElementById("lightbox");
  var lbImg = lb ? lb.querySelector("img") : null;
  function closeLb() {
    if (!lb) return;
    lb.classList.remove("open");
    lb.setAttribute("aria-hidden", "true");
  }
  document.querySelectorAll("[data-lightbox]").forEach(function (trigger) {
    trigger.addEventListener("click", function (e) {
      if (!lb || !lbImg) return;
      e.preventDefault();
      var src = trigger.getAttribute("data-lightbox") || trigger.getAttribute("href") || trigger.src;
      var alt = trigger.getAttribute("aria-label") || (trigger.querySelector("img") ? trigger.querySelector("img").alt : "");
      lbImg.src = src;
      lbImg.alt = alt;
      lb.classList.add("open");
      lb.setAttribute("aria-hidden", "false");
    });
  });
  if (lb) lb.addEventListener("click", closeLb);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeLb(); });

  /* Copy BibTeX */
  document.querySelectorAll("[data-copy]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var target = document.querySelector(btn.getAttribute("data-copy"));
      if (!target) return;
      var txt = target.textContent.trim();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () {
          btn.textContent = "Copied";
          btn.classList.add("copied");
          setTimeout(function () { btn.textContent = "Copy"; btn.classList.remove("copied"); }, 1800);
        });
      }
    });
  });
})();
