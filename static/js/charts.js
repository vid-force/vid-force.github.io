/* Chapter 01 & 03: Method Pipeline, Prototype Prior Lab, Data-Efficiency Ablations & Wild 46-Episode Explorer */
(function () {
  "use strict";
  var DATA = window.VIDFORCE_DATA;
  if (!DATA) return;

  /* 1.1 Interactive 5-stage Method Pipeline (LaTeX-style inline math woven into prose) */
  var pipeSteps = document.querySelectorAll("[data-pipe-step]");
  var pipeDetail = document.getElementById("pipeDetail");
  var PIPE_INFO = [
    {
      title: "01 &middot; RGB Clip &amp; Optional Guidance",
      body: 'Given an object-cropped video clip <span class="math"><i>V</i> &isin; &#x211D;<sup>32&times;<i>H</i>&times;<i>W</i>&times;3</sup></span>, VidForce predicts a camera-space contact trajectory <span class="math"><b>P</b> = (<b>p</b><sub><i>i</i></sub>)<sub><i>i</i>=1</sub><sup><i>N</i></sup></span> at <span class="math"><i>N</i> = 16</span> waypoints, a force profile <span class="math"><b>f</b> &isin; &#x211D;<sub>&ge;0</sub><sup><i>L</i></sup></span> over <span class="math"><i>L</i> = 32</span> normalized-time samples, and a peak estimate <span class="math"><i>F</i></span>. A 2D contact click and text prompt <span class="math"><i>q</i></span> are optional; Qwen3-VL proposes either automatically (self-click, self-prompt).'
    },
    {
      title: "02 &middot; Frozen Multi-Modal Backbones",
      body: 'D4RT tracks motion across the clip to form initial trajectory proposal <span class="math"><b>B</b></span>; DA3 estimates contact depth <span class="math"><i>z</i><sub><i>c</i></sub></span> and camera intrinsics <span class="math"><b>K</b></span>; Qwen3-VL supplies visual features and 258-D answer-probability prompt embeddings <span class="math"><b>e</b>(<i>q</i>)</span>, which a fusion transformer combines into context tokens <span class="math"><b>M</b></span> and pooled features <span class="math"><b>g</b></span>.'
    },
    {
      title: "03 &middot; Self-Organized Physical Prototype Prior",
      body: 'Visual and language cues compute softmax routing weights <span class="math"><b>&pi;</b> = softmax(<b>&ell;</b>)</span> over <span class="math"><i>K</i> = 10</span> learned prototypes <span class="math">(<i>a</i><sub><i>k</i></sub>, <b>s</b><sub><i>k</i></sub>, <b>e</b><sub><i>k</i></sub>)</span>, mixing peak force geometrically in log space via <span class="math">log <span class="bar"><i>F</i></span> = &sum;<sub><i>k</i></sub> &pi;<sub><i>k</i></sub><i>a</i><sub><i>k</i></sub></span> and temporal shape via <span class="math"><span class="bar"><b>&sigma;</b></span> = [&sum;<sub><i>k</i></sub> &pi;<sub><i>k</i></sub><b>s</b><sub><i>k</i></sub>]<sub>+</sub></span> without category labels.'
    },
    {
      title: "04 &middot; Bounded Instance Adaptation",
      body: 'Pooled features <span class="math"><b>g</b></span> predict a log-peak offset <span class="math"><i>d</i>(<b>g</b>)</span> and temporal shape offset <span class="math"><b>&eta;</b>(<b>g</b>)</span>, tailoring the shared prior to the observed interaction as <span class="math"><span class="bar"><i>F</i></span>&prime; = <span class="bar"><i>F</i></span> exp(<i>c</i> tanh(<i>d</i>(<b>g</b>)/<i>c</i>))</span> (with <span class="math"><i>c</i> = ln 2</span> bounding the multiplier to a factor of two) and <span class="math"><span class="bar"><b>&sigma;</b></span>&prime; = [<span class="bar"><b>&sigma;</b></span> + <b>&eta;</b>(<b>g</b>)]<sub>+</sub></span>.'
    },
    {
      title: "05 &middot; Joint Conditional Rectified Flow",
      body: 'Integrating a DiT velocity field <span class="math"><i>v</i><sub>&theta;</sub>(<b>y</b><sub><i>t</i></sub>, <i>t</i>; &#x1D49E;)</span> over 20 Euler steps from <span class="math"><b>y</b><sub>0</sub> = <b>0</b></span> predicts the joint residual <span class="math"><b>r</b> &isin; &#x211D;<sup>3<i>N</i>+1+<i>L</i></sup></span> across waypoint offsets, log-peak ratio, and temporal shape so motion dynamics and physical effort inform one another.'
    }
  ];
  pipeSteps.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var idx = parseInt(btn.getAttribute("data-pipe-step"), 10);
      pipeSteps.forEach(function (b, i) { b.classList.toggle("on", i === idx); b.setAttribute("aria-selected", i === idx ? "true" : "false"); });
      if (pipeDetail && PIPE_INFO[idx]) {
        pipeDetail.innerHTML = '<strong>' + PIPE_INFO[idx].title + ':</strong> ' + PIPE_INFO[idx].body;
      }
    });
  });

  /* 1.2 Learned Prototype Prior Lab */
  var protoListEl = document.getElementById("protoList");
  var protoSvg = document.getElementById("protoSvg");
  var protoLegend = document.getElementById("protoLegend");
  var protoTip = document.getElementById("protoTip");
  var protoModeBtns = document.querySelectorAll("[data-proto-mode]");
  var protoEpSelect = document.getElementById("protoEpSelect");
  var protoEpCard = document.getElementById("protoEpCard");
  var protoEpImg = document.getElementById("protoEpImg");
  var protoEpTitle = document.getElementById("protoEpTitle");
  var protoEpEmb = document.getElementById("protoEpEmb");
  var protoEpPrompt = document.getElementById("protoEpPrompt");
  var protoEpPeaks = document.getElementById("protoEpPeaks");

  if (protoListEl && protoSvg) {
    var pState = { selectedProto: 9, mode: "stages", epIdx: 2 }; /* Default: 3-Stage Refinement on Oven Door (Heavy Pull); P10 (31.3 N) on the prototype tab */
    if (protoEpSelect) {
      DATA.episodes.forEach(function (ep, i) {
        var opt = document.createElement("option");
        opt.value = String(i);
        opt.textContent = ep.title + " (" + ep.force.peak_gt.toFixed(1) + " N ref)";
        if (i === pState.epIdx) opt.selected = true;
        protoEpSelect.appendChild(opt);
      });
      protoEpSelect.addEventListener("change", function () {
        pState.epIdx = parseInt(protoEpSelect.value, 10);
        pState.mode = "stages";
        syncProtoModeBtns();
        drawProtoSvg();
      });
    }

    function syncProtoModeBtns() {
      protoModeBtns.forEach(function (b) {
        b.setAttribute("aria-selected", b.getAttribute("data-proto-mode") === pState.mode ? "true" : "false");
      });
      var isStages = pState.mode === "stages";
      if (protoEpSelect) protoEpSelect.hidden = !isStages;
      if (protoEpCard) protoEpCard.hidden = !isStages;
    }

    DATA.prototypes.forEach(function (pr, idx) {
      var pill = document.createElement("button");
      pill.type = "button";
      pill.className = "proto-pill" + (idx === pState.selectedProto ? " on" : "");
      var pctW = Math.min(100, (pr.peak_n / 32) * 100).toFixed(1);
      pill.innerHTML =
        '<div class="proto-pill-top"><span>P' + pr.id + ' · ' + pr.peak_n.toFixed(1) + ' N</span><em>' + pr.usage_pct + '%</em></div>' +
        '<div class="proto-bar"><span style="width:' + pctW + '%"></span></div>';
      pill.addEventListener("click", function () {
        pState.selectedProto = idx;
        pState.mode = "codebook";
        Array.prototype.slice.call(protoListEl.children).forEach(function (c, j) { c.classList.toggle("on", j === idx); });
        syncProtoModeBtns();
        drawProtoSvg();
      });
      protoListEl.appendChild(pill);
    });

    protoModeBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        pState.mode = b.getAttribute("data-proto-mode");
        syncProtoModeBtns();
        drawProtoSvg();
      });
    });

    function drawProtoSvg() {
      var mobP = !!(window.VFMobile && VFMobile.narrow());
      var W = mobP ? VFMobile.width(protoSvg) : 520, H = pState.mode === "stages" ? 196 : 250, padL = 40, padR = 18, padT = 14, padB = 28;
      var pw = W - padL - padR, ph = H - padT - padB;
      var out = [];
      if (pState.mode === "codebook") {
        var maxY = 35;
        var sel = DATA.prototypes[pState.selectedProto];
        if (protoLegend) {
          protoLegend.innerHTML =
            '<span><i class="line-swatch" style="background:#257de0"></i><span>Selected P' + sel.id + ' (' + sel.peak_n.toFixed(2) + ' N, <span class="math"><i>a</i><sub>' + sel.id + '</sub> = ' + sel.log_level.toFixed(2) + '</span>, ' + sel.usage_pct + '% route share)</span></span>' +
            '<span><i class="line-swatch" style="background:#f47230"></i><span>Global prior (<span class="math"><i>K</i> = 1</span>, ' + DATA.global_prior.peak_n.toFixed(1) + ' N)</span></span>' +
            '<span><i class="line-swatch" style="background:#c5c2b8"></i><span>Other 9 learned prototypes</span></span>';
        }
        for (var t = 0; t <= 5; t++) {
          var v = (maxY / 5) * t, py = padT + ph - (v / maxY) * ph;
          out.push('<line x1="' + padL + '" y1="' + py.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + py.toFixed(1) + '" stroke="var(--chart-grid)" stroke-width="1"/>');
          out.push('<text x="' + (padL - 7) + '" y="' + (py + 3.5).toFixed(1) + '" text-anchor="end" fill="var(--ink-3)" font-size="10.5" font-family="JetBrains Mono,monospace">' + Math.round(v) + '</text>');
        }
        DATA.prototypes.forEach(function (pr, idx) {
          if (idx === pState.selectedProto) return;
          var d = pr.curve_n.map(function (val, k) { return (k === 0 ? "M" : "L") + (padL + (k / 31) * pw).toFixed(1) + "," + (padT + ph - (val / maxY) * ph).toFixed(1); }).join(" ");
          out.push('<path d="' + d + '" fill="none" stroke="var(--rule)" stroke-width="1.4"/>');
        });
        var gd = DATA.global_prior.curve_n.map(function (val, k) { return (k === 0 ? "M" : "L") + (padL + (k / 31) * pw).toFixed(1) + "," + (padT + ph - (val / maxY) * ph).toFixed(1); }).join(" ");
        out.push('<path d="' + gd + '" fill="none" stroke="#f47230" stroke-width="2"/>');
        var sd = sel.curve_n.map(function (val, k) { return (k === 0 ? "M" : "L") + (padL + (k / 31) * pw).toFixed(1) + "," + (padT + ph - (val / maxY) * ph).toFixed(1); }).join(" ");
        out.push('<path d="' + sd + '" fill="none" stroke="#257de0" stroke-width="2.6"/>');
      } else {
        var ep = DATA.episodes[pState.epIdx], f = ep.force;
        var maxS = Math.max(20, Math.ceil(Math.max.apply(null, f.gt.concat(f.ours, f.adapted, f.prior)) / 10) * 10);
        if (protoLegend) {
          protoLegend.innerHTML =
            '<span><i class="line-swatch" style="background:var(--gt-line)"></i>' + f.ref_kind + ' (' + f.peak_gt.toFixed(1) + ' N)</span>' +
            '<span><i class="line-swatch" style="background:#f47230"></i>1. Routed prior (' + f.peak_prior.toFixed(1) + ' N)</span>' +
            '<span><i class="line-swatch" style="background:#00b894"></i>2. + Adaptation (' + f.peak_adapted.toFixed(1) + ' N)</span>' +
            '<span><i class="line-swatch" style="background:#257de0"></i>3. + Joint flow (' + f.peak_ours.toFixed(1) + ' N)</span>';
        }
        for (var j = 0; j <= 4; j++) {
          var vj = (maxS / 4) * j, pyj = padT + ph - (vj / maxS) * ph;
          out.push('<line x1="' + padL + '" y1="' + pyj.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + pyj.toFixed(1) + '" stroke="var(--chart-grid)" stroke-width="1"/>');
          out.push('<text x="' + (padL - 7) + '" y="' + (pyj + 3.5).toFixed(1) + '" text-anchor="end" fill="var(--ink-3)" font-size="10.5" font-family="JetBrains Mono,monospace">' + Math.round(vj) + '</text>');
        }
        [
          { arr: f.gt, c: "var(--gt-line)", w: 2.0 },
          { arr: f.prior, c: "#f47230", w: 2.0 },
          { arr: f.adapted, c: "#00b894", w: 2.0 },
          { arr: f.ours, c: "#257de0", w: 2.6 }
        ].forEach(function (s) {
          var d = s.arr.map(function (val, k) { return (k === 0 ? "M" : "L") + (padL + (k / 31) * pw).toFixed(1) + "," + (padT + ph - (val / maxS) * ph).toFixed(1); }).join(" ");
          out.push('<path d="' + d + '" fill="none" stroke="' + s.c + '" stroke-width="' + s.w + '" stroke-linecap="round"/>');
        });
        if (protoEpImg) { protoEpImg.src = ep.image; protoEpImg.alt = ep.title; }
        if (protoEpTitle) protoEpTitle.textContent = ep.title;
        if (protoEpEmb) protoEpEmb.textContent = (ep.embodiment === "human" ? "Human video · paired force ref" : "Instrumented gripper video");
        if (protoEpPrompt) protoEpPrompt.textContent = 'Prompt: "' + ep.prompt + '"';
        if (protoEpPeaks) {
          protoEpPeaks.innerHTML =
            '<span>Prior <b>' + f.peak_prior.toFixed(1) + ' N</b></span>&rarr;' +
            '<span>+ Adapt <b>' + f.peak_adapted.toFixed(1) + ' N</b></span>&rarr;' +
            '<span>+ Flow <b>' + f.peak_ours.toFixed(1) + ' N</b></span>' +
            '<span>(Ref <b>' + f.peak_gt.toFixed(1) + ' N</b>)</span>';
        }
      }
      out.push('<text x="' + (padL + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle" fill="var(--ink-3)" font-size="10.5" font-family="JetBrains Mono,monospace">' + (mobP ? "Normalized time (32 samples, N)" : "Normalized interaction time (32 samples, force in N)") + '</text>');
      protoSvg.setAttribute("viewBox", "0 0 " + W + " " + H);
      protoSvg.innerHTML = out.join("");
    }
    syncProtoModeBtns();
    drawProtoSvg();
    if (window.VFMobile) VFMobile.onChange(drawProtoSvg);
  }

  /* 1.2 Data-Efficiency, Prior Organizations, Flow & VidForce Guidance, and Force & Torque Modality */
  var ablSvg = document.getElementById("ablSvg");
  var ablLegend = document.getElementById("ablLegend");
  var ablQuestion = document.getElementById("ablQuestion");
  var ablFootnote = document.getElementById("ablFootnote");
  var ablTableWrap = document.getElementById("ablTableWrap");
  var ablSvgWrap = document.getElementById("ablSvgWrap");
  var ablTip = document.getElementById("ablTip");
  if (ablSvg) {
    var aState = { tab: "supervision", view: "chart" };
    document.querySelectorAll("[data-abl-tab]").forEach(function (b) {
      b.addEventListener("click", function () {
        aState.tab = b.getAttribute("data-abl-tab");
        document.querySelectorAll("[data-abl-tab]").forEach(function (x) { x.setAttribute("aria-selected", x === b ? "true" : "false"); });
        renderAblation();
      });
    });
    document.querySelectorAll("[data-abl-view]").forEach(function (b) {
      b.addEventListener("click", function () {
        aState.view = b.getAttribute("data-abl-view");
        document.querySelectorAll("[data-abl-view]").forEach(function (x) { x.setAttribute("aria-selected", x === b ? "true" : "false"); });
        if (ablSvgWrap) ablSvgWrap.hidden = (aState.view !== "chart");
        if (ablLegend) ablLegend.hidden = (aState.view !== "chart");
        if (ablTableWrap) ablTableWrap.hidden = (aState.view !== "table");
      });
    });

    function hBarPath(x0, y, bw, bh, rad) {
      var r = Math.min(rad, bw * 0.5);
      return "M" + x0.toFixed(1) + "," + y.toFixed(1) +
        " H" + (x0 + bw - r).toFixed(1) +
        " Q" + (x0 + bw).toFixed(1) + "," + y.toFixed(1) + " " + (x0 + bw).toFixed(1) + "," + (y + r).toFixed(1) +
        " V" + (y + bh - r).toFixed(1) +
        " Q" + (x0 + bw).toFixed(1) + "," + (y + bh).toFixed(1) + " " + (x0 + bw - r).toFixed(1) + "," + (y + bh).toFixed(1) +
        " H" + x0.toFixed(1) + " Z";
    }

    function vBarPath(x, yTop, bw, yBase, rad) {
      var h = Math.max(1, yBase - yTop), r = Math.min(rad, h * 0.5);
      return "M" + x.toFixed(1) + "," + yBase.toFixed(1) +
        " V" + (yTop + r).toFixed(1) +
        " Q" + x.toFixed(1) + "," + yTop.toFixed(1) + " " + (x + r).toFixed(1) + "," + yTop.toFixed(1) +
        " H" + (x + bw - r).toFixed(1) +
        " Q" + (x + bw).toFixed(1) + "," + yTop.toFixed(1) + " " + (x + bw).toFixed(1) + "," + (yTop + r).toFixed(1) +
        " V" + yBase.toFixed(1) + " Z";
    }

    function renderAblation() {
      var bm = DATA.benchmarks;
      var W = 760, H = 260, out = [];
      if (aState.tab === "supervision") {
        if (ablQuestion) {
          ablQuestion.innerHTML = '<strong>How data-efficient is VidForce when force measurements are scarce?</strong> With 50% of force labels (<strong>5.23 N</strong> MAE), prototypes beat the global prior trained on 100% of labels (<strong>5.61 N</strong>).';
        }
        if (ablFootnote) {
          ablFootnote.textContent = "Metric: Peak-Force Error (MAE in N, lower is better) ± sample SD across 3 training seeds. Withheld training episodes keep RGB clips and motion labels only.";
        }
        ablLegend.innerHTML =
          '<span><i style="background:#257de0"></i><span>VidForce prototypes (<span class="math"><i>K</i> = 10</span>)</span></span>' +
          '<span><i style="background:#f47230"></i><span>Global prior (<span class="math"><i>K</i> = 1</span>)</span></span>';

        H = 264;
        var padL = 56, padR = 24, padT = 26, padB = 42, pw = W - padL - padR, ph = H - padT - padB;
        var maxY = 10.0, yBase = padT + ph;
        out.push('<text x="' + padL + '" y="14" fill="var(--ink-3)" font-size="10.5" font-weight="600" font-family="JetBrains Mono,monospace">Peak-Force Error: MAE (N) ↓  (lower is better)</text>');
        [0, 2, 4, 6, 8, 10].forEach(function (v) {
          var py = yBase - (v / maxY) * ph;
          out.push('<line x1="' + padL + '" y1="' + py.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + py.toFixed(1) + '" stroke="var(--chart-grid)" stroke-width="1"/>');
          out.push('<text x="' + (padL - 8) + '" y="' + (py + 3.5).toFixed(1) + '" text-anchor="end" fill="var(--ink-3)" font-size="10.5" font-family="JetBrains Mono,monospace">' + v + ' N</text>');
        });

        var bw = 34, gap = 3, grpStep = pw / bm.supervision.length;
        bm.supervision.forEach(function (row, i) {
          var cx = padL + grpStep * (i + 0.5);
          [
            { val: row.ours, sd: row.ours_sd, c: "#257de0", x: cx - bw - gap * 0.5, lbl: "VidForce (K=10)", bold: true },
            { val: row.global, sd: row.global_sd, c: "#f47230", x: cx + gap * 0.5, lbl: "Global prior (K=1)", bold: false }
          ].forEach(function (b) {
            var yTop = yBase - (b.val / maxY) * ph;
            var yHi = yBase - ((b.val + b.sd) / maxY) * ph;
            var yLo = yBase - (Math.max(0, b.val - b.sd) / maxY) * ph;
            var xm = b.x + bw * 0.5;
            out.push('<path data-tip="' + b.lbl + ' at ' + row.share + ' force labels: ' + b.val.toFixed(2) + ' ± ' + b.sd.toFixed(2) + ' N Peak MAE" d="' + vBarPath(b.x, yTop, bw, yBase, 4) + '" fill="' + b.c + '" style="cursor:pointer"/>');
            out.push('<line x1="' + xm.toFixed(1) + '" y1="' + yHi.toFixed(1) + '" x2="' + xm.toFixed(1) + '" y2="' + yLo.toFixed(1) + '" stroke="var(--ink-2)" stroke-width="1.3"/>');
            out.push('<line x1="' + (xm - 4).toFixed(1) + '" y1="' + yHi.toFixed(1) + '" x2="' + (xm + 4).toFixed(1) + '" y2="' + yHi.toFixed(1) + '" stroke="var(--ink-2)" stroke-width="1.3"/>');
            out.push('<text x="' + xm.toFixed(1) + '" y="' + (yHi - 5).toFixed(1) + '" text-anchor="middle" fill="' + (b.bold ? 'var(--ink)' : 'var(--ink-2)') + '" font-size="10.5" font-weight="' + (b.bold ? '600' : '400') + '" font-family="JetBrains Mono,monospace">' + b.val.toFixed(2) + '</text>');
          });
          out.push('<text x="' + cx.toFixed(1) + '" y="' + (H - 14) + '" text-anchor="middle" fill="var(--ink)" font-size="11.5" font-weight="500" font-family="JetBrains Mono,monospace">' + row.share + ' force labels</text>');
        });

        ablTableWrap.innerHTML =
          '<table class="data-table"><caption>Limited force supervision: Peak-Force Error MAE (N) ↓</caption>' +
          '<thead><tr><th>Force-label share</th><th>VidForce prototypes (<span class="math"><i>K</i> = 10</span>)</th><th>Global prior (<span class="math"><i>K</i> = 1</span>)</th></tr></thead><tbody>' +
          bm.supervision.map(function (r) {
            return '<tr class="' + (r.pct === 100 ? 'ours' : '') + '"><th>' + r.share + ' of training episodes</th><td>' + r.ours.toFixed(2) + ' &plusmn; ' + r.ours_sd.toFixed(2) + '</td><td>' + r.global.toFixed(2) + ' &plusmn; ' + r.global_sd.toFixed(2) + '</td></tr>';
          }).join("") + '</tbody></table>';

      } else if (aState.tab === "priors") {
        if (ablQuestion) {
          ablQuestion.innerHTML = '<strong>How do self-organized prototypes compare with explicit category and alternative priors?</strong> Prototypes (<strong>4.81 N</strong> MAE, <strong>5.52 N</strong> Profile RMSE) match category word lists without test-time category labels.';
        }
        if (ablFootnote) {
          ablFootnote.textContent = "* Uses ground-truth object-action category list at test time (annotated GT category or LLM-assigned from the GT category list); VidForce uses no category labels.";
        }
        var priorRows = [
          { name: "VidForce (learned prototypes, K=10)", ate: 6.6, mae: 4.81, prof: 5.52, gt_cat: false, ours: true },
          { name: "Word-list prior (LLM-assigned GT cat.) *", ate: 7.1, mae: 4.86, prof: 5.92, gt_cat: true, ours: false },
          { name: "Word-list prior (GT category) *", ate: 7.1, mae: 4.94, prof: 5.88, gt_cat: true, ours: false },
          { name: "Flat clusters (k-means, K=10)", ate: 6.9, mae: 5.32, prof: 5.87, gt_cat: false, ours: false },
          { name: "Global prior + adaptation (K=1)", ate: 6.7, mae: 5.61, prof: 5.82, gt_cat: false, ours: false },
          { name: "Prototype prior (no routing loss)", ate: 6.9, mae: 5.64, prof: 5.90, gt_cat: false, ours: false },
          { name: "Direct MLP prior (matched size)", ate: 6.6, mae: 5.79, prof: 5.77, gt_cat: false, ours: false }
        ];
        H = 54 + priorRows.length * 30;
        var labelW = 266, barMaxW = W - labelW - 84, maxVal = 6.5;
        ablLegend.innerHTML =
          '<span><i style="background:#257de0"></i><span>VidForce (no category labels)</span></span>' +
          '<span><i style="background:#7f8c96"></i><span>Alternative prior organization (Peak-Force MAE in N ↓)</span></span>';
        out.push('<text x="' + labelW + '" y="14" fill="var(--ink-3)" font-size="10.5" font-weight="600" font-family="JetBrains Mono,monospace">Peak-Force Error: MAE (N) ↓  (lower is better)</text>');
        [0, 2, 4, 6].forEach(function (v) {
          var gx = labelW + (v / maxVal) * barMaxW;
          out.push('<line x1="' + gx.toFixed(1) + '" y1="22" x2="' + gx.toFixed(1) + '" y2="' + (H - 18) + '" stroke="var(--chart-grid)" stroke-width="1"/>');
        });
        priorRows.forEach(function (r, idx) {
          var y = 26 + idx * 30, bw2 = (r.mae / maxVal) * barMaxW;
          var fill = r.ours ? "#257de0" : "#7f8c96";
          out.push('<text x="' + (labelW - 10) + '" y="' + (y + 13.5) + '" text-anchor="end" fill="' + (r.ours ? 'var(--ink)' : 'var(--ink-2)') + '" font-weight="' + (r.ours ? '650' : '400') + '" font-size="12" font-family="InterVar,sans-serif">' + r.name + '</text>');
          out.push('<path data-tip="' + r.name + ' — Peak MAE: ' + r.mae.toFixed(2) + ' N · Profile RMSE: ' + r.prof.toFixed(2) + ' N · ATE: ' + r.ate.toFixed(1) + ' cm" d="' + hBarPath(labelW, y, bw2, 18, 4) + '" fill="' + fill + '" style="cursor:pointer"/>');
          out.push('<text x="' + (labelW + bw2 + 8).toFixed(1) + '" y="' + (y + 13.5) + '" fill="var(--ink)" font-size="11.5" font-weight="' + (r.ours ? '650' : '400') + '" font-family="JetBrains Mono,monospace">' + r.mae.toFixed(2) + ' N</text>');
        });
        ablTableWrap.innerHTML =
          '<table class="data-table"><caption>Prior organizations (* uses GT object-action category list at test time)</caption>' +
          '<thead><tr><th>Prior organization</th><th>ATE (cm) ↓</th><th>Peak MAE (N) ↓</th><th>Profile RMSE (N) ↓</th></tr></thead><tbody>' +
          priorRows.map(function (r) {
            return '<tr class="' + (r.ours ? 'ours' : '') + '"><th>' + r.name + '</th><td>' + r.ate.toFixed(1) + '</td><td>' + r.mae.toFixed(2) + '</td><td>' + r.prof.toFixed(2) + '</td></tr>';
          }).join("") + '</tbody></table>';

      } else if (aState.tab === "heads") {
        if (ablQuestion) {
          ablQuestion.innerHTML = '<strong>What does joint conditional flow add, and can VidForce automate click and prompt inputs?</strong> Joint flow improves over split streams and regression; all four right-hand guidance modes run the same VidForce model.';
        }
        if (ablFootnote) {
          ablFootnote.textContent = "Left: architecture head ablations (manual guidance). Right: all four rows evaluate the same VidForce checkpoint under manual vs. Qwen3-VL self-click and self-prompt. Hover any bar for ATE & Profile RMSE.";
        }
        ablLegend.innerHTML =
          '<span><i style="background:#257de0"></i><span>VidForce (manual click + prompt)</span></span>' +
          '<span><i style="background:#00b894"></i><span>VidForce (automated click / prompt)</span></span>' +
          '<span><i style="background:#7f8c96"></i><span>Ablated prediction head</span></span>';

        var headRows = [
          { name: "VidForce (joint flow)", ate: 6.6, mae: 4.81, prof: 5.52, c: "#257de0", bold: true },
          { name: "Split traj. / force flows", ate: 6.9, mae: 5.33, prof: 5.57, c: "#7f8c96", bold: false },
          { name: "One-shot regression", ate: 10.3, mae: 6.73, prof: 7.29, c: "#7f8c96", bold: false }
        ];
        var guidRows = [
          { name: "VidForce (self-click + prompt)", ate: 7.1, mae: 4.48, prof: 5.77, c: "#00b894", bold: true },
          { name: "VidForce (manual click + prompt)", ate: 6.6, mae: 4.81, prof: 5.52, c: "#257de0", bold: true },
          { name: "VidForce (self-click + self-prompt)", ate: 7.8, mae: 5.66, prof: 5.79, c: "#00b894", bold: false },
          { name: "VidForce (manual + self-prompt)", ate: 6.8, mae: 5.85, prof: 5.72, c: "#00b894", bold: false }
        ];
        H = 176;
        var maxH = 7.5;
        /* Left panel: x = 0..356; Right panel: x = 374..760 */
        [
          { title: "Head Ablation: MAE (N) ↓", xOff: 0, lw: 162, bmw: 132, arr: headRows },
          { title: "VidForce Guidance: MAE (N) ↓", xOff: 370, lw: 192, bmw: 132, arr: guidRows }
        ].forEach(function (pan) {
          out.push('<text x="' + (pan.xOff + pan.lw) + '" y="14" fill="var(--ink-3)" font-size="10.2" font-weight="600" font-family="JetBrains Mono,monospace">' + pan.title + '</text>');
          [0, 3.5, 7].forEach(function (v) {
            var gx = pan.xOff + pan.lw + (v / maxH) * pan.bmw;
            out.push('<line x1="' + gx.toFixed(1) + '" y1="22" x2="' + gx.toFixed(1) + '" y2="' + (H - 12) + '" stroke="var(--chart-grid)" stroke-width="1"/>');
          });
          pan.arr.forEach(function (r, idx) {
            var y = 28 + idx * 34, bw3 = (r.mae / maxH) * pan.bmw, x0 = pan.xOff + pan.lw;
            out.push('<text x="' + (x0 - 8) + '" y="' + (y + 13.5) + '" text-anchor="end" fill="' + (r.bold ? 'var(--ink)' : 'var(--ink-2)') + '" font-weight="' + (r.bold ? '600' : '400') + '" font-size="11.2" font-family="InterVar,sans-serif">' + r.name + '</text>');
            out.push('<path data-tip="' + r.name + ' — Peak MAE: ' + r.mae.toFixed(2) + ' N · Profile RMSE: ' + r.prof.toFixed(2) + ' N · ATE: ' + r.ate.toFixed(1) + ' cm" d="' + hBarPath(x0, y, bw3, 18, 4) + '" fill="' + r.c + '" style="cursor:pointer"/>');
            out.push('<text x="' + (x0 + bw3 + 6).toFixed(1) + '" y="' + (y + 13.5) + '" fill="var(--ink)" font-size="11" font-weight="' + (r.bold ? '600' : '400') + '" font-family="JetBrains Mono,monospace">' + r.mae.toFixed(2) + ' N</text>');
          });
        });

        ablTableWrap.innerHTML =
          '<table class="data-table"><caption>Prediction head ablations &amp; VidForce input-guidance combinations</caption>' +
          '<thead><tr><th>Group &amp; Variant</th><th>ATE (cm) ↓</th><th>Peak MAE (N) ↓</th><th>Profile RMSE (N) ↓</th></tr></thead><tbody>' +
          '<tr class="group-row"><th colspan="4">Prediction head ablation (manual click + manual prompt)</th></tr>' +
          headRows.map(function (r, i) { return '<tr class="' + (i === 0 ? 'ours' : '') + '"><th>' + r.name + '</th><td>' + r.ate.toFixed(1) + '</td><td>' + r.mae.toFixed(2) + '</td><td>' + r.prof.toFixed(2) + '</td></tr>'; }).join("") +
          '<tr class="group-row"><th colspan="4">VidForce automatic guidance (same VidForce checkpoint)</th></tr>' +
          guidRows.map(function (r) { return '<tr class="ours"><th>' + r.name + '</th><td>' + r.ate.toFixed(1) + '</td><td>' + r.mae.toFixed(2) + '</td><td>' + r.prof.toFixed(2) + '</td></tr>'; }).join("") +
          '</tbody></table>';

      } else if (aState.tab === "modality") {
        if (ablQuestion) {
          ablQuestion.innerHTML = '<strong>Does the prototype + joint-flow formulation extend beyond force to wrist torque?</strong> Re-trained on sensor-frame torque with the same recipe, VidForce reaches <strong>0.301 N m</strong> MAE (<span class="math"><i>K</i> = 10</span>) and <strong>0.285 N m</strong> (<span class="math"><i>K</i> = 20</span>), nearly halving GPT-5.5 error.';
        }
        if (ablFootnote) {
          ablFootnote.textContent = "Separate single-unit error scales: Force in Newtons (N, left) and Sensor-Frame Wrist Torque in Newton-meters (N m, right) on the 48 instrumented Hoi! evaluation sequences.";
        }
        ablLegend.innerHTML =
          '<span><i style="background:#257de0"></i><span>VidForce (learned prototypes)</span></span>' +
          '<span><i style="background:#f47230"></i><span>External baseline (GPT-5.5 / ForceSight)</span></span>' +
          '<span><i style="background:#7f8c96"></i><span>Alternative prior (<span class="math"><i>K</i> = 1</span> / k-means)</span></span>';

        var forceMod = [
          { name: "VidForce (K=10 prototypes)", mae: 4.81, rmse: 5.92, prof: "5.52", c: "#257de0", bold: true },
          { name: "Global prior (K=1)", mae: 5.61, rmse: 7.64, prof: "5.82", c: "#7f8c96", bold: false },
          { name: "GPT-5.5 (8 frames)", mae: 6.85, rmse: 11.88, prof: "–", c: "#f47230", bold: false },
          { name: "GPT-5.5 + text", mae: 6.98, rmse: 11.43, prof: "–", c: "#f47230", bold: false },
          { name: "ForceSight adapted (3rd-p)", mae: 10.30, rmse: 16.60, prof: "7.55", c: "#f47230", bold: false }
        ];
        var torqueMod = [
          { name: "VidForce (K=20 prototypes)", mae: 0.285, rmse: 0.376, prof: "0.382", c: "#257de0", bold: true },
          { name: "VidForce (K=10 prototypes)", mae: 0.301, rmse: 0.384, prof: "0.351", c: "#257de0", bold: true },
          { name: "Flat clusters (k-means)", mae: 0.308, rmse: 0.398, prof: "0.413", c: "#7f8c96", bold: false },
          { name: "GPT-5.5 + text", mae: 0.550, rmse: 0.725, prof: "–", c: "#f47230", bold: false },
          { name: "GPT-5.5 (8 frames)", mae: 0.693, rmse: 0.842, prof: "–", c: "#f47230", bold: false }
        ];
        H = 206;
        [
          { title: "3rd-Person Force: MAE (N) ↓", unit: " N", dec: 2, maxM: 11.5, xOff: 0, lw: 166, bmw: 136, arr: forceMod },
          { title: "Wrist Torque: MAE (N m) ↓", unit: " N m", dec: 3, maxM: 0.78, xOff: 374, lw: 168, bmw: 142, arr: torqueMod }
        ].forEach(function (pan) {
          out.push('<text x="' + (pan.xOff + pan.lw) + '" y="14" fill="var(--ink-3)" font-size="10.2" font-weight="600" font-family="JetBrains Mono,monospace">' + pan.title + '</text>');
          [0, 0.5, 1.0].forEach(function (f) {
            var gx = pan.xOff + pan.lw + f * pan.bmw;
            out.push('<line x1="' + gx.toFixed(1) + '" y1="22" x2="' + gx.toFixed(1) + '" y2="' + (H - 12) + '" stroke="var(--chart-grid)" stroke-width="1"/>');
          });
          pan.arr.forEach(function (r, idx) {
            var y = 28 + idx * 33, bw4 = (r.mae / pan.maxM) * pan.bmw, x0 = pan.xOff + pan.lw;
            out.push('<text x="' + (x0 - 8) + '" y="' + (y + 13.5) + '" text-anchor="end" fill="' + (r.bold ? 'var(--ink)' : 'var(--ink-2)') + '" font-weight="' + (r.bold ? '600' : '400') + '" font-size="11.2" font-family="InterVar,sans-serif">' + r.name + '</text>');
            out.push('<path data-tip="' + r.name + ' — Peak MAE: ' + r.mae.toFixed(pan.dec) + pan.unit + ' · Peak RMSE: ' + r.rmse.toFixed(pan.dec) + pan.unit + (r.prof !== "–" ? ' · Profile RMSE: ' + r.prof + pan.unit : '') + '" d="' + hBarPath(x0, y, bw4, 18, 4) + '" fill="' + r.c + '" style="cursor:pointer"/>');
            out.push('<text x="' + (x0 + bw4 + 6).toFixed(1) + '" y="' + (y + 13.5) + '" fill="var(--ink)" font-size="10.8" font-weight="' + (r.bold ? '600' : '400') + '" font-family="JetBrains Mono,monospace">' + r.mae.toFixed(pan.dec) + pan.unit + '</text>');
          });
        });

        ablTableWrap.innerHTML =
          '<table class="data-table"><caption>Cross-modality generality: Force (N) and Sensor-Frame Wrist Torque (N m) ↓</caption>' +
          '<thead><tr><th>Modality &amp; Model</th><th>Peak MAE ↓</th><th>Peak RMSE ↓</th><th>Profile RMSE ↓</th></tr></thead><tbody>' +
          '<tr class="group-row"><th colspan="4">Third-person force estimation (N)</th></tr>' +
          forceMod.map(function (r) { return '<tr class="' + (r.bold ? 'ours' : '') + '"><th>' + r.name + '</th><td>' + r.mae.toFixed(2) + '</td><td>' + r.rmse.toFixed(2) + '</td><td>' + r.prof + '</td></tr>'; }).join("") +
          '<tr class="group-row"><th colspan="4">Sensor-frame wrist torque estimation (N m)</th></tr>' +
          torqueMod.map(function (r) { return '<tr class="' + (r.bold ? 'ours' : '') + '"><th>' + r.name + '</th><td>' + r.mae.toFixed(3) + '</td><td>' + r.rmse.toFixed(3) + '</td><td>' + r.prof + '</td></tr>'; }).join("") +
          '</tbody></table>';
      }

      var mobA = null;
      if (window.VFMobile && VFMobile.narrow()) {
        var mN = function (v) { return v.toFixed(2) + " N"; };
        var tipA = function (r) { return r.name + " — Peak MAE: " + r.mae.toFixed(2) + " N · Profile RMSE: " + r.prof.toFixed(2) + " N · ATE: " + r.ate.toFixed(1) + " cm"; };
        if (aState.tab === "supervision") {
          mobA = { opts: { head: "Peak-Force Error: MAE (N) ↓", layout: "inline" }, panels: bm.supervision.map(function (row) {
            return { title: row.share + " force labels", max: 10, rows: [
              { name: "VidForce (K=10)", val: row.ours, c: "#257de0", bold: true, txt: row.ours.toFixed(2) + " ± " + row.ours_sd.toFixed(2), tip: "VidForce (K=10) at " + row.share + " force labels: " + row.ours.toFixed(2) + " ± " + row.ours_sd.toFixed(2) + " N Peak MAE" },
              { name: "Global prior (K=1)", val: row.global, c: "#f47230", bold: false, txt: row.global.toFixed(2) + " ± " + row.global_sd.toFixed(2), tip: "Global prior (K=1) at " + row.share + " force labels: " + row.global.toFixed(2) + " ± " + row.global_sd.toFixed(2) + " N Peak MAE" }
            ] };
          }) };
        } else if (aState.tab === "priors") {
          mobA = { opts: {}, panels: [{ title: "Peak-Force Error: MAE (N) ↓", max: 6.5, rows: priorRows.map(function (r) {
            return { name: r.name, val: r.mae, c: r.ours ? "#257de0" : "#7f8c96", bold: r.ours, txt: mN(r.mae), tip: tipA(r) };
          }) }] };
        } else if (aState.tab === "heads") {
          var hp = function (title, arr) { return { title: title, max: 7.5, rows: arr.map(function (r) {
            return { name: r.name, val: r.mae, c: r.c, bold: r.bold, txt: mN(r.mae), tip: tipA(r) };
          }) }; };
          mobA = { opts: {}, panels: [hp("Head Ablation: MAE (N) ↓", headRows), hp("VidForce Guidance: MAE (N) ↓", guidRows)] };
        } else if (aState.tab === "modality") {
          var mp = function (title, unit, dec, max, arr) { return { title: title, max: max, rows: arr.map(function (r) {
            return { name: r.name, val: r.mae, c: r.c, bold: r.bold, txt: r.mae.toFixed(dec) + unit, tip: r.name + " — Peak MAE: " + r.mae.toFixed(dec) + unit + " · Peak RMSE: " + r.rmse.toFixed(dec) + unit + (r.prof !== "–" ? " · Profile RMSE: " + r.prof + unit : "") };
          }) }; };
          mobA = { opts: {}, panels: [mp("3rd-Person Force: MAE (N) ↓", " N", 2, 11.5, forceMod), mp("Wrist Torque: MAE (N m) ↓", " N m", 3, 0.78, torqueMod)] };
        }
      }
      if (mobA) VFMobile.hbars(ablSvg, mobA.panels, mobA.opts);
      else {
        ablSvg.setAttribute("viewBox", "0 0 " + W + " " + H);
        ablSvg.innerHTML = out.join("");
      }
      ablSvg.querySelectorAll("[data-tip]").forEach(function (el) {
        el.addEventListener("pointerenter", function (e) {
          if (!ablTip) return;
          ablTip.textContent = el.getAttribute("data-tip");
          var rect = ablSvg.getBoundingClientRect();
          ablTip.style.left = Math.min(rect.width - 210, Math.max(8, e.clientX - rect.left + 10)) + "px";
          ablTip.style.top = Math.max(6, e.clientY - rect.top - 36) + "px";
          ablTip.classList.add("on");
        });
        el.addEventListener("pointerleave", function () { if (ablTip) ablTip.classList.remove("on"); });
      });
    }
    renderAblation();
    if (window.VFMobile) VFMobile.onChange(renderAblation);

    /* 1.3 Extended Analysis: Heavy & Tail Regimes, K-Sweep, Human Transfer & Motion Cues, and Inference Runtime */
    var deepSvg = document.getElementById("deepSvg");
    var deepLegend = document.getElementById("deepLegend");
    var deepQuestion = document.getElementById("deepQuestion");
    var deepFootnote = document.getElementById("deepFootnote");
    var deepTableWrap = document.getElementById("deepTableWrap");
    var deepSvgWrap = document.getElementById("deepSvgWrap");
    var deepTip = document.getElementById("deepTip");
    if (deepSvg) {
      var dState = { tab: "regimes", view: "chart" };
      document.querySelectorAll("[data-deep-tab]").forEach(function (b) {
        b.addEventListener("click", function () {
          dState.tab = b.getAttribute("data-deep-tab");
          document.querySelectorAll("[data-deep-tab]").forEach(function (x) { x.setAttribute("aria-selected", x === b ? "true" : "false"); });
          renderDeep();
        });
      });
      document.querySelectorAll("[data-deep-view]").forEach(function (b) {
        b.addEventListener("click", function () {
          dState.view = b.getAttribute("data-deep-view");
          document.querySelectorAll("[data-deep-view]").forEach(function (x) { x.setAttribute("aria-selected", x === b ? "true" : "false"); });
          if (deepSvgWrap) deepSvgWrap.hidden = (dState.view !== "chart");
          if (deepLegend) deepLegend.hidden = (dState.view !== "chart");
          if (deepTableWrap) deepTableWrap.hidden = (dState.view !== "table");
        });
      });

      function renderDeep() {
        var W = 760, H = 220, out = [];
        if (dState.tab === "regimes") {
          if (deepQuestion) {
            deepQuestion.innerHTML = '<strong>Where do effort-organized prototypes help most across force ranges and rare objects?</strong> Global and MLP priors degrade on heavy pulls (&ge;20 N: <strong>11.82–13.94 N</strong> MAE vs. <strong>7.26 N</strong> VidForce), while category word-lists degrade on tail objects (&ldquo;Others&rdquo;: <strong>6.89–12.07 N</strong> vs. <strong>1.77 N</strong> VidForce).';
          }
          if (deepFootnote) {
            deepFootnote.textContent = "* Uses ground-truth object-action category list at test time. Subsets of the 48 instrumented Eval sequences: Light <20 N (n=39), Heavy >=20 N (n=9), and Tail \"Others\" outside drawer/cupboard/oven/fridge (n=3).";
          }
          deepLegend.innerHTML =
            '<span><i style="background:#257de0"></i><span>VidForce (<span class="math"><i>K</i> = 10</span>, no category labels)</span></span>' +
            '<span><i style="background:#f47230"></i><span>Category word-list / lookup *</span></span>' +
            '<span><i style="background:#7f8c96"></i><span>Alternative label-free prior</span></span>';

          var regRows = [
            { name: "VidForce (K=10)", short: "VidForce (K=10)", light: 4.24, heavy: 7.26, tail: 1.77, all: 4.81, c: "#257de0", bold: true },
            { name: "Word-list (LLM GT cat.) *", short: "Word-list (LLM) *", light: 4.72, heavy: 5.48, tail: 6.89, all: 4.86, c: "#f47230", bold: false },
            { name: "Word-list (GT cat.) *", short: "Word-list (GT) *", light: 4.43, heavy: 7.14, tail: 3.42, all: 4.94, c: "#f47230", bold: false },
            { name: "Flat clusters (k-means)", short: "k-means (K=10)", light: 4.80, heavy: 7.56, tail: 5.06, all: 5.32, c: "#7f8c96", bold: false },
            { name: "Global prior (K=1)", short: "Global (K=1)", light: 4.18, heavy: 11.82, tail: 2.57, all: 5.61, c: "#7f8c96", bold: false },
            { name: "Direct MLP prior", short: "Direct MLP", light: 3.91, heavy: 13.94, tail: 2.95, all: 5.79, c: "#7f8c96", bold: false },
            { name: "Category-mean lookup *", short: "Cat. lookup *", light: 4.60, heavy: 12.53, tail: 12.07, all: 6.09, c: "#f47230", bold: false }
          ];
          H = 248;
          var lw0 = 128;
          var cols = [
            { key: "light", title: "Light <20 N (n=39)", x0: lw0, bmw: 142, maxV: 15.0 },
            { key: "heavy", title: "Heavy >=20 N (n=9)", x0: lw0 + 210, bmw: 142, maxV: 15.0 },
            { key: "tail", title: "Tail \"Others\" (n=3)", x0: lw0 + 420, bmw: 142, maxV: 15.0 }
          ];
          cols.forEach(function (col) {
            out.push('<text x="' + col.x0 + '" y="14" fill="var(--ink-3)" font-size="10.2" font-weight="600" font-family="JetBrains Mono,monospace">' + col.title + ' ↓</text>');
            [0, 7.5, 15].forEach(function (v) {
              var gx = col.x0 + (v / col.maxV) * col.bmw;
              out.push('<line x1="' + gx.toFixed(1) + '" y1="22" x2="' + gx.toFixed(1) + '" y2="' + (H - 10) + '" stroke="var(--chart-grid)" stroke-width="1"/>');
            });
          });
          regRows.forEach(function (r, idx) {
            var y = 28 + idx * 30;
            out.push('<text x="' + (lw0 - 10) + '" y="' + (y + 13.5) + '" text-anchor="end" fill="' + (r.bold ? 'var(--ink)' : 'var(--ink-2)') + '" font-weight="' + (r.bold ? '650' : '400') + '" font-size="11.2" font-family="InterVar,sans-serif">' + r.short + '</text>');
            cols.forEach(function (col) {
              var val = r[col.key], bwR = (val / col.maxV) * col.bmw;
              out.push('<path data-tip="' + r.name + ' on ' + col.title + ': ' + val.toFixed(2) + ' N Peak MAE (Overall: ' + r.all.toFixed(2) + ' N)" d="' + hBarPath(col.x0, y, bwR, 18, 4) + '" fill="' + r.c + '" style="cursor:pointer"/>');
              out.push('<text x="' + (col.x0 + bwR + 5).toFixed(1) + '" y="' + (y + 13.5) + '" fill="var(--ink)" font-size="10.5" font-weight="' + (r.bold ? '650' : '400') + '" font-family="JetBrains Mono,monospace">' + val.toFixed(2) + '</text>');
            });
          });
          deepTableWrap.innerHTML =
            '<table class="data-table"><caption>Peak-Force Error MAE (N) ↓ split by force range and tail objects (* uses GT category list at test time)</caption>' +
            '<thead><tr><th>Prior type</th><th>Overall (48) ↓</th><th>Light &lt;20 N (n=39) ↓</th><th>Heavy &ge;20 N (n=9) ↓</th><th>Tail &ldquo;Others&rdquo; (n=3) ↓</th></tr></thead><tbody>' +
            regRows.map(function (r) {
              return '<tr class="' + (r.bold ? 'ours' : '') + '"><th>' + r.name + '</th><td>' + r.all.toFixed(2) + '</td><td>' + r.light.toFixed(2) + '</td><td>' + r.heavy.toFixed(2) + '</td><td>' + r.tail.toFixed(2) + '</td></tr>';
            }).join("") + '</tbody></table>';

        } else if (dState.tab === "ksweep") {
          if (deepQuestion) {
            deepQuestion.innerHTML = '<strong>Why <span class="math"><i>K</i> = 10</span> prototypes?</strong> The method is agnostic to the prototype count <span class="math"><i>K</i></span>: Peak MAE stays stable across <span class="math"><i>K</i> = 5</span> to <span class="math">30</span> (<strong>4.81–5.32 N</strong> vs. <strong>5.61 N</strong> at <span class="math"><i>K</i> = 1</span>), and <span class="math"><i>K</i> = 10</span> is the largest count where <strong>100%</strong> of prototypes stay active.';
          }
          if (deepFootnote) {
            deepFootnote.textContent = "Left: Peak-Force Error MAE (N) ↓ across K. Right: share of prototypes carrying the top routing weight on at least one sequence (Used %). Beyond K = 10, extra slots remain unused.";
          }
          deepLegend.innerHTML =
            '<span><i style="background:#257de0"></i><span>Selected default (<span class="math"><i>K</i> = 10</span>: 4.81 N MAE, 10/10 active)</span></span>' +
            '<span><i style="background:#00b894"></i><span>Other prototype counts (<span class="math"><i>K</i> = 5..30</span>)</span></span>' +
            '<span><i style="background:#7f8c96"></i><span>Single global prior (<span class="math"><i>K</i> = 1</span>)</span></span>';

          var kRows = [
            { k: "K = 1 (global)", mae: 5.61, sd: 0.28, rmse: 7.64, ate: 6.7, used: "1.0 / 1", pct: 100, eff: "1.0", c: "#7f8c96", sel: false },
            { k: "K = 5", mae: 4.83, sd: 0.47, rmse: 6.12, ate: 6.7, used: "5.0 / 5", pct: 100, eff: "4.3", c: "#00b894", sel: false },
            { k: "K = 10 (VidForce)", mae: 4.81, sd: 0.38, rmse: 5.92, ate: 6.6, used: "10.0 / 10", pct: 100, eff: "6.5", c: "#257de0", sel: true },
            { k: "K = 15", mae: 5.32, sd: 0.46, rmse: 6.66, ate: 6.7, used: "14.0 / 15", pct: 93, eff: "7.7", c: "#00b894", sel: false },
            { k: "K = 20", mae: 4.90, sd: 0.09, rmse: 6.13, ate: 6.5, used: "16.3 / 20", pct: 82, eff: "9.1", c: "#00b894", sel: false },
            { k: "K = 30", mae: 4.87, sd: 0.57, rmse: 6.19, ate: 7.0, used: "25.0 / 30", pct: 83, eff: "12.3", c: "#00b894", sel: false }
          ];
          H = 224;
          out.push('<text x="128" y="14" fill="var(--ink-3)" font-size="10.2" font-weight="600" font-family="JetBrains Mono,monospace">Peak-Force Error: MAE (N) ↓</text>');
          out.push('<text x="504" y="14" fill="var(--ink-3)" font-size="10.2" font-weight="600" font-family="JetBrains Mono,monospace">Active Prototypes: Used (%)</text>');
          [0, 3.25, 6.5].forEach(function (v) {
            var gx = 128 + (v / 6.5) * 164;
            out.push('<line x1="' + gx.toFixed(1) + '" y1="22" x2="' + gx.toFixed(1) + '" y2="' + (H - 10) + '" stroke="var(--chart-grid)" stroke-width="1"/>');
          });
          [0, 50, 100].forEach(function (v) {
            var gx = 504 + (v / 100) * 164;
            out.push('<line x1="' + gx.toFixed(1) + '" y1="22" x2="' + gx.toFixed(1) + '" y2="' + (H - 10) + '" stroke="var(--chart-grid)" stroke-width="1"/>');
          });
          kRows.forEach(function (r, idx) {
            var y = 28 + idx * 31;
            var bwL = (r.mae / 6.5) * 164, bwU = (r.pct / 100) * 164;
            out.push('<text x="118" y="' + (y + 13.5) + '" text-anchor="end" fill="' + (r.sel ? 'var(--ink)' : 'var(--ink-2)') + '" font-weight="' + (r.sel ? '650' : '400') + '" font-size="11.2" font-family="InterVar,sans-serif">' + r.k + '</text>');
            out.push('<path data-tip="' + r.k + ' — Peak MAE: ' + r.mae.toFixed(2) + ' ± ' + r.sd.toFixed(2) + ' N · Peak RMSE: ' + r.rmse.toFixed(2) + ' N · ATE: ' + r.ate.toFixed(1) + ' cm" d="' + hBarPath(128, y, bwL, 18, 4) + '" fill="' + r.c + '" style="cursor:pointer"/>');
            out.push('<text x="' + (128 + bwL + 6).toFixed(1) + '" y="' + (y + 13.5) + '" fill="var(--ink)" font-size="11" font-weight="' + (r.sel ? '650' : '400') + '" font-family="JetBrains Mono,monospace">' + r.mae.toFixed(2) + ' N</text>');

            out.push('<text x="494" y="' + (y + 13.5) + '" text-anchor="end" fill="' + (r.sel ? 'var(--ink)' : 'var(--ink-2)') + '" font-weight="' + (r.sel ? '650' : '400') + '" font-size="11.2" font-family="JetBrains Mono,monospace">' + r.used + '</text>');
            out.push('<path data-tip="' + r.k + ' — Active prototypes: ' + r.used + ' (' + r.pct + '%) · Effective entropy count: ' + r.eff + '" d="' + hBarPath(504, y, bwU, 18, 4) + '" fill="' + r.c + '" style="cursor:pointer"/>');
            out.push('<text x="' + (504 + bwU + 6).toFixed(1) + '" y="' + (y + 13.5) + '" fill="var(--ink)" font-size="11" font-weight="' + (r.sel ? '650' : '400') + '" font-family="JetBrains Mono,monospace">' + r.pct + '%</text>');
          });
          deepTableWrap.innerHTML =
            '<table class="data-table"><caption>Prototype count sweep: error and active prototype utilization</caption>' +
            '<thead><tr><th>Prototypes (<span class="math"><i>K</i></span>)</th><th>Used (of <span class="math"><i>K</i></span>)</th><th>Used (%)</th><th>Effective</th><th>ATE (cm) ↓</th><th>Peak MAE (N) ↓</th><th>Peak RMSE (N) ↓</th></tr></thead><tbody>' +
            kRows.map(function (r) {
              return '<tr class="' + (r.sel ? 'ours' : '') + '"><th>' + r.k + '</th><td>' + r.used + '</td><td>' + r.pct + '%</td><td>' + r.eff + '</td><td>' + r.ate.toFixed(1) + '</td><td>' + r.mae.toFixed(2) + ' &plusmn; ' + r.sd.toFixed(2) + '</td><td>' + r.rmse.toFixed(2) + '</td></tr>';
            }).join("") + '</tbody></table>';

        } else if (dState.tab === "transfer") {
          if (deepQuestion) {
            deepQuestion.innerHTML = '<strong>Do paired gripper references transfer force to bare-hand video, and what does the dense 4D motion field add?</strong> Paired supervision cuts bare-hand force error from <strong>18.79 N</strong> to <strong>10.64 N</strong>, while D4RT dense motion tracks cut force MAE from <strong>6.98 N</strong> to <strong>5.38 N</strong> (ATE <strong>10.1 &rarr; 7.6 cm</strong>).';
          }
          if (deepFootnote) {
            deepFootnote.textContent = "Left: 40 human evaluation clips scored against the paired instrumented-gripper execution of the same object & action. Right: controlled ablation of the dense 1,088-track D4RT motion field (Table 5 right half).";
          }
          deepLegend.innerHTML =
            '<span><i style="background:#257de0"></i><span>With paired ref. / with dense 4D motion field</span></span>' +
            '<span><i style="background:#7f8c96"></i><span>Ablated (no paired ref. / no dense motion field)</span></span>';

          var pairItems = [
            { name: "With paired ref. (Peak MAE)", val: 10.64, sd: "0.50", ate: "7.9 cm", c: "#257de0", bold: true },
            { name: "No paired ref. (Peak MAE)", val: 18.79, sd: "4.14", ate: "7.5 cm", c: "#7f8c96", bold: false },
            { name: "With paired ref. (Profile RMSE)", val: 9.83, sd: "0.24", ate: "7.9 cm", c: "#257de0", bold: true },
            { name: "No paired ref. (Profile RMSE)", val: 14.22, sd: "2.01", ate: "7.5 cm", c: "#7f8c96", bold: false }
          ];
          var motItems = [
            { name: "All motion cues (Peak MAE)", val: 5.38, unit: " N", maxV: 11.0, tip: "Control with dense motion field — Peak MAE: 5.38 ± 0.23 N · Profile RMSE: 5.58 N · ATE: 7.6 cm", c: "#257de0", bold: true },
            { name: "No dense field (Peak MAE)", val: 6.98, unit: " N", maxV: 11.0, tip: "Without dense motion field — Peak MAE: 6.98 ± 0.34 N · Profile RMSE: 7.01 N · ATE: 10.1 cm", c: "#7f8c96", bold: false },
            { name: "All motion cues (Traj. ATE)", val: 7.6, unit: " cm", maxV: 11.0, tip: "Control with dense motion field — Trajectory ATE: 7.6 ± 0.5 cm", c: "#257de0", bold: true },
            { name: "No dense field (Traj. ATE)", val: 10.1, unit: " cm", maxV: 11.0, tip: "Without dense motion field — Trajectory ATE: 10.1 ± 0.6 cm", c: "#7f8c96", bold: false }
          ];
          H = 182;
          out.push('<text x="184" y="14" fill="var(--ink-3)" font-size="10.2" font-weight="600" font-family="JetBrains Mono,monospace">Human Video Transfer: Error (N) ↓</text>');
          out.push('<text x="562" y="14" fill="var(--ink-3)" font-size="10.2" font-weight="600" font-family="JetBrains Mono,monospace">Dense 4D Motion Field Ablation ↓</text>');
          [0, 10, 20].forEach(function (v) {
            var gx = 184 + (v / 20.5) * 130;
            out.push('<line x1="' + gx.toFixed(1) + '" y1="22" x2="' + gx.toFixed(1) + '" y2="' + (H - 12) + '" stroke="var(--chart-grid)" stroke-width="1"/>');
          });
          pairItems.forEach(function (r, idx) {
            var y = 28 + idx * 35 + (idx >= 2 ? 4 : 0), bwP = (r.val / 20.5) * 130;
            out.push('<text x="176" y="' + (y + 13.5) + '" text-anchor="end" fill="' + (r.bold ? 'var(--ink)' : 'var(--ink-2)') + '" font-weight="' + (r.bold ? '600' : '400') + '" font-size="11" font-family="InterVar,sans-serif">' + r.name + '</text>');
            out.push('<path data-tip="Human video (' + r.name + '): ' + r.val.toFixed(2) + ' ± ' + r.sd + ' N · Human ATE: ' + r.ate + '" d="' + hBarPath(184, y, bwP, 18, 4) + '" fill="' + r.c + '" style="cursor:pointer"/>');
            out.push('<text x="' + (184 + bwP + 6).toFixed(1) + '" y="' + (y + 13.5) + '" fill="var(--ink)" font-size="10.8" font-weight="' + (r.bold ? '600' : '400') + '" font-family="JetBrains Mono,monospace">' + r.val.toFixed(2) + ' N</text>');
          });
          [0, 5.5, 11].forEach(function (v) {
            var gx = 562 + (v / 11.0) * 130;
            out.push('<line x1="' + gx.toFixed(1) + '" y1="22" x2="' + gx.toFixed(1) + '" y2="' + (H - 12) + '" stroke="var(--chart-grid)" stroke-width="1"/>');
          });
          motItems.forEach(function (r, idx) {
            var y = 28 + idx * 35 + (idx >= 2 ? 4 : 0), bwM = (r.val / r.maxV) * 130;
            out.push('<text x="554" y="' + (y + 13.5) + '" text-anchor="end" fill="' + (r.bold ? 'var(--ink)' : 'var(--ink-2)') + '" font-weight="' + (r.bold ? '600' : '400') + '" font-size="11" font-family="InterVar,sans-serif">' + r.name + '</text>');
            out.push('<path data-tip="' + r.tip + '" d="' + hBarPath(562, y, bwM, 18, 4) + '" fill="' + r.c + '" style="cursor:pointer"/>');
            out.push('<text x="' + (562 + bwM + 6).toFixed(1) + '" y="' + (y + 13.5) + '" fill="var(--ink)" font-size="10.8" font-weight="' + (r.bold ? '600' : '400') + '" font-family="JetBrains Mono,monospace">' + r.val.toFixed(r.unit === " cm" ? 1 : 2) + r.unit + '</text>');
          });

          deepTableWrap.innerHTML =
            '<table class="data-table"><caption>Paired human-video supervision &amp; dense motion-field ablations (Table 5 right half)</caption>' +
            '<thead><tr><th>Ablation Study &amp; Variant</th><th>ATE (cm) ↓</th><th>Peak MAE (N) ↓</th><th>Profile RMSE (N) ↓</th></tr></thead><tbody>' +
            '<tr class="group-row"><th colspan="4">Human video vs. paired gripper force reference (40 matched recordings; 51 human ATE)</th></tr>' +
            '<tr class="ours"><th>VidForce with paired gripper force ref. (control)</th><td>7.9 &plusmn; 0.8</td><td>10.64 &plusmn; 0.50</td><td>9.83 &plusmn; 0.24</td></tr>' +
            '<tr><th>Without paired gripper force ref.</th><td>7.5 &plusmn; 0.5</td><td>18.79 &plusmn; 4.14</td><td>14.22 &plusmn; 2.01</td></tr>' +
            '<tr class="group-row"><th colspan="4">Motion cues (click-seeded control vs. removing dense 1,088-track motion field)</th></tr>' +
            '<tr class="ours"><th>All motion cues (control)</th><td>7.6 &plusmn; 0.5</td><td>5.38 &plusmn; 0.23</td><td>5.58 &plusmn; 0.13</td></tr>' +
            '<tr><th>No dense motion field</th><td>10.1 &plusmn; 0.6</td><td>6.98 &plusmn; 0.34</td><td>7.01 &plusmn; 0.48</td></tr>' +
            '</tbody></table>';

        } else if (dState.tab === "runtime") {
          if (deepQuestion) {
            deepQuestion.innerHTML = '<strong>How fast does VidForce run per 32-frame episode, and where is compute spent?</strong> End-to-end inference takes <strong>4.19 s</strong> (<strong>5.04 s</strong> fully automatic), with the trained 20-step joint flow network taking only <strong>0.07 s</strong>.';
          }
          if (deepFootnote) {
            deepFootnote.textContent = "Median latency per 32-frame Eval episode on one GPU (all models resident). Not plotted on the 0–11 s axis: Articulate-Anything takes 557 s ($0.24 Gemini API per clip); see Table view for full parameter & VRAM breakdown.";
          }
          deepLegend.innerHTML =
            '<span><i style="background:#257de0"></i><span>VidForce (trained flow / end-to-end)</span></span>' +
            '<span><i style="background:#00b894"></i><span>Frozen perception backbones</span></span>' +
            '<span><i style="background:#f47230"></i><span>External baseline</span></span>';

          var stageTime = [
            { name: "DA3 depth (32 frames)", t: 2.79, mem: "6.3 + 2.0 GiB", params: "1.69 B", c: "#00b894", bold: false },
            { name: "Qwen3-VL self-prompt + click", t: 0.86, mem: "16.3 + 0.9 GiB", params: "8.77 B", c: "#00b894", bold: false },
            { name: "OpenD4RT (1,088 tracks)", t: 0.85, mem: "4.3 + 3.1 GiB", params: "1.16 B", c: "#00b894", bold: false },
            { name: "Qwen3-VL prompt + vision", t: 0.40, mem: "(shared)", params: "(shared)", c: "#00b894", bold: false },
            { name: "Joint flow (20 Euler steps)", t: 0.07, mem: "0.2 GiB", params: "42.9 M", c: "#257de0", bold: true }
          ];
          var totTime = [
            { name: "VidForce (manual inputs)", t: 4.19, note: "3D traj + peak + profile", c: "#257de0", bold: true },
            { name: "VidForce (fully automatic)", t: 5.04, note: "includes self-click + self-prompt", c: "#257de0", bold: true },
            { name: "D4RT initialization", t: 3.64, note: "3D traj only", c: "#f47230", bold: false },
            { name: "GPT-5.5 + text (API)", t: 7.93, note: "peak only ($0.044/clip)", c: "#f47230", bold: false },
            { name: "EgoInfinity (hands)", t: 10.50, note: "human hand 3D traj only", c: "#f47230", bold: false }
          ];
          H = 206;
          out.push('<text x="180" y="14" fill="var(--ink-3)" font-size="10.2" font-weight="600" font-family="JetBrains Mono,monospace">VidForce Stage Time (s) ↓</text>');
          out.push('<text x="556" y="14" fill="var(--ink-3)" font-size="10.2" font-weight="600" font-family="JetBrains Mono,monospace">Total Episode Runtime (s) ↓</text>');
          [0, 1.5, 3.0].forEach(function (v) {
            var gx = 180 + (v / 3.1) * 132;
            out.push('<line x1="' + gx.toFixed(1) + '" y1="22" x2="' + gx.toFixed(1) + '" y2="' + (H - 12) + '" stroke="var(--chart-grid)" stroke-width="1"/>');
          });
          stageTime.forEach(function (r, idx) {
            var y = 28 + idx * 33, bwS = Math.max(3, (r.t / 3.1) * 132);
            out.push('<text x="172" y="' + (y + 13.5) + '" text-anchor="end" fill="' + (r.bold ? 'var(--ink)' : 'var(--ink-2)') + '" font-weight="' + (r.bold ? '650' : '400') + '" font-size="11" font-family="InterVar,sans-serif">' + r.name + '</text>');
            out.push('<path data-tip="' + r.name + ' — Median latency: ' + r.t.toFixed(2) + ' s · Params: ' + r.params + ' · VRAM: ' + r.mem + '" d="' + hBarPath(180, y, bwS, 18, 4) + '" fill="' + r.c + '" style="cursor:pointer"/>');
            out.push('<text x="' + (180 + bwS + 6).toFixed(1) + '" y="' + (y + 13.5) + '" fill="var(--ink)" font-size="10.8" font-weight="' + (r.bold ? '650' : '400') + '" font-family="JetBrains Mono,monospace">' + r.t.toFixed(2) + ' s</text>');
          });
          [0, 5.5, 11.0].forEach(function (v) {
            var gx = 556 + (v / 11.5) * 140;
            out.push('<line x1="' + gx.toFixed(1) + '" y1="22" x2="' + gx.toFixed(1) + '" y2="' + (H - 12) + '" stroke="var(--chart-grid)" stroke-width="1"/>');
          });
          totTime.forEach(function (r, idx) {
            var y = 28 + idx * 33, bwT = (r.t / 11.5) * 140;
            out.push('<text x="548" y="' + (y + 13.5) + '" text-anchor="end" fill="' + (r.bold ? 'var(--ink)' : 'var(--ink-2)') + '" font-weight="' + (r.bold ? '650' : '400') + '" font-size="11" font-family="InterVar,sans-serif">' + r.name + '</text>');
            out.push('<path data-tip="' + r.name + ': ' + r.t.toFixed(2) + ' s per clip (' + r.note + ')" d="' + hBarPath(556, y, bwT, 18, 4) + '" fill="' + r.c + '" style="cursor:pointer"/>');
            out.push('<text x="' + (556 + bwT + 6).toFixed(1) + '" y="' + (y + 13.5) + '" fill="var(--ink)" font-size="10.8" font-weight="' + (r.bold ? '650' : '400') + '" font-family="JetBrains Mono,monospace">' + r.t.toFixed(2) + ' s</text>');
          });

          deepTableWrap.innerHTML =
            '<table class="data-table"><caption>Inference cost per 32-frame episode (RTX PRO 6000 Blackwell, all models loaded)</caption>' +
            '<thead><tr><th>Component / Method</th><th>Parameters</th><th>GPU Memory (GiB)</th><th>Median Time (s) ↓</th></tr></thead><tbody>' +
            '<tr class="group-row"><th colspan="4">VidForce deployed pipeline breakdown</th></tr>' +
            '<tr><th>Qwen3-VL self-prompt + contact proposal (auto only)</th><td>8.77 B</td><td>16.3 + 0.9</td><td>0.86</td></tr>' +
            '<tr><th>Qwen3-VL prompt encoding + 8-frame vision tokens</th><td>(shared)</td><td>(shared) + 0.1</td><td>0.40</td></tr>' +
            '<tr><th>DA3-Nested-Giant-Large depth (32 frames)</th><td>1.69 B</td><td>6.3 + 2.0</td><td>2.79</td></tr>' +
            '<tr><th>OpenD4RT motion field (1,088 tracks)</th><td>1.16 B</td><td>4.3 + 3.1</td><td>0.85</td></tr>' +
            '<tr class="ours"><th>Trained velocity network (20 Euler flow steps; 53 ms net + I/O)</th><td>42.9 M</td><td>0.2 + &lt;0.1</td><td>0.07</td></tr>' +
            '<tr class="ours"><th>VidForce total (manual prompt &amp; contact)</th><td>11.66 B</td><td>27.6 / 30.7</td><td>4.19</td></tr>' +
            '<tr class="ours"><th>VidForce total (fully automatic: self-click + self-prompt)</th><td>11.66 B</td><td>27.6 / 30.7</td><td>5.04</td></tr>' +
            '<tr class="group-row"><th colspan="4">External baselines (same GPU &amp; episodes)</th></tr>' +
            '<tr><th>ForceSight (adapted) / CoTracker3 + DA3 / D4RT init.</th><td>1.72–2.85 B</td><td>10.7–13.7</td><td>2.95 / 3.01 / 3.64</td></tr>' +
            '<tr><th>GPT-5.5 + text / frames only (3 API calls, $0.044/clip)</th><td>API</td><td>0 (API)</td><td>7.93 / 9.40</td></tr>' +
            '<tr><th>EgoInfinity (hands, 51 human clips)</th><td>1.13 B</td><td>3.1 + 1.6</td><td>10.50</td></tr>' +
            '<tr><th>Articulate-Anything (32 Gemini 2.5 Flash calls, $0.24/clip)</th><td>API + retrieval</td><td>–</td><td>557.0</td></tr>' +
            '</tbody></table>';
        }

        var mobD = null;
        if (window.VFMobile && VFMobile.narrow()) {
          if (dState.tab === "regimes") {
            mobD = { opts: { layout: "inline" }, panels: cols.map(function (col) {
              return { title: col.title + " ↓", max: col.maxV, rows: regRows.map(function (r) {
                var v = r[col.key];
                return { name: r.short, val: v, c: r.c, bold: r.bold, txt: v.toFixed(2) + " N", tip: r.name + " on " + col.title + ": " + v.toFixed(2) + " N Peak MAE (Overall: " + r.all.toFixed(2) + " N)" };
              }) };
            }) };
          } else if (dState.tab === "ksweep") {
            mobD = { opts: { layout: "inline" }, panels: [
              { title: "Peak-Force Error: MAE (N) ↓", max: 6.5, rows: kRows.map(function (r) {
                return { name: r.k, val: r.mae, c: r.c, bold: r.sel, txt: r.mae.toFixed(2) + " N", tip: r.k + " — Peak MAE: " + r.mae.toFixed(2) + " ± " + r.sd.toFixed(2) + " N · Peak RMSE: " + r.rmse.toFixed(2) + " N · ATE: " + r.ate.toFixed(1) + " cm" };
              }) },
              { title: "Active Prototypes: Used (%)", max: 100, rows: kRows.map(function (r) {
                return { name: r.k, val: r.pct, c: r.c, bold: r.sel, txt: r.pct + "% (" + r.used + ")", tip: r.k + " — Active prototypes: " + r.used + " (" + r.pct + "%) · Effective entropy count: " + r.eff };
              }) }
            ] };
          } else if (dState.tab === "transfer") {
            mobD = { opts: {}, panels: [
              { title: "Human Video Transfer: Error (N) ↓", max: 20.5, rows: pairItems.map(function (r) {
                return { name: r.name, val: r.val, c: r.c, bold: r.bold, txt: r.val.toFixed(2) + " N", tip: "Human video (" + r.name + "): " + r.val.toFixed(2) + " ± " + r.sd + " N · Human ATE: " + r.ate };
              }) },
              { title: "Dense 4D Motion Field Ablation ↓", max: 11.0, rows: motItems.map(function (r) {
                return { name: r.name, val: r.val, c: r.c, bold: r.bold, txt: r.val.toFixed(r.unit === " cm" ? 1 : 2) + r.unit, tip: r.tip };
              }) }
            ] };
          } else if (dState.tab === "runtime") {
            mobD = { opts: {}, panels: [
              { title: "VidForce Stage Time (s) ↓", max: 3.1, rows: stageTime.map(function (r) {
                return { name: r.name, val: r.t, c: r.c, bold: r.bold, txt: r.t.toFixed(2) + " s", tip: r.name + " — Median latency: " + r.t.toFixed(2) + " s · Params: " + r.params + " · VRAM: " + r.mem };
              }) },
              { title: "Total Episode Runtime (s) ↓", max: 11.5, rows: totTime.map(function (r) {
                return { name: r.name, val: r.t, c: r.c, bold: r.bold, txt: r.t.toFixed(2) + " s", tip: r.name + ": " + r.t.toFixed(2) + " s per clip (" + r.note + ")" };
              }) }
            ] };
          }
        }
        if (mobD) VFMobile.hbars(deepSvg, mobD.panels, mobD.opts);
        else {
          deepSvg.setAttribute("viewBox", "0 0 " + W + " " + H);
          deepSvg.innerHTML = out.join("");
        }
        deepSvg.querySelectorAll("[data-tip]").forEach(function (el) {
          el.addEventListener("pointerenter", function (e) {
            if (!deepTip) return;
            deepTip.textContent = el.getAttribute("data-tip");
            var rect = deepSvg.getBoundingClientRect();
            deepTip.style.left = Math.min(rect.width - 220, Math.max(8, e.clientX - rect.left + 10)) + "px";
            deepTip.style.top = Math.max(6, e.clientY - rect.top - 36) + "px";
            deepTip.classList.add("on");
          });
          el.addEventListener("pointerleave", function () { if (deepTip) deepTip.classList.remove("on"); });
        });
      }
      renderDeep();
      if (window.VFMobile) VFMobile.onChange(renderDeep);
    }
  }

  /* 3.2 Real-World 46-Episode Kitchen Peak-Force Compact Plot + Dense Summary Table */
  var wildSvg = document.getElementById("wildSvg");
  var wildTip = document.getElementById("wildTip");
  var wildDenseWrap = document.getElementById("wildDenseTableWrap");
  if (wildSvg && DATA.wild) {
    var wMode = "auto";
    document.querySelectorAll("[data-wild-mode]").forEach(function (b) {
      b.addEventListener("click", function () {
        wMode = b.getAttribute("data-wild-mode");
        document.querySelectorAll("[data-wild-mode]").forEach(function (x) { x.setAttribute("aria-selected", x === b ? "true" : "false"); });
        drawWild();
      });
    });

    function median(arr) {
      if (!arr.length) return null;
      var s = arr.slice().sort(function (a, b) { return a - b; });
      var m = Math.floor(s.length / 2);
      return s.length % 2 ? s[m] : 0.5 * (s[m - 1] + s[m]);
    }

    function drawWild() {
      var objs = ["oven door", "drawer", "dishwasher door", "freezer drawer", "cabinet door", "refrigerator door"];
      var W = (window.VFMobile && VFMobile.narrow()) ? VFMobile.width(wildSvg) : 490, H = 196, labelW = 114, padR = 16, pw = W - labelW - padR, maxN = 56;
      var out = [], tblRows = [];
      [0, 10, 20, 30, 40, 50].forEach(function (v) {
        var px = labelW + (v / maxN) * pw;
        out.push('<line x1="' + px.toFixed(1) + '" y1="10" x2="' + px.toFixed(1) + '" y2="' + (H - 22) + '" stroke="var(--chart-grid)" stroke-width="1"/>');
        out.push('<text x="' + px.toFixed(1) + '" y="' + (H - 7) + '" text-anchor="middle" fill="var(--ink-3)" font-size="9.8" font-family="JetBrains Mono,monospace">' + v + ' N</text>');
      });

      objs.forEach(function (obj, idx) {
        var yMid = 23 + idx * 27;
        var scaleVal = DATA.wild.luggage_scale_open_n[obj];
        var shortObj = obj.charAt(0).toUpperCase() + obj.slice(1);
        var label = shortObj + (scaleVal === null ? " †" : "");
        out.push('<line x1="' + labelW + '" y1="' + yMid + '" x2="' + (W - padR) + '" y2="' + yMid + '" stroke="var(--chart-grid)" stroke-width="1"/>');
        out.push('<text x="' + (labelW - 8) + '" y="' + (yMid + 3.5) + '" text-anchor="end" fill="var(--ink)" font-size="11" font-weight="550" font-family="InterVar,sans-serif">' + label + '</text>');

        var rowMeds = { open: null, close: null, n: 0 };
        ["open", "close"].forEach(function (act) {
          var yRow = act === "open" ? yMid - 4.5 : yMid + 5;
          var color = act === "open" ? "#257de0" : "#f47230";
          var eps = DATA.wild.episodes.filter(function (e) { return e.object === obj && e.action === act && e.conds[wMode]; });
          rowMeds.n += eps.length;
          var validPeaks = [];
          eps.forEach(function (e) {
            var c = e.conds[wMode], px = labelW + (Math.min(maxN, c.peak_n) / maxN) * pw;
            if (!c.misread) validPeaks.push(c.peak_n);
            if (c.misread) {
              out.push('<text data-wtip="' + label + ' (' + act + ', misread prompt): ' + c.peak_n.toFixed(1) + ' N" x="' + px.toFixed(1) + '" y="' + (yRow + 3.2) + '" text-anchor="middle" fill="#a5a299" font-size="10" style="cursor:pointer">×</text>');
            } else {
              out.push('<circle data-wtip="' + label + ' · ' + act + ' (ep ' + e.index + '): ' + c.peak_n.toFixed(1) + ' N" cx="' + px.toFixed(1) + '" cy="' + yRow + '" r="3.1" fill="' + color + '" fill-opacity="0.52" style="cursor:pointer"/>');
            }
          });
          var med = median(validPeaks);
          rowMeds[act] = med;
          if (med !== null) {
            var mx = labelW + (Math.min(maxN, med) / maxN) * pw;
            out.push('<circle data-wtip="' + label + ' · ' + act + ' median (' + validPeaks.length + ' episodes): ' + med.toFixed(1) + ' N" cx="' + mx.toFixed(1) + '" cy="' + yRow + '" r="4.8" fill="' + color + '" stroke="var(--chart-ring)" stroke-width="1.8" style="cursor:pointer"/>');
          }
        });

        if (scaleVal !== null && scaleVal !== undefined) {
          var sx = labelW + (Math.min(maxN, scaleVal) / maxN) * pw, sy = yMid - 4.5;
          out.push('<polygon data-wtip="' + label + ' · luggage-scale opening reading: ' + scaleVal.toFixed(1) + ' N" points="' + sx.toFixed(1) + ',' + (sy - 5) + ' ' + (sx + 5).toFixed(1) + ',' + sy + ' ' + sx.toFixed(1) + ',' + (sy + 5) + ' ' + (sx - 5).toFixed(1) + ',' + sy + '" fill="var(--chart-ring)" stroke="var(--gt-line)" stroke-width="1.5" style="cursor:pointer"/>');
        }

        tblRows.push(
          '<tr><th>' + label + '</th><td>' + rowMeds.n + '</td>' +
          '<td class="open-col">' + (rowMeds.open !== null ? rowMeds.open.toFixed(1) + ' N' : '–') + '</td>' +
          '<td class="close-col">' + (rowMeds.close !== null ? rowMeds.close.toFixed(1) + ' N' : '–') + '</td>' +
          '<td>' + (scaleVal !== null && scaleVal !== undefined ? scaleVal.toFixed(1) + ' N' : '†') + '</td></tr>'
        );
      });

      if (wildDenseWrap) {
        wildDenseWrap.innerHTML =
          '<table class="wild-dense-table" aria-label="Median predicted peak forces across 46 real-world interactions">' +
          '<thead><tr><th>Object</th><th>Eps</th><th>Open med.</th><th>Close med.</th><th>Scale</th></tr></thead>' +
          '<tbody>' + tblRows.join("") + '</tbody></table>';
      }

      wildSvg.setAttribute("viewBox", "0 0 " + W + " " + H);
      wildSvg.innerHTML = out.join("");
      wildSvg.querySelectorAll("[data-wtip]").forEach(function (el) {
        el.addEventListener("pointerenter", function (e) {
          if (!wildTip) return;
          wildTip.textContent = el.getAttribute("data-wtip");
          var rect = wildSvg.getBoundingClientRect();
          wildTip.style.left = Math.min(rect.width - 210, Math.max(8, e.clientX - rect.left + 10)) + "px";
          wildTip.style.top = Math.max(6, e.clientY - rect.top - 34) + "px";
          wildTip.classList.add("on");
        });
        el.addEventListener("pointerleave", function () { if (wildTip) wildTip.classList.remove("on"); });
      });
    }
    drawWild();
    if (window.VFMobile) VFMobile.onChange(drawWild);
  }
})();
