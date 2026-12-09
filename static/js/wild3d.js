/* Section 04: Interactive 6-Object In-the-Wild WebGL2 4D DA3 3D Carousel (with raw 2D RGB clip header & single force curve) */
(function () {
  "use strict";
  var LIST = window.VIDFORCE_WILD3D;
  var root = document.getElementById("wild3dApp");
  if (!LIST || !LIST.length || !root) return;

  var strip = document.getElementById("w3dStrip");
  var prevBtn = document.getElementById("w3dPrev");
  var nextBtn = document.getElementById("w3dNext");
  var countLbl = document.getElementById("w3dCount");
  var vid2d = document.getElementById("w3d2dVid");
  var kickerEl = document.getElementById("w3dKicker");
  var titleEl = document.getElementById("w3dHdrTitle");
  var promptEl = document.getElementById("w3dHdrPrompt");
  var arcEl = document.getElementById("w3dHdrArc");
  var forceValEl = document.getElementById("w3dForceVal");
  var forceSvg = document.getElementById("w3dForceSvg");
  var glCanvas = document.getElementById("w3dCanvas");
  var ovCanvas = document.getElementById("w3dOverlay");
  var yawBadge = document.getElementById("w3dYawBadge");
  var scaleBadge = document.getElementById("w3dScaleBadge");
  var openBtn = document.getElementById("w3dOpenBtn");
  var closeBtn = document.getElementById("w3dCloseBtn");

  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var st = {
    idx: 0, yaw: 0.17, pitch: 0.21, autoOrbit: !reduced,
    dragging: false, lx: 0, ly: 0, visible: true,
    cache: {}, activeGpu: null
  };

  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { st.visible = en.isIntersecting; });
    }, { rootMargin: "260px 0px" });
    io.observe(root);
  }

  function forceColor(fn, maxRef) {
    var cap = Math.max(20, maxRef || 46);
    var t = Math.max(0, Math.min(1, fn / cap));
    var r, g, b;
    if (t < 0.5) {
      var u = t * 2;
      r = Math.round(37 + (244 - 37) * u); g = Math.round(125 + (114 - 125) * u); b = Math.round(224 + (48 - 224) * u);
    } else {
      var v = (t - 0.5) * 2;
      r = Math.round(244 + (236 - 244) * v); g = Math.round(114 + (70 - 114) * v); b = Math.round(48 + (71 - 48) * v);
    }
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  var gl = glCanvas ? glCanvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: false }) : null;
  var prog = null, uLoc = {}, vaoByGrid = {};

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
      "  if (bl && abs(zb - za) < 0.045) {\n" +
      "    z = mix(za, zb, uBlend);\n" +
      "    vColor = mix(texelFetch(uRgbTex, uTile0 + q + o, 0).rgb, texelFetch(uRgbTex, uTile1 + q + o, 0).rgb, uBlend);\n" +
      "  } else { z = (uBlend < 0.5) ? za : zb; vColor = texelFetch(uRgbTex, ts + q + o, 0).rgb; }\n" +
      "  vec3 p = vec3(((aQuad.x+aQuad.z)-uKGrid.z)/uKGrid.x*z, ((aQuad.y+aQuad.w)-uKGrid.w)/uKGrid.y*z, z) - uPivot;\n" +
      "  float x1 = p.x*uAngles.x + p.z*uAngles.y, z1 = -p.x*uAngles.y + p.z*uAngles.x;\n" +
      "  float y2 = p.y*uAngles.z - z1*uAngles.w, z2 = p.y*uAngles.w + z1*uAngles.z + uCamDist;\n" +
      "  if (z2 < 0.15) { gl_Position = vec4(2.0,2.0,2.0,1.0); return; }\n" +
      "  float zn = 0.14, zf = 6.0;\n" +
      "  gl_Position = vec4(x1*uScale.x, -y2*uScale.y, (z2*(zf+zn)-2.0*zf*zn)/(zf-zn), z2);\n}\n";
    var fs = "#version 300 es\nprecision mediump float;\nin vec3 vColor;\nout vec4 outColor;\nvoid main(){ outColor = vec4(vColor, 1.0); }\n";
    function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    ["uRgbTex","uDepthTex","uTile0","uTile1","uBlend","uKGrid","uZRange","uPivot","uAngles","uCamDist","uScale"].forEach(function (nm) {
      uLoc[nm] = gl.getUniformLocation(prog, nm);
    });
  }

  function getVao(gw, gh) {
    var key = gw + "x" + gh;
    if (vaoByGrid[key]) return vaoByGrid[key];
    var nq = (gw - 1) * (gh - 1), arr = new Float32Array(nq * 24), offs = [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]], p = 0;
    for (var y = 0; y < gh - 1; y++) {
      for (var x = 0; x < gw - 1; x++) {
        for (var c = 0; c < 6; c++) { arr[p++] = x; arr[p++] = y; arr[p++] = offs[c][0]; arr[p++] = offs[c][1]; }
      }
    }
    var vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    var vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
    var aLoc = gl.getAttribLocation(prog, "aQuad"); gl.enableVertexAttribArray(aLoc); gl.vertexAttribPointer(aLoc, 4, gl.FLOAT, false, 0, 0);
    vaoByGrid[key] = { vao: vao, count: nq * 6 };
    return vaoByGrid[key];
  }

  function makeTex(img) {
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

  function ensureAtlases(item) {
    if (!gl) return;
    if (st.cache[item.id]) { st.activeGpu = st.cache[item.id]; return; }
    st.activeGpu = null;
    if (yawBadge) yawBadge.textContent = "Loading 3D DA3 depth atlas...";
    var imR = new Image(), imD = new Image(), n = 0;
    function done() {
      n++;
      if (n === 2) {
        st.cache[item.id] = { rgb: makeTex(imR), dep: makeTex(imD), mesh: getVao(item.gw, item.gh) };
        if (LIST[st.idx].id === item.id) st.activeGpu = st.cache[item.id];
      }
    }
    imR.onload = done; imD.onload = done;
    imR.src = item.rgb_atlas + "?v=20261209g";
    imD.src = item.depth_atlas + "?v=20261209g";
  }

  LIST.forEach(function (item, idx) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "w3d-obj-btn"; b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", idx === 0 ? "true" : "false");
    b.innerHTML =
      '<img src="' + item.thumb + '?v=20261209g" alt="" loading="lazy" draggable="false">' +
      '<div><strong>' + item.title + '</strong><small>Open ' + item.episodes[0].peak_n.toFixed(1) + ' / Close ' + item.episodes[1].peak_n.toFixed(1) + ' N</small></div>';
    b.addEventListener("click", function () { selectObj(idx); });
    strip.appendChild(b);
  });

  if (prevBtn) prevBtn.addEventListener("click", function () { selectObj((st.idx - 1 + LIST.length) % LIST.length); });
  if (nextBtn) nextBtn.addEventListener("click", function () { selectObj((st.idx + 1) % LIST.length); });

  root.querySelectorAll("[data-w3d-cam]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var m = btn.getAttribute("data-w3d-cam");
      root.querySelectorAll("[data-w3d-cam]").forEach(function (x) { x.setAttribute("aria-selected", x === btn ? "true" : "false"); });
      if (m === "orbit") st.autoOrbit = true;
      else if (m === "right") { st.autoOrbit = false; st.yaw = 0.25; st.pitch = 0.23; }
      else if (m === "left") { st.autoOrbit = false; st.yaw = -0.25; st.pitch = 0.21; }
      else if (m === "front") { st.autoOrbit = false; st.yaw = 0.0; st.pitch = 0.02; }
    });
  });

  if (openBtn) openBtn.addEventListener("click", function () {
    var it = LIST[st.idx];
    if (vid2d) { vid2d.currentTime = Math.max(0, it.episodes[0].t_start_clip - 0.05); var p = vid2d.play(); if (p && p.catch) p.catch(function () {}); }
  });
  if (closeBtn) closeBtn.addEventListener("click", function () {
    var it = LIST[st.idx];
    if (vid2d) { vid2d.currentTime = Math.max(0, it.episodes[1].t_start_clip - 0.05); var p = vid2d.play(); if (p && p.catch) p.catch(function () {}); }
  });

  if (glCanvas) {
    glCanvas.addEventListener("pointerdown", function (e) {
      st.dragging = true; st.lx = e.clientX; st.ly = e.clientY; st.autoOrbit = false;
      root.querySelectorAll("[data-w3d-cam]").forEach(function (b) { b.setAttribute("aria-selected", "false"); });
      if (glCanvas.setPointerCapture) glCanvas.setPointerCapture(e.pointerId);
    });
    glCanvas.addEventListener("pointermove", function (e) {
      if (!st.dragging) return;
      st.yaw = Math.max(-0.55, Math.min(0.50, st.yaw - (e.clientX - st.lx) * 0.0075));
      st.pitch = Math.max(-0.22, Math.min(0.65, st.pitch + (e.clientY - st.ly) * 0.007));
      st.lx = e.clientX; st.ly = e.clientY;
    });
    window.addEventListener("pointerup", function () { st.dragging = false; });
  }

  function selectObj(idx) {
    st.idx = idx;
    var item = LIST[idx];
    Array.prototype.slice.call(strip.children).forEach(function (b, i) { b.setAttribute("aria-selected", i === idx ? "true" : "false"); });
    if (countLbl) countLbl.textContent = "Object " + (idx + 1) + " / " + LIST.length + " · " + item.title;
    if (kickerEl) {
      kickerEl.innerHTML = "<i></i>Real-World " + item.title + (item.scale_open_n ? " &middot; Luggage-Scale Open Ref " + item.scale_open_n.toFixed(1) + " N" : " &middot; Handheld Phone Video");
    }
    if (openBtn) openBtn.textContent = "Open (" + item.episodes[0].peak_n.toFixed(1) + " N)";
    if (closeBtn) closeBtn.textContent = "Close (" + item.episodes[1].peak_n.toFixed(1) + " N)";
    var maxPk = Math.round(Math.max(item.episodes[0].peak_n, item.episodes[1].peak_n));
    if (scaleBadge) {
      scaleBadge.innerHTML = '<span style="color:var(--s-blue)">0 N</span>&nbsp;&rarr;&nbsp;<span style="color:var(--s-orange)">' + Math.round(maxPk * 0.5) + ' N</span>&nbsp;&rarr;&nbsp;<span style="color:var(--s-red)">' + maxPk + ' N</span>';
    }
    if (vid2d) {
      vid2d.poster = item.poster_2d + "?v=20261209g";
      vid2d.src = item.video_2d + "?v=20261209g";
      vid2d.load();
      var p = vid2d.play(); if (p && p.catch) p.catch(function () {});
    }
    ensureAtlases(item);
  }

  function render(now) {
    if (!st.visible) { requestAnimationFrame(render); return; }
    var item = LIST[st.idx];
    if (st.autoOrbit && !st.dragging) {
      var y0 = item.orbit_yaw0 !== undefined ? item.orbit_yaw0 : 0.02;
      var p0 = item.orbit_pitch0 !== undefined ? item.orbit_pitch0 : 0.20;
      st.yaw = y0 + 0.18 * Math.sin(now * 0.00085 - 0.2);
      st.pitch = p0 + 0.04 * Math.cos(now * 0.00085);
    }
    var tClip = (vid2d && vid2d.readyState >= 1 && !isNaN(vid2d.currentTime)) ? vid2d.currentTime : 0.45;
    var dur = item.clip_duration_s, nf = item.n_frames;
    var fPos = Math.max(0, Math.min(nf - 1, (tClip / dur) * (nf - 1)));
    var f0 = Math.floor(fPos), f1 = Math.min(nf - 1, f0 + 1), blend = fPos - f0;

    var rect = glCanvas.getBoundingClientRect();
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = Math.max(280, Math.round(rect.width)), h = Math.max(240, Math.round(rect.height));
    if (glCanvas.width !== w * dpr || glCanvas.height !== h * dpr) {
      glCanvas.width = w * dpr; glCanvas.height = h * dpr;
      ovCanvas.width = w * dpr; ovCanvas.height = h * dpr;
    }

    var piv = item.pivot, camDist = item.cam_dist;
    var fPx = Math.min(w, h) * 1.15;
    var cyw = Math.cos(st.yaw), syw = Math.sin(st.yaw), cp = Math.cos(st.pitch), sp = Math.sin(st.pitch);

    if (gl && prog && st.activeGpu) {
      gl.viewport(0, 0, glCanvas.width, glCanvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      gl.useProgram(prog); gl.bindVertexArray(st.activeGpu.mesh.vao);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, st.activeGpu.rgb); gl.uniform1i(uLoc.uRgbTex, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, st.activeGpu.dep); gl.uniform1i(uLoc.uDepthTex, 1);
      gl.uniform2i(uLoc.uTile0, (f0 % item.cols) * item.gw, Math.floor(f0 / item.cols) * item.gh);
      gl.uniform2i(uLoc.uTile1, (f1 % item.cols) * item.gw, Math.floor(f1 / item.cols) * item.gh);
      gl.uniform1f(uLoc.uBlend, blend);
      gl.uniform4f(uLoc.uKGrid, item.K_grid[0][0], item.K_grid[1][1], item.K_grid[0][2], item.K_grid[1][2]);
      gl.uniform2f(uLoc.uZRange, item.z_min, item.z_max);
      gl.uniform3f(uLoc.uPivot, piv[0], piv[1], piv[2]);
      gl.uniform4f(uLoc.uAngles, cyw, syw, cp, sp);
      gl.uniform1f(uLoc.uCamDist, camDist);
      gl.uniform2f(uLoc.uScale, (2.0 * fPx) / w, (2.0 * fPx) / h);
      gl.drawArrays(gl.TRIANGLES, 0, st.activeGpu.mesh.count);
      if (yawBadge) yawBadge.textContent = "3D DA3 Depth · yaw " + (st.yaw * 180 / Math.PI).toFixed(0) + "° (drag to orbit)";
    }

    var ctx = ovCanvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    function proj3(pt) {
      var dx = pt[0] - piv[0], dy = pt[1] - piv[1], dz = pt[2] - piv[2];
      var x1 = dx * cyw + dz * syw, z1 = -dx * syw + dz * cyw;
      var y2 = dy * cp - z1 * sp, z2 = dy * sp + z1 * cp + camDist;
      if (z2 <= 0.15) return null;
      return [w * 0.5 + (x1 / z2) * fPx, h * 0.5 + (y2 / z2) * fPx];
    }

    var splitT = 0.5 * (item.episodes[0].t_end_clip + item.episodes[1].t_start_clip);
    var ep = tClip < splitT ? item.episodes[0] : item.episodes[1];
    var epProg = (tClip - ep.t_start_clip) / Math.max(0.05, ep.t_end_clip - ep.t_start_clip);
    var cl = Math.max(0, Math.min(1, epProg));
    var pts3 = ep.pts_3d, f32 = ep.force_32;
    var maxRef = Math.max(item.episodes[0].peak_n, item.episodes[1].peak_n);
    var p2s = pts3.map(proj3);

    ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (var k = 0; k < p2s.length - 1; k++) {
      if (p2s[k] && p2s[k + 1]) {
        ctx.strokeStyle = "rgba(255,255,255,0.92)"; ctx.lineWidth = 8.0;
        ctx.beginPath(); ctx.moveTo(p2s[k][0], p2s[k][1]); ctx.lineTo(p2s[k + 1][0], p2s[k + 1][1]); ctx.stroke();
      }
    }
    for (var m = 0; m < p2s.length - 1; m++) {
      if (p2s[m] && p2s[m + 1]) {
        ctx.strokeStyle = forceColor(f32[Math.min(31, m * 2)], maxRef); ctx.lineWidth = 4.4;
        ctx.beginPath(); ctx.moveTo(p2s[m][0], p2s[m][1]); ctx.lineTo(p2s[m + 1][0], p2s[m + 1][1]); ctx.stroke();
      }
    }
    if (p2s[0]) {
      ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "rgba(12, 22, 30, 0.72)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p2s[0][0], p2s[0][1], 4.0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    var wf = cl * 15, wi0 = Math.floor(wf), wi1 = Math.min(15, wi0 + 1), wtf = wf - wi0;
    var cur3 = [
      pts3[wi0][0] + (pts3[wi1][0] - pts3[wi0][0]) * wtf,
      pts3[wi0][1] + (pts3[wi1][1] - pts3[wi0][1]) * wtf,
      pts3[wi0][2] + (pts3[wi1][2] - pts3[wi0][2]) * wtf
    ];
    var fIdx = Math.min(31, Math.max(0, Math.round(cl * 31)));
    var curF = (epProg >= -0.06 && epProg <= 1.08) ? f32[fIdx] : 0.0;
    var cur2 = proj3(cur3);
    if (cur2) {
      var dirS = ep.action === "open" ? -1 : 1;
      var tip3 = [cur3[0], cur3[1] - 0.04 * (curF / maxRef), cur3[2] + dirS * 0.20 * (curF / maxRef)];
      var tip2 = proj3(tip3);
      if (tip2 && curF > 2.0) {
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 5.5;
        ctx.beginPath(); ctx.moveTo(cur2[0], cur2[1]); ctx.lineTo(tip2[0], tip2[1]); ctx.stroke();
        ctx.strokeStyle = forceColor(curF, maxRef); ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.moveTo(cur2[0], cur2[1]); ctx.lineTo(tip2[0], tip2[1]); ctx.stroke();
      }
      ctx.fillStyle = forceColor(curF, maxRef); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(cur2[0], cur2[1], 6.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    if (titleEl) titleEl.textContent = ep.label + " · Peak " + ep.peak_n.toFixed(1) + " N";
    if (promptEl) promptEl.textContent = 'Prompt: "' + ep.prompt + '"';
    if (arcEl) arcEl.textContent = "3D arc " + ep.extent_cm.toFixed(1) + " cm · ΔZ " + (ep.dz_cm > 0 ? "+" : "") + ep.dz_cm.toFixed(1) + " cm";
    if (forceValEl) forceValEl.textContent = curF.toFixed(1) + " N";
    if (forceSvg) {
      var W = 200, H = 62, padL = 24, padR = 6, padT = 6, padB = 12, pw = W - padL - padR, ph = H - padT - padB;
      var maxF = Math.max(25, Math.ceil(maxRef / 10) * 10);
      var pts = f32.map(function (v, idx2) { return [(padL + (idx2 / 31) * pw).toFixed(1), (padT + ph - (Math.min(maxF, v) / maxF) * ph).toFixed(1)]; });
      var dF = pts.map(function (p, i2) { return (i2 === 0 ? "M" : "L") + p[0] + "," + p[1]; }).join(" ");
      var dA = "M" + padL + "," + (padT + ph) + " " + pts.map(function (p) { return "L" + p[0] + "," + p[1]; }).join(" ") + " L" + (padL + pw).toFixed(1) + "," + (padT + ph) + " Z";
      var hx = padL + cl * pw, hy = padT + ph - (Math.min(maxF, curF) / maxF) * ph;
      forceSvg.setAttribute("viewBox", "0 0 " + W + " " + H);
      forceSvg.innerHTML =
        '<line x1="' + padL + '" y1="' + (padT + ph) + '" x2="' + (W - padR) + '" y2="' + (padT + ph) + '" stroke="var(--chart-grid)" stroke-width="1"/>' +
        '<line x1="' + padL + '" y1="' + padT + '" x2="' + (W - padR) + '" y2="' + padT + '" stroke="var(--chart-grid)" stroke-width="1"/>' +
        '<text x="0" y="' + (padT + 5) + '" fill="var(--ink-3)" font-size="8.5" font-family="JetBrains Mono,monospace">' + maxF + 'N</text>' +
        '<text x="4" y="' + (padT + ph) + '" fill="var(--ink-3)" font-size="8.5" font-family="JetBrains Mono,monospace">0</text>' +
        '<path d="' + dA + '" fill="#257de0" fill-opacity="0.14"/>' +
        '<path d="' + dF + '" fill="none" stroke="#257de0" stroke-width="2.2" stroke-linecap="round"/>' +
        '<line x1="' + hx.toFixed(1) + '" y1="' + padT + '" x2="' + hx.toFixed(1) + '" y2="' + (padT + ph) + '" stroke="var(--ink-4)" stroke-width="1"/>' +
        '<circle cx="' + hx.toFixed(1) + '" cy="' + hy.toFixed(1) + '" r="3.8" fill="#257de0" stroke="var(--chart-ring)" stroke-width="1.8"/>';
    }

    requestAnimationFrame(render);
  }

  selectObj(0);
  requestAnimationFrame(render);
})();
