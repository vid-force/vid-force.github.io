/* Section 05 Spot Constant-Force Sweep & Section 06 MuJoCo Rigid-Stop 2x2 Frosted Grid + Impact Energy Chart/Table */
(function () {
  "use strict";
  var DATA = window.VIDFORCE_DATA;

  /* Section 05: Spot constant-force sweep interactive selector */
  var sweepGrid = document.getElementById("spotSweepGrid");
  var sweepVideo = document.getElementById("spotSweepVideo");
  if (sweepGrid && DATA && DATA.benchmarks && DATA.benchmarks.spot_sweep) {
    /* Parts of videos/spot_oven_forces.mp4 (promo_video/spot_status/make_spot_status_video.sh): start in seconds, card index
       (order of data.js: force profile, 20, 40, 50, 60 N; -1 = trajectory error, no card) and outcome, the colour of the part's
       title box: ok = opens, part = opens but the door does not stay open, fail = never opens or misses the handle. */
    var PARTS = [[0, 1, "fail"], [5.81, 2, "fail"], [10.81, 3, "part"], [16.52, 4, "part"], [20.32, 0, "ok"], [26.73, -1, "fail"]];
    var cardPart = function (idx) { for (var k = 0; k < PARTS.length; k++) if (PARTS[k][1] === idx) return PARTS[k]; return null; };
    var shown = null;
    var showPart = function (t) {
      var k = 0;
      for (var j = 0; j < PARTS.length; j++) if (t + 0.02 >= PARTS[j][0]) k = j;
      if (k === shown) return;
      shown = k;
      Array.prototype.slice.call(sweepGrid.children).forEach(function (c, j) { c.classList.toggle("active", j === PARTS[k][1]); });
      if (sweepVideo) sweepVideo.setAttribute("data-st", PARTS[k][2]);
    };
    DATA.benchmarks.spot_sweep.forEach(function (item, idx) {
      var btn = document.createElement("button");
      btn.type = "button";
      var part = cardPart(idx);
      btn.className = "sweep-card" + (part ? " st-" + part[2] : "");
      var keText = item.ke_j === "×" ? "&ndash;" : (item.ke_j + " J");
      btn.innerHTML =
        '<strong>' + item.cond + '</strong>' +
        '<span class="sw-out">' + item.outcome + '</span>' +
        '<div class="sw-metrics">' +
          '<div class="sw-row"><span>Peak / limit</span><b>' + item.max_n.toFixed(1) + ' / ' + item.limit_n.toFixed(1) + ' N</b></div>' +
          '<div class="sw-row"><span>End speed</span><b>' + item.speed_cms + ' cm/s</b></div>' +
          '<div class="sw-row"><span>End energy</span><b>' + keText + '</b></div>' +
        '</div>';
      btn.addEventListener("click", function () {
        if (!part) return;
        showPart(part[0]);
        if (sweepVideo && sweepVideo.duration) {
          sweepVideo.currentTime = part[0] + 0.05;
          var p = sweepVideo.play(); if (p && p.catch) p.catch(function () {});
        }
      });
      sweepGrid.appendChild(btn);
    });
    showPart(0);
    if (sweepVideo) {
      sweepVideo.addEventListener("timeupdate", function () { showPart(sweepVideo.currentTime || 0); });
      sweepVideo.addEventListener("seeked", function () { showPart(sweepVideo.currentTime || 0); });
    }
  }

  /* Section 06: MuJoCo Hand-Built Twins (Rigid End Stop, Native Theme-Matched 2x2 Grid + Table 7 Chart/Table) */
  var simApp = document.getElementById("simApp");
  if (!simApp || !DATA || !DATA.sim) return;

  var TWINS = [
    { key: "drawer", label: "Empty Drawer", short: "Empty drawer" },
    { key: "drawer_with_contents", label: "Drawer + 3.4 kg", short: "Drawer + 3.4 kg" },
    { key: "drawer_with_35kg_block", label: "Drawer + 35 kg Block", short: "Drawer + 35 kg" },
    { key: "oven_door", label: "Oven Door", short: "Oven door" }
  ];
  var CONDS = [
    { key: "profile", title: "Force profile", color: "#257de0", ours: true },
    { key: "const_peak", title: "Constant (peak force)", color: "#ec4647", ours: false },
    { key: "const_mean", title: "Constant (profile mean)", color: "#f47230", ours: false },
    { key: "shuffled", title: "Shuffled profile", color: "#6a4ce2", ours: false }
  ];

  var quadGrid = document.getElementById("simQuadGrid");
  var simSvg = document.getElementById("simImpactSvg");
  var simSvgWrap = document.getElementById("simImpactSvgWrap");
  var simLegend = document.getElementById("simImpactLegend");
  var simTableWrap = document.getElementById("simImpactTableWrap");
  var simTip = document.getElementById("simImpactTip");
  var simQuestion = document.getElementById("simImpactQuestion");

  var st = { twinIdx: 1, k: "300", view: "chart" }; /* Default: Drawer + 3.4 kg at K = 300 N/m */
  var VER = "?v=20261209k";
  var vids = [], statsEls = [];

  /* Build the 4 native frosted quadrant cards once */
  CONDS.forEach(function (c, idx) {
    var card = document.createElement("div");
    card.className = "sim-quad-card" + (c.ours ? " ours" : "");
    var head = document.createElement("div");
    head.className = "sim-quad-head";
    head.innerHTML = '<span class="sim-quad-title"><i style="background:' + c.color + '"></i>' + c.title + '</span>';
    var stat = document.createElement("span");
    stat.className = "sim-quad-stat";
    head.appendChild(stat);

    var vid = document.createElement("video");
    vid.className = "sim-quad-video";
    vid.muted = true; vid.loop = true; vid.playsInline = true; vid.autoplay = true;
    vid.preload = "metadata"; vid.width = 600; vid.height = 424;
    vid.setAttribute("aria-label", c.title + " MuJoCo execution");

    card.appendChild(head);
    card.appendChild(vid);
    quadGrid.appendChild(card);
    vids.push(vid);
    statsEls.push(stat);
    if (idx === 0) {
      /* Keep panels 1..3 frame-locked to master panel 0 */
      vid.addEventListener("timeupdate", function () {
        var t0 = vid.currentTime;
        for (var j = 1; j < vids.length; j++) {
          if (vids[j].readyState >= 2 && Math.abs(vids[j].currentTime - t0) > 0.08) {
            vids[j].currentTime = t0;
          }
        }
      });
    }
  });

  function formatStatBadge(d, condKey) {
    if (!d || d.reach === "no") {
      return '<span class="chk no" aria-label="Did not reach end">&#10007;</span><span>Did not reach end</span>';
    }
    var reachBadge = condKey === "shuffled"
      ? '<span class="chk yes" title="5/5 shuffled draws reached end">5/5</span>'
      : '<span class="chk yes" aria-label="Reached end">&#10003;</span>';
    var ke = d.ke_j === null ? 0 : d.ke_j;
    var stopN = d.peak_stop_n ? Math.round(d.peak_stop_n) : 0;
    if (ke < 0.0005 && stopN === 0) {
      return reachBadge + '<span>0.000 J &middot; no stop impact</span>';
    }
    return reachBadge + '<span>' + ke.toFixed(ke < 0.1 ? 3 : 2) + ' J' + (stopN > 0 ? ' &middot; ' + stopN + ' N stop' : '') + '</span>';
  }

  function hBarPath(x0, y, bw, bh, rad) {
    var w = Math.max(2, bw), r = Math.min(rad, w * 0.5);
    return "M" + x0.toFixed(1) + "," + y.toFixed(1) +
      " H" + (x0 + w - r).toFixed(1) +
      " Q" + (x0 + w).toFixed(1) + "," + y.toFixed(1) + " " + (x0 + w).toFixed(1) + "," + (y + r).toFixed(1) +
      " V" + (y + bh - r).toFixed(1) +
      " Q" + (x0 + w).toFixed(1) + "," + (y + bh).toFixed(1) + " " + (x0 + w - r).toFixed(1) + "," + (y + bh).toFixed(1) +
      " H" + x0.toFixed(1) + " Z";
  }

  if (window.VFMobile) VFMobile.onChange(function () { renderImpactSummary(); });
  function renderImpactSummary() {
    if (!simSvg) return;
    if (simQuestion) {
      var contrast = st.k === "300"
        ? "whereas constant peak, constant mean, and shuffled pulls all strike the stop."
        : "whereas constant peak pull slams into the stop and constant mean pull stalls.";
      simQuestion.innerHTML = '<strong>Why a force profile instead of a constant force pull? (<span class="math"><i>K</i> = ' + st.k + '</span> N/m):</strong> The force profile opens empty, 3.4 kg, and 35 kg drawers with <strong>0.000 J</strong> end-stop impact, ' + contrast;
    }
    if (simLegend) {
      simLegend.innerHTML = CONDS.map(function (c) {
        return '<span><i style="background:' + c.color + '"></i><span>' + c.title + '</span></span>';
      }).join("");
    }

    var W = 760, H = 178, lw = 152, colStep = (W - lw - 12) / 4, bmw = colStep - 44;
    var maxE = st.k === "100" ? 1.55 : 0.58;
    var out = [];

    TWINS.forEach(function (tw, ci) {
      var x0 = lw + ci * colStep;
      var activeTwin = ci === st.twinIdx;
      out.push('<text x="' + x0.toFixed(1) + '" y="14" fill="' + (activeTwin ? 'var(--accent)' : 'var(--ink-3)') + '" font-size="10.2" font-weight="' + (activeTwin ? '700' : '600') + '" font-family="JetBrains Mono,monospace">' + tw.short + ' ↓</text>');
      [0, 0.5, 1.0].forEach(function (f) {
        var gx = x0 + f * bmw;
        out.push('<line x1="' + gx.toFixed(1) + '" y1="22" x2="' + gx.toFixed(1) + '" y2="' + (H - 10) + '" stroke="var(--chart-grid)" stroke-width="1"/>');
      });
    });

    CONDS.forEach(function (c, ri) {
      var y = 28 + ri * 35;
      out.push('<text x="' + (lw - 10) + '" y="' + (y + 13.5) + '" text-anchor="end" fill="' + (c.ours ? 'var(--ink)' : 'var(--ink-2)') + '" font-weight="' + (c.ours ? '650' : '400') + '" font-size="11.4" font-family="InterVar,sans-serif">' + c.title + '</text>');
      TWINS.forEach(function (tw, ci) {
        var x0 = lw + ci * colStep;
        var rec = (DATA.sim[tw.key + "__stop__K" + st.k] || {})[c.key];
        if (!rec || rec.reach === "no") {
          out.push('<text x="' + (x0 + 4).toFixed(1) + '" y="' + (y + 13.5) + '" fill="var(--s-red)" font-size="10.5" font-weight="600" font-family="JetBrains Mono,monospace">&#10007; stalled</text>');
        } else {
          var ke = rec.ke_j || 0;
          var bw = Math.max(2.5, (ke / maxE) * bmw);
          var lbl = ke < 0.095 ? ke.toFixed(3) + " J" : ke.toFixed(2) + " J";
          var stopN = rec.peak_stop_n ? Math.round(rec.peak_stop_n) : 0;
          out.push('<path data-stip="' + tw.label + ' · ' + c.title + ' — Impact E: ' + ke.toFixed(3) + ' J' + (stopN ? ' · Peak stop force: ' + stopN + ' N' : ' · No stop contact') + '" d="' + hBarPath(x0, y, bw, 18, 4) + '" fill="' + c.color + '" style="cursor:pointer"/>');
          out.push('<text x="' + (x0 + bw + 5).toFixed(1) + '" y="' + (y + 13.5) + '" fill="var(--ink)" font-size="10.3" font-weight="' + (c.ours ? '650' : '400') + '" font-family="JetBrains Mono,monospace">' + lbl + '</text>');
        }
      });
    });

    if (window.VFMobile && VFMobile.narrow()) {
      VFMobile.hbars(simSvg, TWINS.map(function (tw, ci) {
        var activeTw = ci === st.twinIdx;
        return { title: tw.label + " ↓", titleColor: activeTw ? "var(--accent)" : null, titleWeight: activeTw ? 700 : 600, max: maxE, rows: CONDS.map(function (c) {
          var rec = (DATA.sim[tw.key + "__stop__K" + st.k] || {})[c.key];
          if (!rec || rec.reach === "no") return { name: c.title, val: null, note: "&#10007; stalled", bold: c.ours };
          var ke = rec.ke_j || 0, stopN = rec.peak_stop_n ? Math.round(rec.peak_stop_n) : 0;
          return { name: c.title, val: ke, c: c.color, bold: c.ours, txt: ke < 0.095 ? ke.toFixed(3) + " J" : ke.toFixed(2) + " J",
                   tip: tw.label + " · " + c.title + " — Impact E: " + ke.toFixed(3) + " J" + (stopN ? " · Peak stop force: " + stopN + " N" : " · No stop contact") };
        }) };
      }), { tipAttr: "data-stip", layout: "inline" });
    } else {
      simSvg.setAttribute("viewBox", "0 0 " + W + " " + H);
      simSvg.innerHTML = out.join("");
    }
    simSvg.querySelectorAll("[data-stip]").forEach(function (el) {
      el.addEventListener("pointerenter", function (e) {
        if (!simTip) return;
        simTip.textContent = el.getAttribute("data-stip");
        var rect = simSvg.getBoundingClientRect();
        simTip.style.left = Math.min(rect.width - 220, Math.max(8, e.clientX - rect.left + 10)) + "px";
        simTip.style.top = Math.max(6, e.clientY - rect.top - 36) + "px";
        simTip.classList.add("on");
      });
      el.addEventListener("pointerleave", function () { if (simTip) simTip.classList.remove("on"); });
    });

    if (simTableWrap) {
      var rowsHtml = CONDS.map(function (c) {
        var cells = TWINS.map(function (tw) {
          var rec = (DATA.sim[tw.key + "__stop__K" + st.k] || {})[c.key];
          if (!rec || rec.reach === "no") {
            return '<td class="c"><span class="chk no">&#10007;</span></td><td>&ndash;</td>';
          }
          var endB = c.key === "shuffled" ? '<span class="chk yes">5/5</span>' : '<span class="chk yes">&#10003;</span>';
          var ke = rec.ke_j || 0;
          var keStr = ke < 0.095 ? ke.toFixed(3) : ke.toFixed(2);
          return '<td class="c">' + endB + '</td><td>' + (c.ours ? '<b>' + keStr + '</b>' : keStr) + '</td>';
        }).join("");
        return '<tr class="' + (c.ours ? 'ours' : '') + '"><th>' + c.title + '</th>' + cells + '</tr>';
      }).join("");

      simTableWrap.innerHTML =
        '<table class="data-table"><caption>Hand-built MuJoCo twins at <span class="math"><i>K</i> = ' + st.k + '</span> N/m (End: travel completed; <span class="math"><i>E</i></span>: kinetic energy in J at rigid end stop &darr;)</caption>' +
        '<thead><tr><th>Feed-forward signal</th><th class="c">Empty End</th><th>Empty E (J)</th><th class="c">+3.4 kg End</th><th>+3.4 kg E (J)</th><th class="c">+35 kg End</th><th>+35 kg E (J)</th><th class="c">Oven End</th><th>Oven E (J)</th></tr></thead>' +
        '<tbody>' + rowsHtml + '</tbody></table>';
    }
  }

  function updateSim() {
    var tw = TWINS[st.twinIdx];
    var recMap = DATA.sim[tw.key + "__stop__K" + st.k] || {};
    simApp.querySelectorAll("[data-sim-twin]").forEach(function (b, i) {
      b.setAttribute("aria-selected", i === st.twinIdx ? "true" : "false");
    });
    simApp.querySelectorAll("[data-sim-k]").forEach(function (b) {
      b.setAttribute("aria-selected", b.getAttribute("data-sim-k") === st.k ? "true" : "false");
    });

    CONDS.forEach(function (c, i) {
      statsEls[i].innerHTML = formatStatBadge(recMap[c.key], c.key);
      var base = "videos/sim_panels/" + tw.key + "_K" + st.k + "_" + c.key;
      if (vids[i].getAttribute("data-base") !== base) {
        vids[i].setAttribute("data-base", base);
        vids[i].poster = base + ".jpg" + VER;
        vids[i].src = base + ".mp4" + VER;
        vids[i].load();
      }
      var p = vids[i].play(); if (p && p.catch) p.catch(function () {});
    });

    renderImpactSummary();
  }

  simApp.querySelectorAll("[data-sim-twin]").forEach(function (b) {
    b.addEventListener("click", function () {
      st.twinIdx = parseInt(b.getAttribute("data-sim-twin"), 10);
      updateSim();
    });
  });
  simApp.querySelectorAll("[data-sim-k]").forEach(function (b) {
    b.addEventListener("click", function () {
      st.k = b.getAttribute("data-sim-k");
      updateSim();
    });
  });
  simApp.querySelectorAll("[data-sim-view]").forEach(function (b) {
    b.addEventListener("click", function () {
      st.view = b.getAttribute("data-sim-view");
      simApp.querySelectorAll("[data-sim-view]").forEach(function (x) { x.setAttribute("aria-selected", x === b ? "true" : "false"); });
      if (simSvgWrap) simSvgWrap.hidden = (st.view !== "chart");
      if (simLegend) simLegend.hidden = (st.view !== "chart");
      if (simTableWrap) simTableWrap.hidden = (st.view !== "table");
    });
  });

  updateSim();
})();
