/* Hero Interactive WebGL2 4D DA3 Depth-Lifted 3D Video Stage (with synchronized 2D clip header) & Cinema Film */
(function () {
  "use strict";
  var OVEN = window.VIDFORCE_OVEN3D;

  var glCanvas = document.getElementById("hero3dCanvas");
  var ovCanvas = document.getElementById("hero3dOverlay");
  var vid2d = document.getElementById("hero2dVid");
  var hdrTitle = document.getElementById("heroHdrTitle");
  var hdrPrompt = document.getElementById("heroHdrPrompt");
  var hdrArc = document.getElementById("heroHdrArc");
  var forceSvg = document.getElementById("heroForceSvg");
  var forceVal = document.getElementById("heroForceVal");
  var yawBadge = document.getElementById("heroYawBadge");
  var fallbackVid = document.getElementById("heroFallbackVid");

  function forceColor(fn, alpha) {
    var t = Math.max(0, Math.min(1, fn / 46.5));
    var r, g, b;
    if (t < 0.5) {
      var u = t * 2;
      r = Math.round(37 + (244 - 37) * u); g = Math.round(125 + (114 - 125) * u); b = Math.round(224 + (48 - 224) * u);
    } else {
      var v = (t - 0.5) * 2;
      r = Math.round(244 + (236 - 244) * v); g = Math.round(114 + (70 - 114) * v); b = Math.round(48 + (71 - 48) * v);
    }
    return alpha !== undefined ? "rgba(" + r + "," + g + "," + b + "," + alpha + ")" : "rgb(" + r + "," + g + "," + b + ")";
  }

  if (OVEN && glCanvas && ovCanvas && vid2d) {
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var st = { yaw: 0.16, pitch: 0.22, dist: 1.64, autoOrbit: !reduced, dragging: false, lx: 0, ly: 0, ready: false, tFallback: 0.7 };
    var gl = glCanvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: false });

    if (!gl) {
      if (fallbackVid) fallbackVid.hidden = false;
      glCanvas.hidden = true; ovCanvas.hidden = true;
    } else {
      var vsSrc = "#version 300 es\n" +
        "precision highp float;\n" +
        "in vec4 aQuad;\n" + /* qx, qy, ox, oy */
        "uniform sampler2D uRgbTex;\n" +
        "uniform sampler2D uDepthTex;\n" +
        "uniform ivec2 uTile0;\n" +
        "uniform ivec2 uTile1;\n" +
        "uniform float uBlend;\n" +
        "uniform vec4 uKGrid;\n" + /* fx, fy, cx, cy */
        "uniform vec2 uZRange;\n" +
        "uniform vec3 uPivot;\n" +
        "uniform vec4 uAngles;\n" + /* cosY, sinY, cosP, sinP */
        "uniform float uCamDist;\n" +
        "uniform vec2 uScale;\n" +
        "out vec3 vColor;\n" +
        "float decodeZ(vec4 d) {\n" +
        "  float hi = floor(d.r * 255.0 + 0.5);\n" +
        "  float lo = floor((d.g * 255.0 + 0.5) / 64.0);\n" +
        "  return uZRange.x + ((hi * 4.0 + lo) / 1023.0) * (uZRange.y - uZRange.x);\n" +
        "}\n" +
        "void main() {\n" +
        "  ivec2 q = ivec2(int(aQuad.x), int(aQuad.y));\n" +
        "  ivec2 o = ivec2(int(aQuad.z), int(aQuad.w));\n" +
        "  vec4 qd0 = texelFetch(uDepthTex, uTile0 + q, 0);\n" +
        "  vec4 qd1 = texelFetch(uDepthTex, uTile1 + q, 0);\n" +
        "  bool useBlend = (qd0.b > 0.5) && (qd1.b > 0.5);\n" +
        "  ivec2 tileSnap = (uBlend < 0.5) ? uTile0 : uTile1;\n" +
        "  vec4 qdSnap = (uBlend < 0.5) ? qd0 : qd1;\n" +
        "  if (!useBlend && qdSnap.b < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vColor = vec3(0.0); return; }\n" +
        "  vec4 vd0 = texelFetch(uDepthTex, uTile0 + q + o, 0);\n" +
        "  vec4 vd1 = texelFetch(uDepthTex, uTile1 + q + o, 0);\n" +
        "  float za = decodeZ(vd0), zb = decodeZ(vd1);\n" +
        "  float z;\n" +
        "  if (useBlend && abs(zb - za) < 0.045) {\n" +
        "    z = mix(za, zb, uBlend);\n" +
        "    vec3 c0 = texelFetch(uRgbTex, uTile0 + q + o, 0).rgb;\n" +
        "    vec3 c1 = texelFetch(uRgbTex, uTile1 + q + o, 0).rgb;\n" +
        "    vColor = mix(c0, c1, uBlend);\n" +
        "  } else {\n" +
        "    z = (uBlend < 0.5) ? za : zb;\n" +
        "    vColor = texelFetch(uRgbTex, tileSnap + q + o, 0).rgb;\n" +
        "  }\n" +
        "  float vx = aQuad.x + aQuad.z, vy = aQuad.y + aQuad.w;\n" +
        "  vec3 p = vec3((vx - uKGrid.z) / uKGrid.x * z, (vy - uKGrid.w) / uKGrid.y * z, z) - uPivot;\n" +
        "  float x1 = p.x * uAngles.x + p.z * uAngles.y;\n" +
        "  float z1 = -p.x * uAngles.y + p.z * uAngles.x;\n" +
        "  float y2 = p.y * uAngles.z - z1 * uAngles.w;\n" +
        "  float z2 = p.y * uAngles.w + z1 * uAngles.z + uCamDist;\n" +
        "  if (z2 < 0.16) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }\n" +
        "  float zn = 0.15, zf = 5.5;\n" +
        "  gl_Position = vec4(x1 * uScale.x, -y2 * uScale.y, (z2 * (zf + zn) - 2.0 * zf * zn) / (zf - zn), z2);\n" +
        "}\n";

      var fsSrc = "#version 300 es\nprecision mediump float;\nin vec3 vColor;\nout vec4 outColor;\nvoid main() { outColor = vec4(vColor, 1.0); }\n";

      function compile(type, src) {
        var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); return null; }
        return s;
      }
      var prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
      gl.linkProgram(prog);
      gl.useProgram(prog);

      var GW = OVEN.gw, GH = OVEN.gh;
      var nQuads = (GW - 1) * (GH - 1);
      var quadData = new Float32Array(nQuads * 6 * 4);
      var offsets = [[0,0],[1,0],[1,1], [0,0],[1,1],[0,1]];
      var ptr = 0;
      for (var qy = 0; qy < GH - 1; qy++) {
        for (var qx = 0; qx < GW - 1; qx++) {
          for (var c = 0; c < 6; c++) {
            quadData[ptr++] = qx; quadData[ptr++] = qy; quadData[ptr++] = offsets[c][0]; quadData[ptr++] = offsets[c][1];
          }
        }
      }
      var vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      var vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, quadData, gl.STATIC_DRAW);
      var loc = gl.getAttribLocation(prog, "aQuad");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);

      function makeTex(unit, img) {
        var t = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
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

      var imgRgb = new Image(), imgDepth = new Image(), loaded = 0;
      function onAssetLoad() {
        loaded++;
        if (loaded === 2) {
          makeTex(0, imgRgb);
          makeTex(1, imgDepth);
          gl.useProgram(prog);
          gl.uniform1i(gl.getUniformLocation(prog, "uRgbTex"), 0);
          gl.uniform1i(gl.getUniformLocation(prog, "uDepthTex"), 1);
          gl.uniform4f(gl.getUniformLocation(prog, "uKGrid"), OVEN.K_grid[0][0], OVEN.K_grid[1][1], OVEN.K_grid[0][2], OVEN.K_grid[1][2]);
          gl.uniform2f(gl.getUniformLocation(prog, "uZRange"), OVEN.z_min, OVEN.z_max);
          gl.uniform3f(gl.getUniformLocation(prog, "uPivot"), -0.02, 0.03, 1.62);
          st.ready = true;
        }
      }
      imgRgb.onload = onAssetLoad; imgDepth.onload = onAssetLoad;
      imgRgb.src = OVEN.rgb_atlas + "?v=20261208g";
      imgDepth.src = OVEN.depth_atlas + "?v=20261208g";

      var uTile0 = gl.getUniformLocation(prog, "uTile0");
      var uTile1 = gl.getUniformLocation(prog, "uTile1");
      var uBlend = gl.getUniformLocation(prog, "uBlend");
      var uAngles = gl.getUniformLocation(prog, "uAngles");
      var uCamDist = gl.getUniformLocation(prog, "uCamDist");
      var uScale = gl.getUniformLocation(prog, "uScale");

      /* Drag to orbit & wheel zoom */
      glCanvas.addEventListener("pointerdown", function (e) {
        st.dragging = true; st.lx = e.clientX; st.ly = e.clientY; st.autoOrbit = false;
        document.querySelectorAll("[data-hero-cam]").forEach(function (b) { b.setAttribute("aria-selected", "false"); });
        if (glCanvas.setPointerCapture) glCanvas.setPointerCapture(e.pointerId);
      });
      glCanvas.addEventListener("pointermove", function (e) {
        if (!st.dragging) return;
        st.yaw = Math.max(-0.55, Math.min(0.48, st.yaw - (e.clientX - st.lx) * 0.0075));
        st.pitch = Math.max(-0.22, Math.min(0.65, st.pitch + (e.clientY - st.ly) * 0.007));
        st.lx = e.clientX; st.ly = e.clientY;
      });
      window.addEventListener("pointerup", function () { st.dragging = false; });

      /* Camera & Episode buttons */
      document.querySelectorAll("[data-hero-cam]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var m = btn.getAttribute("data-hero-cam");
          document.querySelectorAll("[data-hero-cam]").forEach(function (b) { b.setAttribute("aria-selected", b === btn ? "true" : "false"); });
          if (m === "orbit") { st.autoOrbit = true; }
          else if (m === "right") { st.autoOrbit = false; st.yaw = 0.25; st.pitch = 0.24; }
          else if (m === "left") { st.autoOrbit = false; st.yaw = -0.26; st.pitch = 0.22; }
          else if (m === "front") { st.autoOrbit = false; st.yaw = 0.0; st.pitch = 0.02; }
        });
      });
      document.querySelectorAll("[data-hero-ep]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var idx = parseInt(btn.getAttribute("data-hero-ep"), 10);
          var ep = OVEN.episodes[idx];
          if (ep && vid2d) {
            vid2d.currentTime = Math.max(0, ep.t_start_clip - 0.08);
            var p = vid2d.play(); if (p && p.catch) p.catch(function () {});
          }
        });
      });

      function updateHeaderUI(ep, epProg, curF) {
        if (hdrTitle) hdrTitle.textContent = ep.label + " · Peak " + ep.peak_n.toFixed(1) + " N";
        if (hdrPrompt) hdrPrompt.textContent = 'Prompt: "' + ep.prompt + '"';
        if (hdrArc) hdrArc.textContent = "3D arc " + ep.extent_cm.toFixed(1) + " cm · ΔZ " + (ep.dz_cm > 0 ? "+" : "") + ep.dz_cm.toFixed(1) + " cm";
        if (forceVal) forceVal.textContent = curF.toFixed(1) + " N";
        if (yawBadge) yawBadge.textContent = "3D DA3 Depth · yaw " + (st.yaw * 180 / Math.PI).toFixed(0) + "° (drag to orbit)";

        /* Force Profile Mini SVG (single final predicted force profile only) */
        if (forceSvg) {
          var W = 200, H = 62, padL = 22, padR = 6, padT = 6, padB = 12, pw = W - padL - padR, ph = H - padT - padB, maxF = 50;
          var fArr = ep.force_32;
          var pts = fArr.map(function (v, idx) {
            return [(padL + (idx / 31) * pw).toFixed(1), (padT + ph - (Math.min(maxF, v) / maxF) * ph).toFixed(1)];
          });
          var dF = pts.map(function (p, idx) { return (idx === 0 ? "M" : "L") + p[0] + "," + p[1]; }).join(" ");
          var dArea = "M" + padL + "," + (padT + ph) + " " + pts.map(function (p) { return "L" + p[0] + "," + p[1]; }).join(" ") + " L" + (padL + pw).toFixed(1) + "," + (padT + ph) + " Z";
          var cl = Math.max(0, Math.min(1, epProg)), hx = padL + cl * pw, hy = padT + ph - (Math.min(maxF, curF) / maxF) * ph;
          forceSvg.setAttribute("viewBox", "0 0 " + W + " " + H);
          forceSvg.innerHTML =
            '<line x1="' + padL + '" y1="' + (padT + ph) + '" x2="' + (W - padR) + '" y2="' + (padT + ph) + '" stroke="var(--chart-grid)" stroke-width="1"/>' +
            '<line x1="' + padL + '" y1="' + padT + '" x2="' + (W - padR) + '" y2="' + padT + '" stroke="var(--chart-grid)" stroke-width="1"/>' +
            '<text x="0" y="' + (padT + 5) + '" fill="var(--ink-3)" font-size="8.5" font-family="JetBrains Mono,monospace">50N</text>' +
            '<text x="4" y="' + (padT + ph) + '" fill="var(--ink-3)" font-size="8.5" font-family="JetBrains Mono,monospace">0</text>' +
            '<path d="' + dArea + '" fill="#257de0" fill-opacity="0.14"/>' +
            '<path d="' + dF + '" fill="none" stroke="#257de0" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
            '<line x1="' + hx.toFixed(1) + '" y1="' + padT + '" x2="' + hx.toFixed(1) + '" y2="' + (padT + ph) + '" stroke="var(--ink-4)" stroke-width="1"/>' +
            '<circle cx="' + hx.toFixed(1) + '" cy="' + hy.toFixed(1) + '" r="3.8" fill="#257de0" stroke="var(--chart-ring)" stroke-width="1.8"/>';
        }
      }

      function render(now) {
        if (st.autoOrbit && !st.dragging) {
          st.yaw = -0.01 + 0.25 * Math.sin(now * 0.00085 - 0.3);
          st.pitch = 0.21 + 0.04 * Math.cos(now * 0.00085);
        }
        var tClip = (vid2d && vid2d.readyState >= 1 && !isNaN(vid2d.currentTime)) ? vid2d.currentTime : st.tFallback;
        var dur = OVEN.clip_duration_s;
        var fPos = Math.max(0, Math.min(63, (tClip / dur) * 63));
        var f0 = Math.floor(fPos), f1 = Math.min(63, f0 + 1), blend = fPos - f0;

        var rect = glCanvas.getBoundingClientRect();
        var dpr = Math.min(2, window.devicePixelRatio || 1);
        var w = Math.max(280, Math.round(rect.width)), h = Math.max(240, Math.round(rect.height));
        if (glCanvas.width !== w * dpr || glCanvas.height !== h * dpr) {
          glCanvas.width = w * dpr; glCanvas.height = h * dpr;
          ovCanvas.width = w * dpr; ovCanvas.height = h * dpr;
        }

        var fPx = Math.min(w, h) * 1.15;
        var cyw = Math.cos(st.yaw), syw = Math.sin(st.yaw), cp = Math.cos(st.pitch), sp = Math.sin(st.pitch);

        if (st.ready) {
          gl.viewport(0, 0, glCanvas.width, glCanvas.height);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          gl.enable(gl.DEPTH_TEST);
          gl.depthFunc(gl.LEQUAL);
          gl.useProgram(prog);
          gl.bindVertexArray(vao);
          gl.uniform2i(uTile0, (f0 % OVEN.cols) * GW, Math.floor(f0 / OVEN.cols) * GH);
          gl.uniform2i(uTile1, (f1 % OVEN.cols) * GW, Math.floor(f1 / OVEN.cols) * GH);
          gl.uniform1f(uBlend, blend);
          gl.uniform4f(uAngles, cyw, syw, cp, sp);
          gl.uniform1f(uCamDist, st.dist);
          gl.uniform2f(uScale, (2.0 * fPx) / w, (2.0 * fPx) / h);
          gl.drawArrays(gl.TRIANGLES, 0, nQuads * 6);
        }

        /* HiDPI 2D Overlay for 3D Trajectory Arc, Force Vector & Camera Frustum */
        var ctx = ovCanvas.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        function proj3(pt) {
          var dx = pt[0] - (-0.02), dy = pt[1] - 0.03, dz = pt[2] - 1.62;
          var x1 = dx * cyw + dz * syw, z1 = -dx * syw + dz * cyw;
          var y2 = dy * cp - z1 * sp, z2 = dy * sp + z1 * cp + st.dist;
          if (z2 <= 0.16) return null;
          return [w * 0.5 + (x1 / z2) * fPx, h * 0.5 + (y2 / z2) * fPx];
        }

        /* 3D Camera Frustum at (0,0,0) */
        var cOrig = proj3([0, 0, 0]);
        var fr = [[-0.14,-0.08,0.25],[0.14,-0.08,0.25],[0.14,0.08,0.25],[-0.14,0.08,0.25]].map(proj3);
        if (cOrig && fr.every(Boolean)) {
          var isDay = document.documentElement.getAttribute("data-theme") === "day"; ctx.strokeStyle = isDay ? "rgba(22,22,21,0.45)" : "rgba(235,244,250,0.55)";
          ctx.lineWidth = 1.4;
          fr.forEach(function (fp) { ctx.beginPath(); ctx.moveTo(cOrig[0], cOrig[1]); ctx.lineTo(fp[0], fp[1]); ctx.stroke(); });
          ctx.beginPath();
          fr.forEach(function (fp, i) { if (i === 0) ctx.moveTo(fp[0], fp[1]); else ctx.lineTo(fp[0], fp[1]); });
          ctx.closePath(); ctx.stroke();
          ctx.font = "600 9.5px 'JetBrains Mono', monospace";
          ctx.fillStyle = isDay ? "#344048" : "#d0dce2";
          ctx.fillText("CAMERA", cOrig[0] - 20, cOrig[1] - 8);
        }

        var splitT = OVEN.episodes.length > 1 ? 0.5 * (OVEN.episodes[0].t_end_clip + OVEN.episodes[1].t_start_clip) : 999;
        var ep = tClip < splitT ? OVEN.episodes[0] : OVEN.episodes[1];
        var epProg = (tClip - ep.t_start_clip) / Math.max(0.05, ep.t_end_clip - ep.t_start_clip);
        var cl = Math.max(0, Math.min(1, epProg));
        var pts3 = ep.pts_3d, f32 = ep.force_32;
        var p2s = pts3.map(proj3);

        /* White halo + Force-colored 3D Trajectory Ribbon */
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        for (var k = 0; k < p2s.length - 1; k++) {
          if (p2s[k] && p2s[k+1]) {
            ctx.strokeStyle = "rgba(255,255,255,0.92)"; ctx.lineWidth = 8.5;
            ctx.beginPath(); ctx.moveTo(p2s[k][0], p2s[k][1]); ctx.lineTo(p2s[k+1][0], p2s[k+1][1]); ctx.stroke();
          }
        }
        for (var m = 0; m < p2s.length - 1; m++) {
          if (p2s[m] && p2s[m+1]) {
            ctx.strokeStyle = forceColor(f32[Math.min(31, m * 2)]); ctx.lineWidth = 4.6;
            ctx.beginPath(); ctx.moveTo(p2s[m][0], p2s[m][1]); ctx.lineTo(p2s[m+1][0], p2s[m+1][1]); ctx.stroke();
          }
        }

        /* Subtle neutral white contact start ring */
        if (p2s[0]) {
          ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "rgba(12, 22, 30, 0.72)"; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(p2s[0][0], p2s[0][1], 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }

        /* Moving 3D Contact Marker + 3D Force Vector Arrow (colored purely by force scale 0-45 N) */
        var wf = cl * 15, wi0 = Math.floor(wf), wi1 = Math.min(15, wi0 + 1), wtf = wf - wi0;
        var cur3 = [
          pts3[wi0][0] + (pts3[wi1][0] - pts3[wi0][0]) * wtf,
          pts3[wi0][1] + (pts3[wi1][1] - pts3[wi0][1]) * wtf,
          pts3[wi0][2] + (pts3[wi1][2] - pts3[wi0][2]) * wtf
        ];
        var fIdx = Math.min(31, Math.max(0, Math.round(cl * 31)));
        var curF = (epProg >= -0.05 && epProg <= 1.08) ? f32[fIdx] : 0.0;
        var cur2 = proj3(cur3);
        if (cur2) {
          var dirS = ep.action === "open" ? -1 : 1;
          var tip3 = [cur3[0], cur3[1] - 0.05 * (curF / 46), cur3[2] + dirS * 0.24 * (curF / 46)];
          var tip2 = proj3(tip3);
          if (tip2 && curF > 2.0) {
            ctx.strokeStyle = "#fff"; ctx.lineWidth = 6;
            ctx.beginPath(); ctx.moveTo(cur2[0], cur2[1]); ctx.lineTo(tip2[0], tip2[1]); ctx.stroke();
            ctx.strokeStyle = forceColor(curF); ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(cur2[0], cur2[1]); ctx.lineTo(tip2[0], tip2[1]); ctx.stroke();
          }
          ctx.fillStyle = forceColor(curF); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.6;
          ctx.beginPath(); ctx.arc(cur2[0], cur2[1], 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }

        updateHeaderUI(ep, epProg, curF);
        requestAnimationFrame(render);
      }
      requestAnimationFrame(render);
    }
  }

  /* Cinema film showcase (#film): toggle between 3D DA3 Oven Video and Full 6-Episode 2D Recording */
  var filmSec = document.getElementById("film");
  if (filmSec) {
    var vid = document.getElementById("filmVideo");
    var glow = filmSec.querySelector(".film-glow");
    var theaterBtn = document.getElementById("theaterToggle");
    var backdrop = filmSec.querySelector(".film-backdrop");
    var filmCap = document.getElementById("filmCaption");
    var gCtx = glow ? glow.getContext("2d") : null;

    if (vid) {
      vid.addEventListener("play", function () { filmSec.classList.add("playing"); });
      vid.addEventListener("pause", function () { filmSec.classList.remove("playing"); });
      setInterval(function () {
        if (gCtx && !vid.paused && vid.readyState >= 2) {
          try { gCtx.drawImage(vid, 0, 0, glow.width, glow.height); } catch (e) {}
        }
      }, 180);
    }
    document.querySelectorAll("[data-film-src]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (!vid) return;
        document.querySelectorAll("[data-film-src]").forEach(function (b) { b.setAttribute("aria-selected", b === btn ? "true" : "false"); });
        vid.poster = btn.getAttribute("data-film-poster") || "";
        vid.src = btn.getAttribute("data-film-src");
        vid.style.aspectRatio = btn.getAttribute("data-film-aspect") || "1280 / 840";
        vid.load();
        var p = vid.play(); if (p && p.catch) p.catch(function () {});
        if (filmCap) filmCap.innerHTML = btn.getAttribute("data-film-cap") || "";
      });
    });
    if (theaterBtn) {
      theaterBtn.addEventListener("click", function () {
        var on = !filmSec.classList.contains("dark");
        filmSec.classList.toggle("dark", on);
        theaterBtn.setAttribute("aria-pressed", on ? "true" : "false");
      });
    }
    if (backdrop) {
      backdrop.addEventListener("click", function () {
        filmSec.classList.remove("dark");
        if (theaterBtn) theaterBtn.setAttribute("aria-pressed", "false");
      });
    }
  }
})();
