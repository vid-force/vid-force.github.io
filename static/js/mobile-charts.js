/* Phone layouts for the SVG charts. Used only while the viewport is 720 px or narrower (the breakpoint of
   mobile.css); above it every chart keeps its desktop drawing. Charts drawn here use one SVG unit per CSS
   pixel, so their labels render at their nominal size instead of being scaled down with a wide canvas. */
(function () {
  var mq = window.matchMedia ? window.matchMedia("(max-width: 720px)") : null;
  var cache = {}, subs = [], lastKey = null, wasNarrow = false;

  function narrow() { return mq ? mq.matches : (window.innerWidth <= 720); }

  function contentWidth(el) {
    var cs = getComputedStyle(el);
    return el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
  }

  /* Drawing width of a chart in CSS px; measured on the nearest visible ancestor, so it also works while the
     chart itself is hidden behind a Table view. */
  function width(svg) {
    var key = svg.id || "";
    if (key && cache[key]) return cache[key];
    var w = 0;
    for (var el = svg.parentNode; el && el.nodeType === 1 && !(w > 0); el = el.parentNode) {
      if (el.clientWidth > 0) w = contentWidth(el);
    }
    w = Math.max(240, Math.min(700, Math.round(w || 320)));
    if (key) cache[key] = w;
    return w;
  }

  function esc(s) { return String(s).replace(/</g, "&lt;").replace(/"/g, "&quot;"); }
  function textW(s, px, mono) { return String(s).length * px * (mono ? 0.6 : 0.56); }

  function barPath(x0, y, bw, bh, rad) {
    var r = Math.min(rad, bw * 0.5);
    return "M" + x0.toFixed(1) + "," + y.toFixed(1) +
      " H" + (x0 + bw - r).toFixed(1) +
      " Q" + (x0 + bw).toFixed(1) + "," + y.toFixed(1) + " " + (x0 + bw).toFixed(1) + "," + (y + r).toFixed(1) +
      " V" + (y + bh - r).toFixed(1) +
      " Q" + (x0 + bw).toFixed(1) + "," + (y + bh).toFixed(1) + " " + (x0 + bw - r).toFixed(1) + "," + (y + bh).toFixed(1) +
      " H" + x0.toFixed(1) + " Z";
  }

  /* Horizontal bars, panels stacked vertically.
     panels: [{ title, max, titleColor, titleWeight, rows: [{ name, val, txt, c, bold, tip, note }] }]
       val null/undefined -> the row shows `note` in red instead of a bar
     opts: { head: overall heading, tipAttr: tooltip attribute (default data-tip), layout: "inline" | "stacked" } */
  function hbars(svg, panels, opts) {
    opts = opts || {};
    var W = width(svg), tipAttr = opts.tipAttr || "data-tip";
    var LBL = 12, VAL = 11.5, TTL = 10.5, BH = 14;
    var out = [], y = 0, maxLbl = 0, maxVal = 0;
    panels.forEach(function (p) {
      p.rows.forEach(function (r) {
        maxLbl = Math.max(maxLbl, textW(r.name, LBL, false));
        maxVal = Math.max(maxVal, textW(r.txt || "", VAL, true));
      });
    });
    var inline = opts.layout ? opts.layout === "inline" : (maxLbl + 10 <= W * 0.42);
    var lw = inline ? Math.ceil(maxLbl + 10) : 0;
    var bmw = Math.max(60, W - lw - maxVal - 12);
    if (opts.head) {
      out.push('<text x="0" y="12" fill="var(--ink-3)" font-size="' + TTL + '" font-weight="600" font-family="JetBrains Mono,monospace">' + esc(opts.head) + '</text>');
      y = 24;
    }
    panels.forEach(function (p, pi) {
      if (pi > 0) y += 12;
      if (p.title) {
        var tfs = Math.max(9, Math.min(TTL, (W - 2) / Math.max(1, String(p.title).length * 0.6)));
        out.push('<text x="0" y="' + (y + 12) + '" fill="' + (p.titleColor || "var(--ink-3)") + '" font-size="' + tfs.toFixed(1) + '" font-weight="' + (p.titleWeight || 600) + '" font-family="JetBrains Mono,monospace">' + esc(p.title) + '</text>');
        y += 21;
      }
      p.rows.forEach(function (r) {
        var lblY = inline ? y + 12.5 : y + 12, barY = inline ? y + 2 : y + 17;
        out.push('<text x="' + (inline ? lw - 8 : 0) + '" y="' + lblY + '"' + (inline ? ' text-anchor="end"' : '') + ' fill="' + (r.bold ? "var(--ink)" : "var(--ink-2)") + '" font-size="' + LBL + '" font-weight="' + (r.bold ? 650 : 400) + '" font-family="InterVar,sans-serif">' + esc(r.name) + '</text>');
        if (r.val === null || r.val === undefined) {
          out.push('<text x="' + (lw + 2) + '" y="' + (barY + 11) + '" fill="var(--s-red)" font-size="11" font-weight="600" font-family="JetBrains Mono,monospace">' + esc(r.note || "–") + '</text>');
        } else {
          var bw = Math.max(2.5, Math.min(1, Math.max(0, r.val) / p.max) * bmw);
          out.push('<path ' + tipAttr + '="' + esc(r.tip || (r.name + ": " + (r.txt || ""))) + '" d="' + barPath(lw, barY, bw, BH, 4) + '" fill="' + r.c + '" style="cursor:pointer"/>');
          out.push('<text x="' + (lw + bw + 6).toFixed(1) + '" y="' + (barY + 11) + '" fill="var(--ink)" font-size="' + VAL + '" font-weight="' + (r.bold ? 650 : 400) + '" font-family="JetBrains Mono,monospace">' + esc(r.txt || "") + '</text>');
        }
        y = barY + BH + (inline ? 8 : 11);
      });
    });
    svg.setAttribute("viewBox", "0 0 " + W + " " + Math.ceil(y + 2));
    svg.innerHTML = out.join("");
  }

  /* Re-draw registered charts when the layout width changes on a phone or when the viewport crosses the
     breakpoint; resizes that stay on the desktop side do nothing. */
  function onChange(fn) { subs.push(fn); }
  var timer = null;
  window.addEventListener("resize", function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      var n = narrow(), key = (n ? "n" : "w") + Math.round(window.innerWidth / 8);
      if (key === lastKey) return;
      lastKey = key; cache = {};
      if (n || wasNarrow) subs.forEach(function (fn) { try { fn(); } catch (e) {} });
      wasNarrow = n;
    }, 160);
  }, { passive: true });
  lastKey = (narrow() ? "n" : "w") + Math.round(window.innerWidth / 8);
  wasNarrow = narrow();

  window.VFMobile = { narrow: narrow, width: width, hbars: hbars, onChange: onChange };
})();
