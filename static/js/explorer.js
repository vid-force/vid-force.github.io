/* Chapter 02: Interactive WebGL2 4D DA3 Depth-Lifted Scene + 2D Header Clip + Multi-Baseline 3D Trajectory & Force Explorer */
(function () {
  "use strict";
  var DATA = window.VIDFORCE_DATA;
  var root = document.getElementById("explorerApp");
  if (!DATA || !root) return;

  var epStrip = document.getElementById("exEpStrip");
  var stripLeftBtn = document.getElementById("exStripLeft");
  var stripRightBtn = document.getElementById("exStripRight");
  var prevEpBtn = document.getElementById("exPrevEpBtn");
  var nextEpBtn = document.getElementById("exNextEpBtn");
  var countLabel = document.getElementById("exCountLabel");
  var glCanvas = document.getElementById("ex3dCanvas");
  var ovCanvas = document.getElementById("ex3dOverlay");
  var vid2d = document.getElementById("ex2dVid");
  var titleBadge = document.getElementById("exTitleBadge");
  var promptBadge = document.getElementById("exPromptBadge");
  var statusBadge = document.getElementById("ex3dStatus");
  var methodBar = document.getElementById("exMethodToggles");
  var forceSvg = document.getElementById("exForceSvg");
  var forceLegend = document.getElementById("exForceLegend");
  var forceTip = document.getElementById("exForceTip");
  var scrub = document.getElementById("exScrub");
  var playBtn = document.getElementById("exPlayBtn");
  var timeOut = document.getElementById("exTimeLabel");
  var alignBtn = document.getElementById("exAlignToggle");

  var METHODS = [
    { key: "gt", label: "Ground truth", color: "var(--gt-line)", canvasDark: "#f0f5f7", canvasDay: "#172026", width: 3.0 },
    { key: "ours", label: "VidForce", color: "#257de0", width: 4.2 },
    { key: "d4rt", label: "D4RT init.", color: "#f47230", width: 2.5 },
    { key: "ct3", label: "CoTracker3 + DA3", color: "#00b894", width: 2.5 },
    { key: "aa", label: "Articulate-Anything", color: "#6a4ce2", width: 2.3 },
    { key: "egoinf", label: "EgoInfinity", color: "#ee7fac", width: 2.5 }
  ];

  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var st = {
    epIdx: 0, yaw: 0.18, pitch: 0.20, autoOrbit: !reduced,
    dragging: false, lx: 0, ly: 0,
    clipFrac: 0.45, playing: !reduced, alignStart: true,
    enabled: { gt: true, ours: true, d4rt: true, ct3: true, aa: false, egoinf: true },
    texCache: {}, activeTex: null, loadingSlug: ""
  };

  /* Initialize WebGL2 connected-quad 3D DA3 renderer (200 x 150 grid) */
  var gl = glCanvas ? glCanvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: false }) : null;
  var glProg = null, glVao = null, nQuads = 0, uLocs = {};
  if (gl) {
    var vs = "#version 300 es\nprecision highp float;\nin vec4 aQuad;\n" +
      "uniform sampler2D uRgbTex;\nuniform sampler2D uDepthTex;\n" +
      "uniform ivec2 uTile0;\nuniform ivec2 uTile1;\nuniform float uBlend;\n" +
      "uniform vec4 uKGrid;\nuniform vec2 uZRange;\nuniform vec3 uPivot;\n" +
      "uniform vec4 uAngles;\nuniform float uCamDist;\nuniform vec2 uScale;\nout vec3 vColor;\n" +
      "float decZ(vec4 d){ return uZRange.x + ((floor(d.r*255.0+0.5)*4.0 + floor((d.g*255.0+0.5)/64.0))/1023.0)*(uZRange.y-uZRange.x); }\n" +
      "void main(){\n" +
      "  ivec2 q = ivec2(int(aQuad.x), int(aQuad.y)), o = ivec2(int(aQuad.z), int(aQuad.w));\n" +
      "  vec4 q0 = texelFetch(uDepthTex, uTile0 + q, 0), q1 = texelFetch(uDepthTex, uTile1 + q, 0);\n" +
      "  bool bl = (q0.b > 0.5) && (q1.b > 0.5);\n" +
      "  ivec2 ts = (uBlend < 0.5) ? uTile0 : uTile1;\n" +
      "  if (!bl && ((uBlend < 0.5 ? q0.b : q1.b) < 0.5)) { gl_Position = vec4(2.0,2.0,2.0,1.0); vColor = vec3(0.0); return; }\n" +
      "  float za = decZ(texelFetch(uDepthTex, uTile0 + q + o, 0)), zb = decZ(texelFetch(uDepthTex, uTile1 + q + o, 0)), z;\n" +
      "  if (bl && abs(zb - za) < 0.05 * za) {\n" +
      "    z = mix(za, zb, uBlend);\n" +
      "    vColor = mix(texelFetch(uRgbTex, uTile0 + q + o, 0).rgb, texelFetch(uRgbTex, uTile1 + q + o, 0).rgb, uBlend);\n" +
      "  } else { z = (uBlend < 0.5) ? za : zb; vColor = texelFetch(uRgbTex, ts + q + o, 0).rgb; }\n" +
      "  vec3 p = vec3(((aQuad.x+aQuad.z)-uKGrid.z)/uKGrid.x*z, ((aQuad.y+aQuad.w)-uKGrid.w)/uKGrid.y*z, z) - uPivot;\n" +
      "  float x1 = p.x*uAngles.x + p.z*uAngles.y, z1 = -p.x*uAngles.y + p.z*uAngles.x;\n" +
      "  float y2 = p.y*uAngles.z - z1*uAngles.w, z2 = p.y*uAngles.w + z1*uAngles.z + uCamDist;\n" +
      "  if (z2 < 0.14) { gl_Position = vec4(2.0,2.0,2.0,1.0); return; }\n" +
      "  float zn = 0.12, zf = 9.0;\n" +
      "  gl_Position = vec4(x1*uScale.x, -y2*uScale.y, (z2*(zf+zn)-2.0*zf*zn)/(zf-zn), z2);\n}\n";
    var fs = "#version 300 es\nprecision mediump float;\nin vec3 vColor;\nout vec4 outColor;\nvoid main(){ outColor = vec4(vColor, 1.0); }\n";
    function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }
    glProg = gl.createProgram();
    gl.attachShader(glProg, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(glProg, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(glProg);
    gl.useProgram(glProg);

    var GW = 200, GH = 150;
    nQuads = (GW - 1) * (GH - 1);
    var qData = new Float32Array(nQuads * 24), offs = [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]], p = 0;
    for (var y = 0; y < GH - 1; y++) {
      for (var x = 0; x < GW - 1; x++) {
        for (var c = 0; c < 6; c++) { qData[p++] = x; qData[p++] = y; qData[p++] = offs[c][0]; qData[p++] = offs[c][1]; }
      }
    }
    glVao = gl.createVertexArray(); gl.bindVertexArray(glVao);
    var vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, qData, gl.STATIC_DRAW);
    var aLoc = gl.getAttribLocation(glProg, "aQuad"); gl.enableVertexAttribArray(aLoc); gl.vertexAttribPointer(aLoc, 4, gl.FLOAT, false, 0, 0);
    ["uRgbTex","uDepthTex","uTile0","uTile1","uBlend","uKGrid","uZRange","uPivot","uAngles","uCamDist","uScale"].forEach(function (nm) {
      uLocs[nm] = gl.getUniformLocation(glProg, nm);
    });
  }

  function uploadTex(img) {
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    return t;
  }

  function ensureEpisodeAtlases(ep) {
    if (!gl || !ep.scene3d) return;
    if (st.texCache[ep.id]) { st.activeTex = st.texCache[ep.id]; return; }
    st.activeTex = null; st.loadingSlug = ep.id;
    if (statusBadge) statusBadge.textContent = "Loading 3D DA3 depth atlas...";
    var imR = new Image(), imD = new Image(), cnt = 0;
    function done() {
      cnt++;
      if (cnt === 2) {
        st.texCache[ep.id] = { rgb: uploadTex(imR), dep: uploadTex(imD) };
        if (DATA.episodes[st.epIdx].id === ep.id) st.activeTex = st.texCache[ep.id];
      }
    }
    imR.onload = done; imD.onload = done;
    imR.src = ep.scene3d.rgb_atlas + "?v=20261208";
    imD.src = ep.scene3d.depth_atlas + "?v=20261208";
  }

  /* Episode picker carousel: cards, flanking scroll arrows, Prev/Next steppers, mouse-wheel & drag-to-scroll */
  var stripDrag = { down: false, moved: false, startX: 0, startScroll: 0 };
  DATA.episodes.forEach(function (ep, idx) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "ep-btn"; b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", idx === 0 ? "true" : "false");
    b.innerHTML = '<img src="' + ep.image + '" alt="" loading="lazy" draggable="false"><div><strong><span class="ep-idx">' + (idx + 1) + '.</span>' + ep.title + '</strong><small>ATE ' + ep.trajs.ours.ate_cm.toFixed(1) + ' cm · Peak ' + ep.force.peak_ours.toFixed(1) + ' N</small></div>';
    b.addEventListener("click", function (ev) {
      if (stripDrag.moved) { ev.preventDefault(); return; }
      selectEp(idx, true);
    });
    epStrip.appendChild(b);
  });

  function syncStripArrows() {
    if (!epStrip) return;
    var maxS = Math.max(0, epStrip.scrollWidth - epStrip.clientWidth);
    if (stripLeftBtn) stripLeftBtn.disabled = epStrip.scrollLeft <= 3;
    if (stripRightBtn) stripRightBtn.disabled = epStrip.scrollLeft >= maxS - 3;
  }
  if (epStrip) {
    epStrip.addEventListener("scroll", syncStripArrows, { passive: true });
    window.addEventListener("resize", syncStripArrows, { passive: true });
    /* Forward vertical mouse wheel over the strip into horizontal carousel scrolling */
    epStrip.addEventListener("wheel", function (e) {
      var maxS = epStrip.scrollWidth - epStrip.clientWidth;
      if (maxS <= 2) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        var next = epStrip.scrollLeft + e.deltaY;
        if ((e.deltaY < 0 && epStrip.scrollLeft > 0) || (e.deltaY > 0 && epStrip.scrollLeft < maxS)) {
          e.preventDefault();
          epStrip.scrollLeft = next;
        }
      }
    }, { passive: false });
    /* Click-and-drag horizontal scrolling on desktop */
    epStrip.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "touch" || e.button !== 0) return;
      stripDrag.down = true; stripDrag.moved = false;
      stripDrag.startX = e.clientX; stripDrag.startScroll = epStrip.scrollLeft;
    });
    window.addEventListener("pointermove", function (e) {
      if (!stripDrag.down) return;
      var dx = e.clientX - stripDrag.startX;
      if (Math.abs(dx) > 6) {
        stripDrag.moved = true;
        epStrip.classList.add("dragging");
        epStrip.scrollLeft = stripDrag.startScroll - dx;
      }
    });
    window.addEventListener("pointerup", function () {
      if (!stripDrag.down) return;
      stripDrag.down = false;
      epStrip.classList.remove("dragging");
      setTimeout(function () { stripDrag.moved = false; }, 40);
    });
  }
  if (stripLeftBtn) {
    stripLeftBtn.addEventListener("click", function () {
      if (epStrip) epStrip.scrollBy({ left: -Math.max(320, Math.round(epStrip.clientWidth * 0.68)), behavior: "smooth" });
    });
  }
  if (stripRightBtn) {
    stripRightBtn.addEventListener("click", function () {
      if (epStrip) epStrip.scrollBy({ left: Math.max(320, Math.round(epStrip.clientWidth * 0.68)), behavior: "smooth" });
    });
  }
  if (prevEpBtn) {
    prevEpBtn.addEventListener("click", function () {
      selectEp((st.epIdx - 1 + DATA.episodes.length) % DATA.episodes.length, true);
    });
  }
  if (nextEpBtn) {
    nextEpBtn.addEventListener("click", function () {
      selectEp((st.epIdx + 1) % DATA.episodes.length, true);
    });
  }

  /* Camera & alignment controls */
  root.querySelectorAll("[data-cam]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var mode = btn.getAttribute("data-cam");
      root.querySelectorAll("[data-cam]").forEach(function (x) { x.setAttribute("aria-selected", x === btn ? "true" : "false"); });
      if (mode === "orbit") { st.autoOrbit = true; }
      else if (mode === "right") { st.autoOrbit = false; st.yaw = 0.28; st.pitch = 0.22; }
      else if (mode === "left") { st.autoOrbit = false; st.yaw = -0.28; st.pitch = 0.22; }
      else if (mode === "top") { st.autoOrbit = false; st.yaw = 0.08; st.pitch = 0.58; }
      else if (mode === "camera") { st.autoOrbit = false; st.yaw = 0.0; st.pitch = 0.0; }
    });
  });

  if (alignBtn) {
    alignBtn.addEventListener("click", function () {
      st.alignStart = !st.alignStart;
      alignBtn.setAttribute("aria-pressed", st.alignStart ? "true" : "false");
      alignBtn.textContent = st.alignStart ? "Start-aligned (ATE)" : "Raw camera depth (ADE)";
    });
  }

  glCanvas.addEventListener("pointerdown", function (e) {
    st.dragging = true; st.lx = e.clientX; st.ly = e.clientY; st.autoOrbit = false;
    root.querySelectorAll("[data-cam]").forEach(function (x) { x.setAttribute("aria-selected", "false"); });
    if (glCanvas.setPointerCapture) glCanvas.setPointerCapture(e.pointerId);
  });
  glCanvas.addEventListener("pointermove", function (e) {
    if (!st.dragging) return;
    st.yaw = Math.max(-0.75, Math.min(0.75, st.yaw - (e.clientX - st.lx) * 0.008));
    st.pitch = Math.max(-0.35, Math.min(0.85, st.pitch + (e.clientY - st.ly) * 0.008));
    st.lx = e.clientX; st.ly = e.clientY;
  });
  window.addEventListener("pointerup", function () { st.dragging = false; });

  function setClipFrac(frac) {
    st.clipFrac = Math.max(0, Math.min(1, frac));
    st.playing = false;
    if (playBtn) playBtn.textContent = "Play";
    if (vid2d) {
      vid2d.pause();
      if (vid2d.duration) vid2d.currentTime = st.clipFrac * (vid2d.duration - 0.02);
    }
    if (scrub) scrub.value = Math.round(st.clipFrac * 100);
  }

  if (scrub) scrub.addEventListener("input", function () { setClipFrac(parseFloat(scrub.value) / 100); });
  if (playBtn) {
    playBtn.addEventListener("click", function () {
      st.playing = !st.playing;
      playBtn.textContent = st.playing ? "Pause" : "Play";
      if (vid2d) {
        if (st.playing) { var p = vid2d.play(); if (p && p.catch) p.catch(function () {}); }
        else vid2d.pause();
      }
    });
  }

  function buildMethodToggles() {
    var ep = DATA.episodes[st.epIdx];
    methodBar.innerHTML = "";
    METHODS.forEach(function (m) {
      var tr = ep.trajs[m.key];
      if (!tr || !tr.pts) return;
      var btn = document.createElement("button");
      btn.type = "button"; btn.className = "m-tog"; btn.style.setProperty("--c", m.color);
      btn.setAttribute("aria-pressed", st.enabled[m.key] ? "true" : "false");
      var ateTxt = m.key === "gt" ? "ref" : (tr.ate_cm !== null ? tr.ate_cm.toFixed(1) + " cm" : "");
      btn.innerHTML = '<i></i>' + m.label + (ateTxt ? ' <span class="mono">(' + ateTxt + ')</span>' : '');
      btn.addEventListener("click", function () {
        st.enabled[m.key] = !st.enabled[m.key];
        btn.setAttribute("aria-pressed", st.enabled[m.key] ? "true" : "false");
      });
      methodBar.appendChild(btn);
    });
  }

  function renderForceChart(ep, spanFrac) {
    var f = ep.force;
    if (!forceSvg) return;
    var W = (window.VFMobile && VFMobile.narrow()) ? VFMobile.width(forceSvg) : 920, H = 178, padL = 42, padR = 18, padT = 14, padB = 28;
    forceSvg._vfW = W;
    var pw = W - padL - padR, ph = H - padT - padB;
    var allVals = f.gt.concat(f.ours, f.prior, f.forcesight || []);
    var maxY = Math.max(15, Math.ceil(Math.max.apply(null, allVals) / 10) * 10);

    var series = [
      { key: "gt", label: f.ref_kind + " (" + f.peak_gt.toFixed(1) + " N)", arr: f.gt, color: "var(--gt-line)" },
      { key: "ours", label: "VidForce (" + f.peak_ours.toFixed(1) + " N)", arr: f.ours, color: "#257de0" },
      { key: "prior", label: "Routed prior (" + f.peak_prior.toFixed(1) + " N)", arr: f.prior, color: "#f47230" }
    ];
    if (f.forcesight) series.push({ key: "fs", label: "ForceSight adapted (" + f.peak_fs.toFixed(1) + " N)", arr: f.forcesight, color: "#00b894" });
    if (forceLegend && forceLegend.getAttribute("data-ep") !== ep.id) {
      forceLegend.setAttribute("data-ep", ep.id);
      forceLegend.innerHTML = series.map(function (s) { return '<span><i class="line-swatch" style="background:' + s.color + '"></i>' + s.label + '</span>'; }).join("");
    }

    var grid = [];
    for (var tick = 0; tick <= 4; tick++) {
      var v = (maxY / 4) * tick, py = padT + ph - (v / maxY) * ph;
      grid.push('<line x1="' + padL + '" y1="' + py.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + py.toFixed(1) + '" stroke="var(--chart-grid)" stroke-width="1"/>');
      grid.push('<text x="' + (padL - 7) + '" y="' + (py + 3.5).toFixed(1) + '" text-anchor="end" fill="var(--ink-3)" font-size="10.5" font-family="JetBrains Mono,monospace">' + Math.round(v) + '</text>');
    }
    grid.push('<text x="' + padL + '" y="' + (H - 6) + '" fill="var(--ink-3)" font-size="10.5" font-family="JetBrains Mono,monospace">t = 0.0</text>');
    grid.push('<text x="' + (padL + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle" fill="var(--ink-3)" font-size="10.5" font-family="JetBrains Mono,monospace">' + (W < 600 ? "Normalized time" : "Normalized interaction time") + '</text>');
    grid.push('<text x="' + (W - padR) + '" y="' + (H - 6) + '" text-anchor="end" fill="var(--ink-3)" font-size="10.5" font-family="JetBrains Mono,monospace">1.0</text>');

    var oursPts = f.ours.map(function (val, idx) { return [padL + (idx / 31) * pw, padT + ph - (val / maxY) * ph]; });
    grid.push('<path d="M' + padL + ',' + (padT + ph) + ' ' + oursPts.map(function (p) { return 'L' + p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(" ") + ' L' + (padL + pw) + ',' + (padT + ph) + ' Z" fill="#257de0" fill-opacity="0.09"/>');

    var bin = Math.min(31, Math.max(0, Math.round(spanFrac * 31)));
    var hx = padL + (bin / 31) * pw;
    grid.push('<line x1="' + hx.toFixed(1) + '" y1="' + padT + '" x2="' + hx.toFixed(1) + '" y2="' + (padT + ph) + '" stroke="var(--ink-4)" stroke-width="1"/>');

    series.forEach(function (s) {
      var d = s.arr.map(function (val, idx) { return (idx === 0 ? "M" : "L") + (padL + (idx / 31) * pw).toFixed(1) + "," + (padT + ph - (val / maxY) * ph).toFixed(1); }).join(" ");
      grid.push('<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>');
      grid.push('<circle cx="' + hx.toFixed(1) + '" cy="' + (padT + ph - (s.arr[bin] / maxY) * ph).toFixed(1) + '" r="4.5" fill="' + s.color + '" stroke="var(--chart-ring)" stroke-width="2"/>');
    });

    forceSvg.setAttribute("viewBox", "0 0 " + W + " " + H);
    forceSvg.innerHTML = grid.join("");
    if (timeOut) timeOut.textContent = "t = " + spanFrac.toFixed(2) + " · " + f.ours[bin].toFixed(1) + " N";
  }

  if (forceSvg && forceTip) {
    forceSvg.addEventListener("pointermove", function (e) {
      var ep = DATA.episodes[st.epIdx], f = ep.force, s0 = ep.span[0], s1 = ep.span[1];
      var rect = forceSvg.getBoundingClientRect();
      var W0 = forceSvg._vfW || 920;
      var frac = Math.max(0, Math.min(1, (((e.clientX - rect.left) / Math.max(1, rect.width)) * W0 - 42) / (W0 - 60)));
      var bin = Math.min(31, Math.max(0, Math.round(frac * 31)));
      var spanF = bin / 31;
      var clipF = (s0 + spanF * (s1 - s0)) / 15;
      setClipFrac(clipF);
      forceTip.innerHTML = '<strong>Sample ' + (bin + 1) + '/32 (t = ' + spanF.toFixed(2) + ')</strong>VidForce: ' + f.ours[bin].toFixed(1) + ' N<br>' + f.ref_kind + ': ' + f.gt[bin].toFixed(1) + ' N<br>Routed prior: ' + f.prior[bin].toFixed(1) + ' N' + (f.forcesight ? '<br>ForceSight: ' + f.forcesight[bin].toFixed(1) + ' N' : '');
      forceTip.style.left = Math.min(rect.width - 180, Math.max(6, e.clientX - rect.left + 12)) + "px";
      forceTip.style.top = "8px";
      forceTip.classList.add("on");
    });
    forceSvg.addEventListener("pointerleave", function () { forceTip.classList.remove("on"); });
  }

  function tick(now) {
    var ep = DATA.episodes[st.epIdx], sc = ep.scene3d;
    if (st.autoOrbit && !st.dragging) {
      st.yaw = 0.02 + 0.24 * Math.sin(now * 0.0009);
      st.pitch = 0.18 + 0.05 * Math.cos(now * 0.0009);
    }
    if (st.playing && vid2d && vid2d.duration && !vid2d.paused) {
      st.clipFrac = Math.max(0, Math.min(1, vid2d.currentTime / vid2d.duration));
      if (scrub) scrub.value = Math.round(st.clipFrac * 100);
    }

    var s0 = ep.span[0], s1 = ep.span[1];
    var fPos = st.clipFrac * 31;
    var wpFloat = st.clipFrac * 15;
    var spanFrac = Math.max(0, Math.min(1, (wpFloat - s0) / Math.max(0.5, s1 - s0)));
    var wpNow = Math.min(s1, Math.max(s0, s0 + spanFrac * (s1 - s0)));
    var wi0 = Math.floor(wpNow), wi1 = Math.min(15, wi0 + 1), wtf = wpNow - wi0;

    var rect = glCanvas.getBoundingClientRect();
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = Math.max(260, Math.round(rect.width)), h = Math.max(260, Math.round(rect.height));
    if (glCanvas.width !== w * dpr || glCanvas.height !== h * dpr) {
      glCanvas.width = w * dpr; glCanvas.height = h * dpr;
      ovCanvas.width = w * dpr; ovCanvas.height = h * dpr;
    }

    var piv = sc ? sc.pivot : [0, 0, 1.5];
    var camDist = sc ? sc.cam_dist : 1.5;
    var fPx = Math.min(w, h) * 1.12;
    var cyw = Math.cos(st.yaw), syw = Math.sin(st.yaw), cp = Math.cos(st.pitch), sp = Math.sin(st.pitch);

    if (gl && glProg && sc && st.activeTex) {
      var f0 = Math.min(31, Math.max(0, Math.floor(fPos))), f1 = Math.min(31, f0 + 1), blend = fPos - f0;
      gl.viewport(0, 0, glCanvas.width, glCanvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      gl.useProgram(glProg); gl.bindVertexArray(glVao);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, st.activeTex.rgb); gl.uniform1i(uLocs.uRgbTex, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, st.activeTex.dep); gl.uniform1i(uLocs.uDepthTex, 1);
      gl.uniform2i(uLocs.uTile0, (f0 % sc.cols) * sc.gw, Math.floor(f0 / sc.cols) * sc.gh);
      gl.uniform2i(uLocs.uTile1, (f1 % sc.cols) * sc.gw, Math.floor(f1 / sc.cols) * sc.gh);
      gl.uniform1f(uLocs.uBlend, blend);
      gl.uniform4f(uLocs.uKGrid, sc.K_grid[0][0], sc.K_grid[1][1], sc.K_grid[0][2], sc.K_grid[1][2]);
      gl.uniform2f(uLocs.uZRange, sc.z_min, sc.z_max);
      gl.uniform3f(uLocs.uPivot, piv[0], piv[1], piv[2]);
      gl.uniform4f(uLocs.uAngles, cyw, syw, cp, sp);
      gl.uniform1f(uLocs.uCamDist, camDist);
      gl.uniform2f(uLocs.uScale, (2.0 * fPx) / w, (2.0 * fPx) / h);
      gl.drawArrays(gl.TRIANGLES, 0, nQuads * 6);
      if (statusBadge) statusBadge.textContent = "3D DA3 Depth · yaw " + (st.yaw * 180 / Math.PI).toFixed(0) + "° (drag to orbit)";
    }

    /* Draw 3D trajectories on HiDPI overlay canvas */
    var ctx = ovCanvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    function proj3(pt) {
      var dx = pt[0] - piv[0], dy = pt[1] - piv[1], dz = pt[2] - piv[2];
      var x1 = dx * cyw + dz * syw, z1 = -dx * syw + dz * cyw;
      var y2 = dy * cp - z1 * sp, z2 = dy * sp + z1 * cp + camDist;
      if (z2 <= 0.14) return null;
      return [w * 0.5 + (x1 / z2) * fPx, h * 0.5 + (y2 / z2) * fPx];
    }

    var refPts = ep.trajs.gt.pts;
    METHODS.forEach(function (m) {
      if (!st.enabled[m.key]) return;
      var tr = ep.trajs[m.key];
      if (!tr || !tr.pts) return;
      var ox = st.alignStart ? (refPts[s0][0] - tr.pts[s0][0]) : 0;
      var oy = st.alignStart ? (refPts[s0][1] - tr.pts[s0][1]) : 0;
      var oz = st.alignStart ? (refPts[s0][2] - tr.pts[s0][2]) : 0;

      /* White halo for crisp contrast over RGB-D scene */
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      var isDay = document.documentElement.getAttribute("data-theme") === "day"; var mCol = m.canvasDark ? (isDay ? m.canvasDay : m.canvasDark) : m.color; ctx.strokeStyle = isDay ? "rgba(255,255,255,0.88)" : "rgba(10,18,24,0.82)"; ctx.lineWidth = m.width + 3.2;
      ctx.beginPath();
      for (var k = s0; k <= s1; k++) {
        var qh = proj3([tr.pts[k][0] + ox, tr.pts[k][1] + oy, tr.pts[k][2] + oz]);
        if (qh) { if (k === s0) ctx.moveTo(qh[0], qh[1]); else ctx.lineTo(qh[0], qh[1]); }
      }
      ctx.stroke();

      ctx.strokeStyle = mCol; ctx.lineWidth = m.width;
      ctx.beginPath();
      for (var n = s0; n <= s1; n++) {
        var q = proj3([tr.pts[n][0] + ox, tr.pts[n][1] + oy, tr.pts[n][2] + oz]);
        if (q) { if (n === s0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }
      }
      ctx.stroke();

      var curP = [
        tr.pts[wi0][0] + (tr.pts[wi1][0] - tr.pts[wi0][0]) * wtf + ox,
        tr.pts[wi0][1] + (tr.pts[wi1][1] - tr.pts[wi0][1]) * wtf + oy,
        tr.pts[wi0][2] + (tr.pts[wi1][2] - tr.pts[wi0][2]) * wtf + oz
      ];
      var qc = proj3(curP);
      if (qc) {
        ctx.fillStyle = mCol; ctx.strokeStyle = isDay ? "#fff" : "#0e171e"; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(qc[0], qc[1], m.key === "ours" ? 6 : 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    });

    var c0 = proj3(refPts[s0]);
    if (c0) {
      ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "rgba(12, 22, 30, 0.72)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(c0[0], c0[1], 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    renderForceChart(ep, spanFrac);
    requestAnimationFrame(tick);
  }

  function selectEp(idx, centerCard) {
    st.epIdx = idx;
    var cards = Array.prototype.slice.call(epStrip.children);
    cards.forEach(function (b, i) { b.setAttribute("aria-selected", i === idx ? "true" : "false"); });
    var ep = DATA.episodes[idx];
    if (countLabel) countLabel.textContent = "Sequence " + (idx + 1) + " / " + DATA.episodes.length + " · " + ep.title;
    if (centerCard && cards[idx] && epStrip) {
      var btn = cards[idx];
      var targetLeft = btn.offsetLeft - epStrip.offsetLeft - (epStrip.clientWidth - btn.offsetWidth) * 0.5;
      epStrip.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" });
    }
    syncStripArrows();
    if (titleBadge) titleBadge.textContent = ep.title + " · ATE " + ep.trajs.ours.ate_cm.toFixed(1) + " cm";
    if (promptBadge) promptBadge.textContent = (ep.embodiment === "human" ? "Human video" : "Gripper video") + ' · "' + ep.prompt + '"';
    if (vid2d && ep.scene3d) {
      vid2d.poster = ep.image;
      vid2d.src = ep.scene3d.video_2d + "?v=20261209d";
      vid2d.load();
      if (st.playing) { var p = vid2d.play(); if (p && p.catch) p.catch(function () {}); }
    }
    ensureEpisodeAtlases(ep);
    buildMethodToggles();
  }

  selectEp(0, false);
  setTimeout(syncStripArrows, 60);
  requestAnimationFrame(tick);
})();
