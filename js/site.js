/* Builds the tile rail and the work list from js/projects.js.
   You should not need to edit this file to add a project. */

(function () {
  // Switch · true shows the render only while a tile is hovered, also on the current page's tile.
  // false keeps the current page's render showing all the time (the original behaviour).
  var RENDER_ON_HOVER_ONLY = true;
  if (RENDER_ON_HOVER_ONLY) document.documentElement.classList.add("hover-only");

  // A local preview is a file opened from disk or a server running on this computer.
  var isLocal =
    location.protocol === "file:" ||
    ["localhost", "127.0.0.1", ""].indexOf(location.hostname) !== -1;

  // Light or dark. The page sets it on <html data-theme="..."> before it draws (see each page's <head>).
  // The few page images that come in two versions are named name-dark.webp and name-light.webp and carry
  // data-themed. Tiles are one transparent image each and work in both themes.
  var root = document.documentElement;
  function theme() { return root.getAttribute("data-theme") === "light" ? "light" : "dark"; }
  function themed(file) { return file.replace(/(-dark|-light)?(\.\w+)$/, "-" + theme() + "$2"); }
  // A tile's render is tiles/name.webp, whatever name projects.js gives it (unravel.jpg works too).
  function tileImage(file) { return file.replace(/(-dark|-light)?\.\w+$/, ".webp"); }
  function tileLine(file) { return file.replace(/(-dark|-light)?\.\w+$/, ".svg"); }

  // The page tells us which tile is "current" through <body data-page="...">.
  var currentPage = document.body.getAttribute("data-page") || "";

  function byOrder(a, b) {
    return (
      GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) ||
      (a.pin || Infinity) - (b.pin || Infinity) ||
      b.scale - a.scale ||
      b.year - a.year ||
      a.title.localeCompare(b.title)
    );
  }

  // Visitors see live projects only. You also see drafts and planned ones locally.
  var projects = PROJECTS.filter(function (p) {
    return p.status === "live" || isLocal;
  }).sort(byOrder);

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function tag(status) {
    return status === "live" ? null : el("span", "tag", " · " + status);
  }

  function makeTile(item) {
    var planned = item.status === "planned";
    var tile = el(planned ? "span" : "a", "tile");
    if (!planned) tile.href = item.href;
    if (planned) tile.classList.add("is-planned");
    if (item.id === currentPage) tile.setAttribute("aria-current", "page");

    var box = el("span", "tile-box");
    // The line drawing. A plain image, so it also shows when the page is opened from disk.
    var line = el("img", "tile-line");
    line.src = "tiles/" + tileLine(item.line || item.id + ".svg");
    line.alt = "";
    box.appendChild(line);

    if (item.image) {
      var img = el("img", "tile-img");
      img.src = "tiles/" + tileImage(item.image);
      img.alt = "";
      img.loading = "lazy";
      box.appendChild(img);
    }

    var name = el("span", "tile-name", item.tile);
    var t = tag(item.status);
    if (t) name.appendChild(t);

    tile.appendChild(box);
    tile.appendChild(name);

    var li = el("li");
    if (item.wide) li.className = "is-wide";
    li.appendChild(tile);
    return li;
  }

  // ----- Tile rail: About first, then the projects in order.
  var rail = document.getElementById("tiles");
  if (rail) {
    // The "Me" group: About and Contact.
    rail.appendChild(el("li", "rail-group", "Me"));
    rail.appendChild(
      makeTile({ id: "about", tile: "About", href: "index.html", status: "live", image: "about.jpg" })
    );
    rail.appendChild(
      makeTile({ id: "contact", tile: "Contact", href: "contact.html", status: "live", image: "contact.jpg" })
    );
    var railGroup = null;
    projects.forEach(function (p) {
      if (p.group !== railGroup) {                   // a heading where a new group starts
        railGroup = p.group;
        rail.appendChild(el("li", "rail-group", GROUP_NAMES[p.group] || p.group));
      }
      rail.appendChild(
        makeTile({
          id: p.id,
          tile: p.tile,
          href: p.id + ".html",
          status: p.status,
          image: p.image,
          line: p.line,
          wide: !!p.pin,
        })
      );
    });
  }

  // ----- Wide tiles for the phone menu: pinned projects, and the last tile of a group that
  // would otherwise sit alone in its row. Desktop ignores this.
  if (rail) {
    var run = [];
    var closeRun = function () {
      var squares = run.filter(function (li) { return !li.classList.contains("is-wide"); });
      if (squares.length % 2) squares[squares.length - 1].classList.add("is-wide");
      run = [];
    };
    Array.prototype.forEach.call(rail.children, function (li) {
      if (li.classList.contains("rail-group")) closeRun(); else run.push(li);
    });
    closeRun();
  }

  // ----- Work list (only on pages that have one).
  var list = document.getElementById("work-list");
  if (list) {
    var listGroup = null;
    projects.forEach(function (p) {
      if (p.group !== listGroup) {
        listGroup = p.group;
        list.appendChild(el("li", "work-group", GROUP_NAMES[p.group] || p.group));
      }
      var planned = p.status === "planned";
      var row = el(planned ? "span" : "a", planned ? "row" : "");
      if (!planned) row.href = p.id + ".html";

      var title = el("span", "w-title", p.title);
      var t = tag(p.status);
      if (t) title.appendChild(t);

      row.appendChild(title);
      row.appendChild(el("span", "w-meta", p.meta));

      var li = el("li");
      li.appendChild(row);
      list.appendChild(li);
    });

    // Nothing to show yet: hide the whole section instead of an empty list.
    if (!projects.length) {
      var section = document.getElementById("work");
      if (section) section.hidden = true;
    }
  }

  // ----- Line art that draws itself in.
  // "load"  · the lines trace themselves once when the page first opens (once per visit, not on every page)
  // "hover" · the lines retrace each time a tile is hovered, then the render fades in
  // "off"   · no drawing
  // The browser can only animate the lines if it can read the SVG files, which works on the live site
  // and on a local server, but not when a page is opened straight from disk. Then the tiles stay still.
  var LINE_DRAW = "load";
  var DRAW_TIME = 1500;     // milliseconds for one tile's lines to draw in (page load, and the phone menu)
  var PULL_TIME = 600;      // hovering a tile: the lines pull back as the render fades in
  var REDRAW_TIME = 900;    // leaving a tile: the lines draw back over the render as it fades out
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // The same drawing can be on a page more than once (the rail, and Behind the Site's examples).
  // Each copy gets its own ids, or every copy would use the first one's clip shapes and masks.
  var svgCopies = 0;
  function uniqueIds(text) {
    var n = ++svgCopies;
    var ids = [];
    text.replace(/\sid="([^"]+)"/g, function (m, id) { ids.push(id); return m; });
    ids.forEach(function (id) {
      var safe = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      text = text
        .replace(new RegExp('id="' + safe + '"', "g"), 'id="' + id + "-" + n + '"')
        .replace(new RegExp("#" + safe + "([)\"])", "g"), "#" + id + "-" + n + "$1");
    });
    return text;
  }

  function inlineSvg(img) {
    return fetch(img.src).then(function (r) { return r.text(); }).then(function (text) {
      text = uniqueIds(text);
      var holder = document.createElement("div");
      holder.innerHTML = text;
      var svg = holder.querySelector("svg");
      if (!svg) return null;
      svg.setAttribute("class", "tile-line");
      svg.setAttribute("aria-hidden", "true");
      img.parentNode.replaceChild(svg, img);
      return svg;
    });
  }

  // The lines that trace themselves along their length · everything except a bubble's own lines.
  function tracedShapes(svg) {
    var all = svg.querySelectorAll("path, circle, line, polyline, polygon, rect, ellipse");
    return Array.prototype.filter.call(all, function (s) {
      return !s.closest("defs") && !/(^| )bubble(-live)?( |$)/.test(s.getAttribute("class") || "");
    });
  }

  // A filled shape with an outline, like a sparkle or a dot: its outline traces in with the other lines,
  // and its fill only appears once the whole tile has drawn.
  function hasFill(s) {
    var f = s.getAttribute("fill"), st = s.getAttribute("stroke");
    return f && f !== "none" && st !== "none";
  }

  // Set every line to "not drawn yet", then let the CSS transition draw it.
  function draw(svg, duration, startDelay) {
    startDelay = startDelay || 0;
    var shapes = tracedShapes(svg);
    Array.prototype.forEach.call(shapes, function (s, i) {
      var len = s.getTotalLength ? s.getTotalLength() : 0;
      if (!len) return;
      s.style.transition = "none";
      s.style.strokeDasharray = len + " " + (len + 8);
      s.style.strokeDashoffset = len + 4;
      s.getBoundingClientRect();                      // apply the starting state before animating
      var delay = startDelay + (i / shapes.length) * duration * 0.35;   // later lines start a little later
      var fill = hasFill(s);
      if (fill) s.style.fillOpacity = 0;
      s.getBoundingClientRect();
      s.style.transition = "stroke-dashoffset " + duration * 0.65 + "ms ease-out " + delay + "ms" +
        (fill ? ", fill-opacity 300ms ease-out " + (startDelay + duration) + "ms" : "");
      s.style.strokeDashoffset = 0;
      if (fill) s.style.fillOpacity = 1;
    });
    if (svg.hasAttribute("data-bubble")) bubble(svg, { duration: duration, delay: startDelay });
  }

  // The reverse: each line pulls back to its start, last lines first.
  function undraw(svg, duration) {
    var shapes = tracedShapes(svg);
    var n = shapes.length;
    Array.prototype.forEach.call(shapes, function (s, i) {
      var len = s.getTotalLength ? s.getTotalLength() : 0;
      if (!len) return;
      s.style.transition = "none";
      s.style.strokeDasharray = len + " " + (len + 8);
      s.style.strokeDashoffset = 0;
      s.getBoundingClientRect();
      var delay = ((n - 1 - i) / n) * duration * 0.35;
      var fill = hasFill(s);
      s.style.transition = "stroke-dashoffset " + duration * 0.65 + "ms ease-in " + delay + "ms" +
        (fill ? ", fill-opacity 150ms ease-in 0ms" : "");
      s.style.strokeDashoffset = len + 4;
      if (fill) s.style.fillOpacity = 0;
    });
    if (svg.hasAttribute("data-bubble")) bubble(svg, { duration: duration, reverse: true });
  }

  // ----- The Black Hole Studio tile's lens sphere grows out of the hole like an air bubble: it swells
  // from the hole's centre while its outline traces round, its rings sweep in, and two pole-to-pole
  // lines spin once and fade. It's worked out in 3D from the numbers the tile script saves on the SVG.
  function bubble(svg, opts) {
    var B;
    try { B = JSON.parse(svg.getAttribute("data-bubble")); } catch (e) { return; }
    var NS = "http://www.w3.org/2000/svg";
    var reverse = !!opts.reverse, total = opts.duration, wait = opts.delay || 0;
    var run = (svg._bubbleRun || 0) + 1;              // a newer run takes over from an older one
    svg._bubbleRun = run;
    var old = svg.querySelector("g.bubble-layer");
    if (old) old.remove();
    var statics = svg.querySelectorAll(".bubble");
    var layer = document.createElementNS(NS, "g");
    layer.setAttribute("class", "bubble-layer");
    svg.insertBefore(layer, statics[0] || null);
    function add(op) {
      var e = document.createElementNS(NS, "path");
      e.setAttribute("class", "bubble-live");
      e.setAttribute("stroke-width", "0.9");
      e.setAttribute("opacity", op);
      layer.appendChild(e);
      return e;
    }
    var outline = add(B.ops.outline), floor = add(B.ops.floor);
    var rings = B.lats.map(function () { return add(B.ops.ring); });
    var meridians = [add(0), add(0)];
    Array.prototype.forEach.call(statics, function (s) { s.style.visibility = "hidden"; });

    function proj(p) {
      var m = B.m, o = B.o;
      return [o[0] + m[0] * p[0] + m[2] * p[1] + m[4] * p[2], o[1] + m[1] * p[0] + m[3] * p[1] + m[5] * p[2]];
    }
    // A path through 3D points, leaving out what's sunk into the plate (below height 0).
    function path(points) {
      var d = "", pen = false;
      points.forEach(function (p) {
        if (p[2] < 0) { pen = false; return; }
        var q = proj(p);
        d += (pen ? " L" : "M") + q[0].toFixed(2) + " " + q[1].toFixed(2);
        pen = true;
      });
      return d;
    }
    function arc(fn, from, frac, steps) {
      if (frac < 0.001) return "";
      var pts = [], n = Math.max(2, Math.ceil(steps * frac));
      for (var i = 0; i <= n; i++) pts.push(fn(from + Math.PI * 2 * frac * i / n));
      return path(pts);
    }
    function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
    function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
    function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function part(t, a, b) { return clamp((t - a) / (b - a)); }
    var RINGS = [[0, 0.62], [0.08, 0.7], [0.14, 0.76]];

    function frame(t) {                                // t runs 0 to 1 over the whole bubble
      var c = B.c, s = easeOut(part(t, 0, 0.7)), R = B.r * Math.max(s, 0.02);
      outline.setAttribute("d", arc(function (a) {
        var x = Math.cos(a), y = Math.sin(a);
        return [c[0] + (B.u[0] * x + B.v[0] * y) * R, c[1] + (B.u[1] * x + B.v[1] * y) * R, c[2] + (B.u[2] * x + B.v[2] * y) * R];
      }, -Math.PI / 2, s, 120));
      if (R > c[2]) {                                  // where the sphere meets the plate, once it's big enough
        var fr = Math.sqrt(R * R - c[2] * c[2]);
        floor.setAttribute("d", arc(function (a) { return [fr * Math.cos(a), fr * Math.sin(a), 0.001]; }, 0, 1, 120));
      } else floor.setAttribute("d", "");
      B.lats.forEach(function (lat, i) {
        var p = easeInOut(part(t, RINGS[i][0], RINGS[i][1])), rr = R * Math.sqrt(1 - lat * lat), z = c[2] + R * lat;
        rings[i].setAttribute("d", arc(function (a) { return [c[0] + rr * Math.cos(a), c[1] + rr * Math.sin(a), z]; }, Math.PI * 0.75, p, 96));
      });
      var spin = easeOut(part(t, 0, 0.95)) * Math.PI * 1.5, fade = (1 - part(t, 0.6, 0.95)) * clamp(t / 0.15);
      meridians.forEach(function (m, k) {
        var th = spin + k * Math.PI / 2, dx = Math.cos(th), dy = Math.sin(th);
        m.setAttribute("opacity", (0.22 * fade).toFixed(3));
        m.setAttribute("d", arc(function (a) {
          return [c[0] + R * Math.cos(a) * dx, c[1] + R * Math.cos(a) * dy, c[2] + R * Math.sin(a)];
        }, 0, 1, 96));
      });
    }

    frame(reverse ? 1 : 0);
    var t0 = null;
    requestAnimationFrame(function step(now) {
      if (svg._bubbleRun !== run) return;              // a newer run has started
      if (t0 === null) t0 = now;
      var t = clamp((now - t0 - wait) / total);
      frame(reverse ? 1 - t : t);
      if (t < 1) { requestAnimationFrame(step); return; }
      layer.remove();
      Array.prototype.forEach.call(statics, function (s) { s.style.visibility = reverse ? "hidden" : ""; });
    });
  }

  var phone = window.matchMedia && window.matchMedia("(max-width: 760px)");
  if (LINE_DRAW !== "off" && !reduceMotion && location.protocol !== "file:" && rail) {
    // A reload (F5 or Ctrl+Shift+R) counts as a fresh visit, so the lines draw again.
    var firstVisit = true;
    var navEntry = performance.getEntriesByType ? performance.getEntriesByType("navigation")[0] : null;
    var reloaded = navEntry && navEntry.type === "reload";
    try { firstVisit = reloaded || !sessionStorage.getItem("lines-drawn"); sessionStorage.setItem("lines-drawn", "1"); } catch (e) {}
    var lineImgs = rail.querySelectorAll("img.tile-line");
    // Every page swaps the line art images for inline SVG, so hovering (and the phone menu) can move the lines.
    // Only the first page of a visit (or a reload) also plays the drawing in. On phones the rail lives in
    // the menu, so the drawing waits for the menu to open instead.
    var onPhone = phone && phone.matches;
    var drawIn = LINE_DRAW === "load" && firstVisit && !onPhone;
    Array.prototype.forEach.call(lineImgs, function (img, n) {
      if (drawIn) img.style.visibility = "hidden";   // no flash of finished lines before drawing
      inlineSvg(img).then(function (svg) {
        if (!svg) return;
        var tile = svg.closest(".tile");
        tile._lines = svg;
        if (LINE_DRAW === "load") {
          if (drawIn) draw(svg, DRAW_TIME, 150 + n * 90);   // tiles start one after another
        } else {
          tile.classList.add("draws-on-hover");
          tile.addEventListener("mouseenter", function () { draw(svg, DRAW_TIME * 0.6); });
        }
      }).catch(function () { img.style.visibility = ""; });
    });
  }

  // ----- Hovering a tile: the lines pull back off the render as it fades in, and when the cursor
  // leaves, they draw themselves back over it while it fades out.
  // "lines" · that effect
  // "fade"  · the plain fade, no line movement
  var LEAVE_EFFECT = "lines";
  var LEAVE_TIME = 950;
  if (rail && LEAVE_EFFECT !== "fade" && !reduceMotion) {
    document.documentElement.classList.add("leave-" + LEAVE_EFFECT);
    Array.prototype.forEach.call(rail.querySelectorAll("a.tile"), function (tile) {
      if (!tile.querySelector(".tile-img")) return;
      var timer = null;
      tile.addEventListener("mouseleave", function () {
        tile.classList.remove("is-leaving");
        void tile.offsetWidth;
        tile.classList.remove("is-entering");
        tile.classList.add("is-leaving");
        if (LEAVE_EFFECT === "lines" && tile._lines) draw(tile._lines, REDRAW_TIME);
        clearTimeout(timer);
        timer = setTimeout(function () { tile.classList.remove("is-leaving"); }, LEAVE_TIME);
      });
      tile.addEventListener("mouseenter", function () {
        clearTimeout(timer);
        tile.classList.remove("is-leaving");
        if (LEAVE_EFFECT === "lines" && tile._lines) {
          tile.classList.add("is-entering");                 // lines stay on top while they pull back
          undraw(tile._lines, PULL_TIME);
          timer = setTimeout(function () { tile.classList.remove("is-entering"); }, PULL_TIME);
        }
      });
    });
  }

  // ----- Light and dark switch, in the header.
  // One button that swaps to the other theme. A choice is remembered; until one is made, the site follows
  // the device. The swap is a single crossfade of the whole page, so everything changes at once.
  var themedImages = "img[data-themed]";
  function swapImages() {
    var waits = [];
    Array.prototype.forEach.call(document.querySelectorAll(themedImages), function (img) {
      var src = img.getAttribute("src");
      if (!src) return;
      var next = themed(src);
      if (next === src) return;
      img.setAttribute("src", next);
      if (img.decode) waits.push(img.decode().catch(function () {}));
    });
    return waits;
  }
  function setTheme(t, remember) {
    if (remember) { try { localStorage.setItem("theme", t); } catch (e) {} }
    if (t === theme()) return;
    function apply() {
      root.setAttribute("data-theme", t);
      var waits = swapImages();
      // wait (briefly) for the swapped images, so they're part of the new picture rather than popping in after
      return Promise.race([Promise.all(waits), new Promise(function (r) { setTimeout(r, 250); })]);
    }
    if (document.startViewTransition && !reduceMotion) document.startViewTransition(apply);
    else apply();
  }
  // Two-version images written into the page start as -dark; bring them in line with the theme.
  swapImages();
  // Fetch the other theme's images once the page has settled, so a swap never has to wait for them.
  window.addEventListener("load", function () {
    setTimeout(function () {
      var other = theme() === "light" ? "dark" : "light";
      Array.prototype.forEach.call(document.querySelectorAll(themedImages), function (img) {
        var src = img.getAttribute("src");
        if (src) new Image().src = src.replace(/-(dark|light)(\.\w+)$/, "-" + other + "$2");
      });
    }, 1500);
  });
  var updateLabel = function () {};
  var head = document.querySelector(".masthead");
  if (head) {
    var toggle = el("button", "theme-toggle");
    toggle.type = "button";
    toggle.innerHTML =
      '<svg class="icon-sun" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="10" cy="10" r="3.6"/><path d="M10 1.8v2.2M10 16v2.2M1.8 10H4M16 10h2.2M4.2 4.2l1.6 1.6M14.2 14.2l1.6 1.6M4.2 15.8l1.6-1.6M14.2 5.8l1.6-1.6"/></svg>' +
      '<svg class="icon-moon" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M15.8 12.6A6.6 6.6 0 0 1 7.4 4.2a6.6 6.6 0 1 0 8.4 8.4z"/></svg>';
    updateLabel = function (current) {
      var to = (current || theme()) === "light" ? "dark" : "light";
      toggle.setAttribute("aria-label", "Switch to " + to + " mode");
      toggle.title = "Switch to " + to + " mode";
    };
    updateLabel();
    toggle.addEventListener("click", function () {
      var next = theme() === "light" ? "dark" : "light";
      setTheme(next, true);
      updateLabel(next);
    });
    head.appendChild(toggle);
  }
  // Until a choice is made, follow the device if its setting changes while the page is open.
  var systemLight = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)");
  if (systemLight && systemLight.addEventListener) {
    systemLight.addEventListener("change", function () {
      var saved = null;
      try { saved = localStorage.getItem("theme"); } catch (e) {}
      if (saved !== "light" && saved !== "dark") { var t = systemLight.matches ? "light" : "dark"; setTheme(t, false); updateLabel(t); }
    });
  }

  // ----- Phone menu.
  // On small screens the tile rail is hidden behind a Projects button at the top left. Opening it
  // shows the tiles full screen as renders: they turn in one after another, then flip over to their
  // line art, the way live tiles did on Windows Phone. The current page's tile keeps its render and
  // stays still. Larger screens never see any of this.
  var masthead = document.querySelector(".masthead");
  var railNav = rail ? rail.closest(".rail") : null;
  if (rail && railNav && masthead) {
    var button = el("button", "menu-button");
    button.type = "button";
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", "tiles");
    var icon = el("span", "menu-icon");
    icon.setAttribute("aria-hidden", "true");
    icon.appendChild(el("i")); icon.appendChild(el("i")); icon.appendChild(el("i"));
    button.appendChild(icon);
    button.appendChild(el("span", "menu-label", "Projects"));
    masthead.insertBefore(button, masthead.firstChild);

    var head = el("div", "menu-head");
    head.appendChild(el("span", "menu-title", "Projects"));
    var closeButton = el("button", "menu-close");
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", "Close the menu");
    closeButton.innerHTML = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M4 4 L16 16 M16 4 L4 16" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>';
    head.appendChild(closeButton);
    railNav.insertBefore(head, railNav.firstChild);

    var items = rail.querySelectorAll(".tiles > li");
    Array.prototype.forEach.call(items, function (li, i) { li.style.setProperty("--i", i); });
    var flips = [];

    function openMenu() {
      root.classList.add("menu-open");
      button.setAttribute("aria-expanded", "true");
      railNav.scrollTop = 0;
      try { closeButton.focus({ preventScroll: true }); } catch (e) {}
      // Each tile flips to its line art a moment after it has turned in.
      var n = 0;
      Array.prototype.forEach.call(rail.querySelectorAll(".tiles > li:not(.rail-group)"), function (li) {
        var tile = li.querySelector(".tile");
        if (!tile || !tile.querySelector(".tile-img") || tile.hasAttribute("aria-current")) return;
        if (reduceMotion) { tile.classList.add("is-flipped"); return; }
        var delay = 650 + n++ * 90;
        flips.push(setTimeout(function () {
          tile.classList.add("is-flipped");
          // The lines draw in from the moment the tile is edge on, so the flip and the drawing are one movement.
          if (tile._lines) draw(tile._lines, DRAW_TIME, 250);
        }, delay));
      });
    }

    function closeMenu() {
      root.classList.remove("menu-open");
      button.setAttribute("aria-expanded", "false");
      flips.forEach(clearTimeout);
      flips = [];
      Array.prototype.forEach.call(rail.querySelectorAll(".tile.is-flipped"), function (t) { t.classList.remove("is-flipped"); });
    }

    button.addEventListener("click", openMenu);
    closeButton.addEventListener("click", function () { closeMenu(); button.focus(); });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && root.classList.contains("menu-open")) { closeMenu(); button.focus(); }
    });
    // Turning a phone sideways or widening the window past the phone layout closes the menu.
    if (phone && phone.addEventListener) {
      phone.addEventListener("change", function () { if (!phone.matches) closeMenu(); });
    }
    // Coming back to a page with the Back button shouldn't find the menu still open.
    window.addEventListener("pageshow", closeMenu);
  }

  // ----- The footer's little black hole.
  // Clicking the dot wakes it up. It swells and trembles, smoke swirls in, and the letters on
  // both sides fall in, nearest first, each curling round the rim as it disappears. The hole
  // fattens with every letter and throbs, then caves in to a tiny point, holds for a beat, and
  // bursts: a flash of the rim, two rings of light, smoke blown outward, and the letters thrown
  // back out in the order it took them, lobbed in small arcs, tumbling, landing in place.
  var egg = document.querySelector(".foot-note");
  if (egg) {
    var dot = egg.querySelector(".egg-dot");
    var letters = [];
    Array.prototype.forEach.call(egg.querySelectorAll(".egg-side"), function (side) {
      side.setAttribute("aria-label", side.textContent.replace(/\s+/g, " ").trim());
      var walker = document.createTreeWalker(side, NodeFilter.SHOW_TEXT);
      var nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach(function (node) {
        var frag = document.createDocumentFragment();
        node.textContent.split(/(\s+)/).forEach(function (part) {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }   // spaces stay put
          Array.prototype.forEach.call(part, function (ch) {
            var span = el("span", "egg-ch", ch);
            span.setAttribute("aria-hidden", "true");
            frag.appendChild(span);
            letters.push(span);
          });
        });
        node.parentNode.replaceChild(frag, node);
      });
    });

    var PULL = 1700;      // letters falling in
    var HOLD = 700;       // the hole on its own, throbbing
    var COLLAPSE = 380;   // the full hole caving in to a point
    var STILL = 160;      // the tiny, trembling pause before the burst
    var SPREAD = 380;     // how close together the letters are thrown out
    var FLY = 950;        // how long one letter is in the air
    var TRAVEL = 700;     // how long one letter takes to fall in
    var GROW = 1.6;       // how much fatter the hole gets once it has swallowed everything
    var TINY = 0.45;      // how small the hole gets just before the burst
    var SHAKE = 0.45;     // pixels of tremble at full power

    // Two small canvases centred on the hole: smoke behind it, the ring of light in front.
    var FX_W = 240, FX_H = 150, ratio = window.devicePixelRatio || 1;
    function fxCanvas(cls) {
      var c = el("canvas", "egg-fx " + cls);
      c.width = FX_W * ratio; c.height = FX_H * ratio;
      c.style.width = FX_W + "px"; c.style.height = FX_H + "px";
      egg.appendChild(c);
      return c;
    }
    var smokeCanvas = fxCanvas("egg-smoke"), ringCanvas = fxCanvas("egg-ring");
    var sctx = smokeCanvas.getContext("2d"), rctx = ringCanvas.getContext("2d");

    function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
    function easeIn(t) { return t * t * t; }
    function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
    function smooth(t) { return t * t * (3 - 2 * t); }
    function mix(a, b, t) { return a + (b - a) * t; }
    function range(a, b) { return a + (b - a) * Math.random(); }

    // Smoke: soft teal and grey wisps on a tilted disk, spiralling inward.
    function newWisp(anywhere) {
      return { r: anywhere ? range(10, 62) : range(48, 64), a: range(0, 6.283), w: range(1.6, 3.2), size: range(5, 13), alpha: range(0.05, 0.13), teal: Math.random() < 0.6 };
    }
    function drawSmoke(wisps, power, holeR, dt, push) {
      var step = dt / 33.3;                                   // the same speed on any screen refresh rate
      var light = theme() === "light";
      sctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      sctx.clearRect(0, 0, FX_W, FX_H);
      sctx.globalCompositeOperation = light ? "source-over" : "lighter";   // glowing light on dark, soft ink on light
      wisps.forEach(function (s, i) {
        s.a += s.w / 30 * (1 + 2.5 * power) * step;
        if (push > 0) s.r += push * 5 * step;                 // blown outward by the burst
        else s.r -= (0.25 + 0.9 * power) * (40 / (s.r + 8)) * step;
        if (s.r < holeR * 0.9) wisps[i] = s = newWisp(false);
        if (push > 0 && s.r > 110) s.alpha = 0;
        var px = FX_W / 2 + Math.cos(s.a) * s.r, py = FX_H / 2 + Math.sin(s.a) * s.r * 0.38;
        var alpha = s.alpha * power * clamp((s.r - holeR) / 6);
        var g = sctx.createRadialGradient(px, py, 0, px, py, s.size);
        var col = light ? (s.teal ? "20,91,99" : "90,104,110") : (s.teal ? "99,197,206" : "170,185,190");
        g.addColorStop(0, "rgba(" + col + "," + alpha + ")");
        g.addColorStop(1, "rgba(" + col + ",0)");
        sctx.fillStyle = g;
        sctx.beginPath(); sctx.arc(px, py, s.size, 0, 6.283); sctx.fill();
      });
    }

    // The hole itself: size, glow and a low, uneven tremble. Returns its radius in pixels.
    function drawHole(t, power, scale, shake) {
      var amount = SHAKE * (shake || 1);
      var shx = (Math.sin(t * 0.083) + 0.6 * Math.sin(t * 0.051 + 1.3)) / 1.6 * amount * power;
      var shy = (Math.sin(t * 0.071 + 2.1) + 0.6 * Math.sin(t * 0.047)) / 1.6 * amount * power;
      dot.style.transform = "translate(" + shx.toFixed(2) + "px," + shy.toFixed(2) + "px) scale(" + scale.toFixed(3) + ")";
      dot.style.boxShadow = "0 0 " + (5 + 4 * power) + "px " + (1 + power) + "px rgba(155,224,230," + (0.45 + 0.4 * power) + "), 0 0 " + (16 * power) + "px " + (5 * power) + "px rgba(99,197,206," + (0.45 * power) + ")";
      var e = egg.getBoundingClientRect(), d = dot.getBoundingClientRect();
      var x = d.left + d.width / 2 - e.left - FX_W / 2, y = d.top + d.height / 2 - e.top - FX_H / 2;
      smokeCanvas.style.left = ringCanvas.style.left = x + "px";
      smokeCanvas.style.top = ringCanvas.style.top = y + "px";
      return d.width / 2;
    }

    function place(u, x, y, extra, opacity) {
      u.span.style.transform = "translate(" + (x - u.hx).toFixed(1) + "px," + (y - u.hy).toFixed(1) + "px) " + extra;
      u.span.style.opacity = opacity;
    }
    // Stretched along its path toward the hole.
    function stretch(u, amount) {
      var deg = (Math.atan2(-u.hy, -u.hx) * 180 / Math.PI).toFixed(1);
      return "rotate(" + deg + "deg) scaleX(" + (1 + amount).toFixed(2) + ") scaleY(" + (1 - amount * 0.35).toFixed(2) + ") rotate(" + (-deg) + "deg) ";
    }

    var busy = false;
    dot.addEventListener("click", function () {
      if (busy) return;
      if (reduceMotion) { dot.classList.add("is-awake"); setTimeout(function () { dot.classList.remove("is-awake"); }, 900); return; }
      busy = true;

      var d = dot.getBoundingClientRect(), cx = d.left + d.width / 2, cy = d.top + d.height / 2;
      var units = letters.map(function (span) {
        var r = span.getBoundingClientRect();
        var hx = r.left + r.width / 2 - cx, hy = r.top + r.height / 2 - cy;
        return { span: span, hx: hx, hy: hy, dist: Math.hypot(hx, hy) };
      });
      var far = Math.max.apply(null, units.map(function (u) { return u.dist; }));
      units.forEach(function (u) {
        var k = u.dist / far;                             // 0 next to the hole, 1 at the far ends
        u.inAt = k * (PULL - TRAVEL);                     // nearest go in first
        u.outAt = k * SPREAD;                             // and are thrown out first
        u.curl = (u.hx < 0 ? 1 : -1) * range(0.6, 1.2);   // a short curl round the rim as it goes in
        u.arc = range(6, 18);                             // how high it's lobbed on the way out
        u.spin = (Math.random() < 0.5 ? -1 : 1) * range(160, 420);   // degrees it tumbles in the air
      });
      var wisps = [];
      for (var i = 0; i < 90; i++) wisps.push(newWisp(true));
      var holdEnd = PULL + HOLD, blast = holdEnd + COLLAPSE + STILL, total = blast + SPREAD + FLY + 250;
      egg.classList.add("is-swallowing");
      var start = null, last = null;

      function frame(now) {
        if (start === null) start = last = now;
        var t = now - start, dt = Math.min(50, now - last);
        last = now;
        var eaten = 0;

        units.forEach(function (u) {
          if (t < blast) {
            // Falling in: straight along the line, speeding up, then curling and shrinking into the hole.
            var pi = clamp((t - u.inAt) / TRAVEL), p = easeIn(pi);
            if (pi >= 1) eaten++;
            var r = mix(u.dist, 0, p), a = Math.atan2(u.hy, u.hx) + u.curl * Math.pow(p, 4);
            var size = Math.max(0.001, 1 - smooth(clamp((p - 0.55) / 0.45)));
            place(u, r * Math.cos(a), r * Math.sin(a) * mix(1, 0.6, p), stretch(u, Math.sin(Math.PI * pi) * 0.9) + "scale(" + size.toFixed(3) + ")", pi >= 1 ? 0 : 1);
          } else {
            // Thrown out: launched fast, lobbed in an arc, tumbling, overshooting home a touch, then landing.
            var q = clamp((t - blast - u.outAt) / FLY);
            if (q <= 0) { place(u, 0, 0, "scale(0.001)", 0); return; }
            var f = clamp(q / 0.72), e = q < 0.72 ? easeOut(f) * 1.1 : 1.1 - 0.1 * smooth((q - 0.72) / 0.28);
            var land = q > 0.72 ? Math.sin(Math.PI * clamp((q - 0.72) / 0.28)) : 0;   // a small squash on landing
            var grow = smooth(clamp(q / 0.25));
            place(u, u.hx * e, u.hy * e - u.arc * Math.sin(Math.PI * f),
              "rotate(" + (u.spin * (1 - easeOut(f))).toFixed(1) + "deg) scale(" + Math.max(0.001, grow * (1 + 0.15 * land)).toFixed(3) + "," + Math.max(0.001, grow * (1 - 0.2 * land)).toFixed(3) + ")", 1);
          }
        });

        // The hole: fattens as it eats, throbs, caves in to a point, then bursts back to its small self.
        var base = 1 + 0.6 * smooth(clamp(t / 500)) + GROW * (t < holdEnd ? eaten / units.length : 1);
        var scale, power, shake = 1, push = 0;
        if (t < holdEnd) {
          scale = base + (t > PULL ? 0.12 * Math.sin((t - PULL) / HOLD * Math.PI * 3) : 0);
          power = t < 600 ? smooth(t / 600) : 1;
        } else if (t < blast) {
          var b = easeIn(clamp((t - holdEnd) / COLLAPSE));
          scale = mix(base, TINY, b); power = mix(1, 0.35, b); shake = 1 + 2.5 * b;
        } else {
          var k = t - blast;
          var pop = k < 90 ? easeOut(k / 90) : 1;
          scale = mix(TINY, base + 0.5, pop) + (1 - (base + 0.5)) * easeOut(clamp((k - 90) / 1300));
          power = mix(0.35, 1.8, pop) * (1 - smooth(clamp((k - 90) / 1500)));
          shake = 1 + 5 * Math.max(0, 1 - k / 420);
          push = Math.max(0, 1 - k / 650);
        }
        var holeR = drawHole(t, Math.min(power, 1), scale, shake);
        // the burst brightens the rim for a moment, without growing the glow's reach
        var flash = Math.min(1, Math.max(0, power - 1));
        dot.style.borderColor = flash > 0 ? "rgb(" + Math.round(mix(99, 230, flash)) + "," + Math.round(mix(197, 250, flash)) + "," + Math.round(mix(206, 252, flash)) + ")" : "";
        drawSmoke(wisps, Math.min(1, power), holeR, dt, push);

        // Two quick rings of light from the burst.
        rctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        rctx.clearRect(0, 0, FX_W, FX_H);
        [0, 130].forEach(function (lag, j) {
          var rt = (t - blast - lag) / 450;
          if (rt <= 0 || rt >= 1) return;
          var rr = mix(holeR, j ? 95 : 75, easeOut(rt));
          rctx.strokeStyle = (theme() === "light" ? "rgba(20,91,99," : "rgba(155,224,230,") + ((j ? 0.45 : 0.85) * (1 - rt)).toFixed(3) + ")";
          rctx.lineWidth = mix(j ? 2 : 3.5, 0.4, rt);
          rctx.shadowColor = "rgba(99,197,206,0.9)"; rctx.shadowBlur = 10;
          rctx.beginPath(); rctx.ellipse(FX_W / 2, FX_H / 2, rr, rr * 0.45, 0, 0, 6.283); rctx.stroke();
        });

        if (t < total) { requestAnimationFrame(frame); return; }
        letters.forEach(function (span) { span.style.transform = span.style.opacity = ""; });
        dot.style.transform = dot.style.boxShadow = dot.style.borderColor = "";
        sctx.clearRect(0, 0, smokeCanvas.width, smokeCanvas.height);
        rctx.clearRect(0, 0, ringCanvas.width, ringCanvas.height);
        egg.classList.remove("is-swallowing");
        busy = false;
      }
      requestAnimationFrame(frame);
    });
  }

  // ----- A short contact line at the end of every page except Contact itself.
  var mainEl = document.querySelector("main");
  if (mainEl && currentPage !== "contact" && currentPage !== "404") {
    var note = el("p", "contact-note");
    note.appendChild(document.createTextNode("Like my work? "));
    var go = el("a", null, "Get in touch");
    go.href = "contact.html";
    note.appendChild(go);
    mainEl.appendChild(note);
  }

  // ----- Keep the render showing on the tile that was just clicked.
  // Browsers only work out what's under the cursor after it moves, so a freshly loaded page
  // would show line art under a still cursor. We remember the click and show the render
  // until the cursor moves; from then on normal hovering takes over.
  var KEY = "tile-clicked";
  if (rail) {
    rail.addEventListener("click", function (event) {
      var tile = event.target.closest("a.tile");
      if (tile && event.detail > 0) {               // a mouse click, not the keyboard
        try { sessionStorage.setItem(KEY, tile.getAttribute("href")); } catch (e) {}
      }
    });
    var clicked = null;
    try { clicked = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); } catch (e) {}
    var current = rail.querySelector(".tile[aria-current]");
    if (clicked && current && current.getAttribute("href") === clicked) {
      current.classList.add("is-hovered");
      var release = function () {
        current.classList.remove("is-hovered");
        document.removeEventListener("pointermove", release);
      };
      document.addEventListener("pointermove", release);
    }
  }

  // ----- Keep the rail where it was between pages.
  // The rail scrolls on its own, and each page load would start it from the top again. Its scroll
  // position is saved as a page is left and put back on the next page, for this visit only.
  // On the first page of a visit, the current page's tile is scrolled into view instead.
  var railBox = rail ? rail.closest(".rail") : null;
  if (railBox) {
    var RAIL_KEY = "rail-scroll";
    var saved = null;
    try { saved = sessionStorage.getItem(RAIL_KEY); } catch (e) {}
    if (saved !== null) {
      railBox.scrollTop = Number(saved);
    } else {
      var here = rail.querySelector(".tile[aria-current]");
      if (here) {
        var box = railBox.getBoundingClientRect(), tileBox = here.getBoundingClientRect();
        if (tileBox.bottom > box.bottom) railBox.scrollTop += tileBox.bottom - box.bottom + 24;
      }
    }
    window.addEventListener("pagehide", function () {
      try { sessionStorage.setItem(RAIL_KEY, String(railBox.scrollTop)); } catch (e) {}
    });
  }

  // ----- Keyboard scrolling in the fixed frame.
  // On larger screens only the content area scrolls, so the arrow keys, Page Down and Space
  // need it focused. Focusing it quietly on load does that without moving anything.
  var content = document.querySelector("main");
  if (content) {
    content.setAttribute("tabindex", "-1");
    try { content.focus({ preventScroll: true }); } catch (e) {}
  }

  // ----- Back to top.
  // A small arrow button in the bottom right corner of the content, on every page that scrolls. It appears
  // after about one screen of reading (sooner on short pages) and steps aside for a video's controls.
  // On larger screens the content area scrolls, on phones the whole page does, so it looks up which one it is.
  if (content) {
    var toTop = el("button", "to-top");
    toTop.type = "button";
    toTop.title = "Back to top";
    toTop.setAttribute("aria-label", "Back to top");
    toTop.innerHTML = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 16.5V4M4.8 9.2L10 4l5.2 5.2"/></svg>';
    content.parentNode.insertBefore(toTop, content.nextSibling);

    var ownScroll = function () { return /auto|scroll/.test(getComputedStyle(content).overflowY); };
    var overControls = function () {
      var b = toTop.getBoundingClientRect();
      return Array.prototype.some.call(content.querySelectorAll("video[controls]"), function (v) {
        var r = v.getBoundingClientRect();
        return r.right > b.left && r.left < b.right && r.bottom > b.top && r.bottom - 56 < b.bottom;
      });
    };
    var placeToTop = function () {
      waiting = false;
      var own = ownScroll();
      var box = own ? content : document.scrollingElement || root;
      var room = box.scrollHeight - box.clientHeight;          // how far this page can scroll
      var enough = room > 200 && box.scrollTop > Math.min(box.clientHeight, room / 2);
      // When the whole page scrolls, the button rides up with the end of the content, clear of the footer.
      var lift = own ? 0 : Math.max(0, Math.round(window.innerHeight - content.getBoundingClientRect().bottom));
      toTop.style.setProperty("--lift", lift + "px");
      toTop.classList.toggle("is-shown", enough && !overControls());
    };
    var waiting = false;
    var soon = function () { if (!waiting) { waiting = true; requestAnimationFrame(placeToTop); } };
    content.addEventListener("scroll", soon, { passive: true });
    window.addEventListener("scroll", soon, { passive: true });
    window.addEventListener("resize", soon);
    window.addEventListener("load", soon);
    soon();

    toTop.addEventListener("click", function () {
      var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      // The button is about to disappear, so the focus goes back to the content and the arrow keys keep working.
      try { content.focus({ preventScroll: true }); } catch (e) {}
      (ownScroll() ? content : window).scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
    });
  }

  // ----- Video posters: click to play in place.
  // Opened from disk, YouTube refuses to play inside the page, so the link opens YouTube instead.
  var videoLinks = document.querySelectorAll("a[data-youtube]");
  Array.prototype.forEach.call(videoLinks, function (link) {
    var id = link.getAttribute("data-youtube");
    var poster = link.querySelector("img");

    // YouTube sends a tiny grey placeholder when the large poster doesn't exist. Fall back to the standard one.
    function checkPoster() {
      if (poster.naturalWidth > 0 && poster.naturalWidth <= 120) {
        poster.src = "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg";
      }
    }
    if (poster) {
      if (poster.complete) checkPoster();
      poster.addEventListener("load", checkPoster);
    }

    if (location.protocol === "file:") return;

    link.addEventListener("click", function (event) {
      event.preventDefault();
      var frame = document.createElement("iframe");
      frame.src = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&rel=0";
      frame.title = link.getAttribute("data-title") || "Video";
      frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      frame.allowFullscreen = true;
      link.parentNode.replaceChild(frame, link);
    });
  });

  // A divider to drag between two images. The slider underneath does the work, so it also moves with the
  // arrow keys and is read out by screen readers.
  Array.prototype.forEach.call(document.querySelectorAll(".compare-slider"), function (fig) {
    var input = fig.querySelector("input[type=range]");
    if (!input) return;
    function set() { fig.style.setProperty("--pos", input.value + "%"); }
    input.addEventListener("input", set);
    set();
  });

  // A tile's line art beside its render on a page · swapped in as SVG so it takes the theme's line colour.
  if (location.protocol !== "file:") {
    Array.prototype.forEach.call(document.querySelectorAll(".tile-pair img.pair-line"), function (img) {
      inlineSvg(img).then(function (svg) { if (svg) svg.setAttribute("class", "tile-line pair-line"); });
    });
  }

  // A tile's line art shown on a page. It draws in when it scrolls into view. Hovering it (or tapping it
  // on a touch screen) fades the render in underneath while the lines draw again over it, to show that
  // they land exactly on the shapes.
  Array.prototype.forEach.call(document.querySelectorAll(".line-demo"), function (fig) {
    var img = fig.querySelector("img.demo-line");
    if (!img) return;
    var still = reduceMotion || location.protocol === "file:";
    function on() {
      fig.classList.add("is-on");
      var svg = fig.querySelector("svg");
      if (svg && !still) draw(svg, REDRAW_TIME);
    }
    function off() { fig.classList.remove("is-on"); }
    fig.addEventListener("mouseenter", on);
    fig.addEventListener("mouseleave", off);
    fig.addEventListener("focus", on);
    fig.addEventListener("blur", off);
    if (window.matchMedia && window.matchMedia("(hover: none)").matches) {
      fig.addEventListener("click", function () { if (fig.classList.contains("is-on")) off(); else on(); });
    }
    if (still) return;
    img.style.visibility = "hidden";
    inlineSvg(img).then(function (svg) {
      if (!svg) return;
      svg.style.visibility = "hidden";
      if (!("IntersectionObserver" in window)) { svg.style.visibility = ""; return; }
      var seen = new IntersectionObserver(function (entries) {
        if (!entries[0].isIntersecting) return;
        seen.disconnect();
        svg.style.visibility = "";
        draw(svg, DRAW_TIME);
      }, { threshold: 0.5 });
      seen.observe(fig);
    }).catch(function () { img.style.visibility = ""; });
  });

  // ----- Open large.
  // Every picture in a page's figures opens large in a viewer over the window, at its real size or as big as
  // fits. Arrow keys move between them; Escape, the close button or a click beside it closes it. Clicking an
  // open picture that has more detail to show switches between fitting the window and full size.
  // Nothing to do for a new picture. If there's a bigger file, name it and its width on the image:
  // data-large="images/name-full.webp" data-large-width="2560". A clip opens large if it has data-large.
  // Pictures that already show at about their real size stay as they are.
  var openable = [];                                     // { item, opener, link } in page order
  var viewer = null, stage = null, shown = null;

  function fileWidth(item) { return Number(item.getAttribute("data-large-width") || item.getAttribute("width")) || 0; }
  function hasMore(entry) {
    return entry.item.tagName === "VIDEO" || !!entry.link || fileWidth(entry.item) > entry.item.clientWidth * 1.15;
  }
  // The text under the large version: the clip's name, or the picture's label and caption from the page.
  function captionOf(item) {
    if (item.tagName === "VIDEO") return item.getAttribute("aria-label") || "";
    var figure = item.closest("figure"), parts = [];
    [".result-label", "figcaption"].forEach(function (s) {
      var node = figure && figure.querySelector(s);
      if (node) parts.push(node.textContent.replace(/\s+/g, " ").trim());
    });
    return parts.join(" · ");
  }

  function viewerButton(name, label, path) {
    var b = el("button", "viewer-button " + name);
    b.type = "button";
    b.setAttribute("aria-label", label);
    b.innerHTML = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>';
    viewer.appendChild(b);
    return b;
  }
  function buildViewer() {
    viewer = el("dialog", "viewer");
    viewerButton("viewer-prev", "Previous", "M12.5 4L6.5 10l6 6").addEventListener("click", function () { step(-1); });
    viewerButton("viewer-next", "Next", "M7.5 4l6 6-6 6").addEventListener("click", function () { step(1); });
    viewerButton("viewer-close", "Close", "M4 4L16 16M16 4L4 16").autofocus = true;
    stage = el("div", "viewer-stage");
    viewer.appendChild(stage);
    viewer._caption = el("p", "viewer-caption");
    viewer.appendChild(viewer._caption);
    document.body.appendChild(viewer);
    viewer.addEventListener("click", function (event) {
      if (event.target.tagName === "IMG") zoom(event);
      else if (!event.target.closest(".viewer-media, .viewer-caption, .viewer-prev, .viewer-next")) viewer.close();
    });
    viewer.addEventListener("keydown", function (event) {
      if (event.target.tagName === "VIDEO" || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); step(event.key === "ArrowLeft" ? -1 : 1); }
    });
    viewer.addEventListener("close", function () {
      stage.textContent = "";                            // also stops the large clip
      root.classList.remove("viewer-open");
      var back = shown && (shown.link || shown.opener);
      shown = null;
      if (back) { try { back.focus({ preventScroll: true }); } catch (e) {} }
      resumeClips();
    });
  }

  // How wide the open picture is at full size. Dense screens show the same detail in half the space.
  function fullWidth(large) { return large._width / (window.devicePixelRatio >= 2 ? 2 : 1); }
  function checkZoom() {
    var large = stage && stage.querySelector("img");
    if (!large) return;
    stage.style.setProperty("--full", fullWidth(large) + "px");
    if (!stage.classList.contains("is-full")) large.classList.toggle("can-zoom", fullWidth(large) > large.clientWidth * 1.1);
  }
  function zoom(event) {
    var large = event.target;
    if (stage.classList.contains("is-full")) { stage.classList.remove("is-full"); checkZoom(); return; }
    if (!large.classList.contains("can-zoom")) return;
    var box = large.getBoundingClientRect();
    var x = (event.clientX - box.left) / box.width, y = (event.clientY - box.top) / box.height;
    stage.classList.add("is-full");
    stage.scrollLeft = x * large.offsetWidth - stage.clientWidth / 2;       // keep the clicked spot in view
    stage.scrollTop = y * large.offsetHeight - stage.clientHeight / 2;
  }

  function show(entry) {
    var item = entry.item, clip = item.tagName === "VIDEO";
    var name = item.getAttribute("aria-label") || item.getAttribute("alt") || "";
    var w = Number(item.getAttribute("width")) || 1600, h = Number(item.getAttribute("height")) || 900;
    var large = el(clip ? "video" : "img", "viewer-media");
    function size(width) { large._width = width; large.style.setProperty("--w", width + "px"); }
    large.style.setProperty("--shape", w / h);
    size(clip ? w : fileWidth(item) || w);
    if (clip) {
      large.muted = large.loop = large.controls = large.playsInline = true;
      large.autoplay = !reduceMotion;
      large.poster = item.poster;
      large.setAttribute("aria-label", name);
      Array.prototype.forEach.call(item.querySelectorAll("source"), function (s) { large.appendChild(s.cloneNode()); });
    } else {
      var small = item.currentSrc || item.src;
      large.alt = name;
      large.style.backgroundImage = 'url("' + small + '")';                 // the page's copy, until the big file is in
      large.addEventListener("load", function () {
        large.style.backgroundImage = "";
        if (large.naturalWidth) size(large.naturalWidth);
        checkZoom();
      });
      large.addEventListener("error", function () { if (large.src !== small) large.src = small; });
      large.src = entry.link ? entry.link.href : item.getAttribute("data-large") || small;
    }
    shown = entry;
    stage.classList.remove("is-full");
    stage.textContent = "";
    stage.appendChild(large);
    viewer._caption.textContent = captionOf(item);
    viewer._caption.hidden = !viewer._caption.textContent;
    viewer.setAttribute("aria-label", name);
    checkZoom();
  }
  function step(by) {
    var list = openable.filter(hasMore), i = list.indexOf(shown);
    if (list.length > 1) show(list[(i + by + list.length) % list.length]);
  }
  function openLarge(entry) {
    if (!viewer) buildViewer();
    viewer.classList.toggle("is-single", openable.filter(hasMore).length < 2);
    holdClips();                                         // nothing behind it needs to keep playing
    root.classList.add("viewer-open");
    viewer.showModal();
    show(entry);
  }

  if (window.HTMLDialogElement && HTMLDialogElement.prototype.showModal) {
    var OPEN_ICON = '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5h4.5V8M16.5 3.5L11.5 8.5M8 16.5H3.5V12M3.5 16.5l5-5"/></svg>';
    // Left alone: pictures where a click or a hover already does something, and tiles.
    var LEAVE = ".compare-slider, .line-demo, .tile-pair, .on-theme, .video-link";
    Array.prototype.forEach.call(document.querySelectorAll("main figure img[width], main video[data-large]"), function (item) {
      if (item.closest(LEAVE)) return;
      var entry = { item: item, opener: null, link: null }, link = item.closest("a");
      if (link) {                                        // already linked to its big file: open that here instead
        if (!/\.(webp|png|jpe?g)$/i.test(link.pathname)) return;
        entry.link = link;
        link.classList.add("can-open");
        link.insertAdjacentHTML("beforeend", '<span class="open-large">' + OPEN_ICON + "</span>");
        link.addEventListener("click", function (event) {
          if (event.ctrlKey || event.metaKey || event.shiftKey) return;     // a new tab, as asked
          event.preventDefault();
          openLarge(entry);
        });
      } else {
        var wrap = el("span", "can-open");
        item.parentNode.insertBefore(wrap, item);
        wrap.appendChild(item);
        entry.opener = el("button", "open-large");
        entry.opener.type = "button";
        entry.opener.innerHTML = OPEN_ICON;
        entry.opener.setAttribute("aria-label", item.tagName === "VIDEO" ? "Open large: " + item.getAttribute("aria-label") : "Open this picture large");
        entry.opener.addEventListener("click", function () { openLarge(entry); });
        wrap.appendChild(entry.opener);
      }
      openable.push(entry);
    });
    var checkOpenable = function () {
      openable.forEach(function (entry) { if (entry.opener) entry.opener.hidden = !hasMore(entry); });
      checkZoom();
    };
    checkOpenable();
    window.addEventListener("load", checkOpenable);
    window.addEventListener("resize", checkOpenable);
  }

  // ----- Clips.
  // Screen recordings on a page play silently on a loop. Each one is only fetched when it comes within about
  // a screen of view, plays while it's near, and pauses when it's well away, so a page with many clips opens
  // fast. A video the visitor has paused stays paused. Without JavaScript they simply all play.
  // With reduced motion asked for, they stay on their still frame.
  var clips = Array.prototype.slice.call(document.querySelectorAll("video[autoplay]"));
  // Stop a clip that has already started fetching, and leave its still frame up.
  function park(video) {
    video.removeAttribute("autoplay");
    if (video.hasAttribute("poster") && !video.controls) video.preload = "none";
    video.load();
  }
  // While something is open large, the clips behind it wait.
  function holdClips() {
    clips.forEach(function (v) { if (!v.paused) { v._held = true; v.pause(); } });
  }
  function resumeClips() {
    if (playClip) clips.forEach(function (v) { if (v._close && v.paused) playClip(v); });
  }
  var playClip = null;
  if (reduceMotion) {
    clips.forEach(park);
  } else if (clips.length && "IntersectionObserver" in window) {
    playClip = function (video) {
      if (video._stopped || (viewer && viewer.open)) return;   // the visitor paused it, or something is open large
      video._held = false;
      var started = video.play();
      if (started && started.catch) started.catch(function (error) {
        // The browser doesn't let videos start by themselves (a setting, or battery saving): offer the controls.
        if (error && error.name === "NotAllowedError" && !video.closest(".can-open")) video.controls = true;
      });
    };
    clips.forEach(function (video) {
      var box = video.getBoundingClientRect();
      if (box.top > window.innerHeight * 2 || box.bottom < -window.innerHeight) {
        park(video);
        video.preload = "none";
      } else video.removeAttribute("autoplay");
      // A pause that isn't ours is the visitor's, unless the browser paused it with the tab in the background.
      video.addEventListener("pause", function () {
        if (video.paused && !video._held && !video.ended && !document.hidden) video._stopped = true;
      });
      video.addEventListener("play", function () { video._stopped = false; });
    });

    // The distances are measured from whatever scrolls: the content area on larger screens, else the page.
    var watchers = [], watching = null;
    var watchClips = function () {
      var own = !!content && /auto|scroll/.test(getComputedStyle(content).overflowY);
      if (own === watching) return;
      watching = own;
      watchers.forEach(function (w) { w.disconnect(); });
      var near = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) e.target.preload = "auto"; });
      }, { root: own ? content : null, rootMargin: "100% 0px" });
      var close = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          var video = e.target;
          video._close = e.isIntersecting;
          if (video._close) playClip(video);
          else if (!video.paused) { video._held = true; video.pause(); }
        });
      }, { root: own ? content : null, rootMargin: "25% 0px" });
      watchers = [near, close];
      clips.forEach(function (video) { near.observe(video); close.observe(video); });
    };
    watchClips();
    window.addEventListener("resize", watchClips);
    // Coming back to the tab: carry on with any clip the browser paused meanwhile.
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) resumeClips();
    });
  }
})();
