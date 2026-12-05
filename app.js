(function () {
  "use strict";
  var C = window.CATALOG, T = window.THREE;
  var $ = function (id) { return document.getElementById(id); };
  var LANGS = ["uz", "ru", "en"];
  var lang = 0;
  try { lang = Math.max(0, LANGS.indexOf(localStorage.getItem("vl-lang"))); } catch (e) {}

  var canvas = $("scene"), renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: "high-performance" });
  } catch (e) {
    $("error").textContent = C ? C.ui.error[lang] : "3D error";
    $("error").hidden = false;
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.localClippingEnabled = true;

  var scene = new T.Scene();
  scene.background = new T.Color(0x0f172a);
  var camera = new T.PerspectiveCamera(45, 1, 0.1, 100);
  scene.add(new T.HemisphereLight(0xffffff, 0x334155, 0.9));
  var sun = new T.DirectionalLight(0xffffff, 0.7);
  sun.position.set(4, 8, 5);
  scene.add(sun);
  scene.add(new T.GridHelper(12, 12, 0x475569, 0x1e293b));

  // ---------- Materiallar (bir marta yaratiladi) ----------
  var plane = new T.Plane(new T.Vector3(0, -1, 0), 100);
  function mat(color, extra) {
    var o = { color: color, roughness: 0.5, metalness: 0.1 };
    for (var k in extra) o[k] = extra[k];
    return new T.MeshStandardMaterial(o);
  }
  var clip = { side: T.DoubleSide, clippingPlanes: [plane] };
  var mainMat = mat(0x3b82f6, clip);
  var glassMat = mat(0xbfdbfe, { transparent: true, opacity: 0.25, depthWrite: false, side: T.DoubleSide, clippingPlanes: [plane] });
  var liquidMat = mat(0x3b82f6, { transparent: true, opacity: 0.6, clippingPlanes: [plane] });
  var redMat = mat(0xef4444, clip), darkMat = mat(0x1f2937, clip), whiteMat = mat(0xf8fafc, clip);
  var steel = mat(0x94a3b8, { metalness: 0.5 }), wood = mat(0xd6a45c), yellow = mat(0xfacc15);
  var plastic = mat(0x67e8f9, { transparent: true, opacity: 0.6, side: T.DoubleSide });
  var toolGlass = mat(0xbfdbfe, { transparent: true, opacity: 0.35, depthWrite: false, side: T.DoubleSide });
  var flameMat = new T.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.85 });
  var hot = new T.Color(0xff3b30);

  // ---------- Yordamchi shakllar ----------
  function add(parent, geo, material, x, y, z) {
    var m = new T.Mesh(geo, material);
    m.position.set(x || 0, y || 0, z || 0);
    parent.add(m);
    return m;
  }
  function box(w, h, d) { return new T.BoxGeometry(w, h, d); }
  function cyl(top, bottom, h, seg, open) { return new T.CylinderGeometry(top, bottom, h, seg || 32, 1, !!open); }
  function ball(r) { return new T.SphereGeometry(r, 24, 16); }
  function lathe(points) {
    return new T.LatheGeometry(points.map(function (p) { return new T.Vector2(p[0], p[1]); }), 40);
  }
  function rod(parent, a, b, r, material) {
    var from = new T.Vector3(a[0], a[1], a[2]), dir = new T.Vector3(b[0], b[1], b[2]).sub(from);
    var m = add(parent, cyl(r, r, dir.length(), 10), material);
    m.position.copy(from).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
    return m;
  }

  // ---------- Asosiy modellar ----------
  var model = new T.Group();
  scene.add(model);
  var bubbles = [], atoms = [], height = 2;
  var bubbleGeo = ball(0.05); // umumiy geometriya

  function vessel(type) {
    var outline, liquid;
    if (type === "flask") {
      outline = [[0, 0], [1, 0], [1, 0.1], [0.35, 1.6], [0.35, 2.3], [0.42, 2.35]];
      liquid = [[0, 0.03], [0.96, 0.03], [0.96, 0.1], [0.6, 0.95], [0, 0.95]];
    } else if (type === "tube") {
      outline = [[0, 0], [0.25, 0.08], [0.35, 0.3], [0.35, 2.4], [0.4, 2.45]];
      liquid = [[0, 0.04], [0.23, 0.11], [0.32, 0.3], [0.32, 1.3], [0, 1.3]];
    } else {
      outline = [[0, 0], [0.85, 0], [0.85, 2], [0.92, 2.05]];
      liquid = [[0, 0.03], [0.81, 0.03], [0.81, 1.2], [0, 1.2]];
    }
    add(model, lathe(liquid), liquidMat);
    add(model, lathe(outline), glassMat);
    var top = liquid[liquid.length - 1][1];
    var radius = type === "tube" ? 0.22 : 0.45;
    for (var i = 0; i < 24; i++) {
      var b = add(model, bubbleGeo, whiteMat);
      var a = i * 2.4, r = radius * Math.sqrt((i + 0.5) / 24);
      b.position.set(Math.cos(a) * r, 0.1 + (i % 8) * (top - 0.2) / 8, Math.sin(a) * r);
      b.userData.top = top - 0.05;
      b.visible = false;
      bubbles.push(b);
    }
  }

  function atom(x, y, z, r, material) {
    var m = add(model, ball(r), material, x, y, z);
    m.userData.home = m.position.clone();
    atoms.push(m);
  }

  function lattice(type) {
    var pts = [], i, x, y, z;
    for (x = -1; x <= 1; x += 2) for (y = -1; y <= 1; y += 2) for (z = -1; z <= 1; z += 2) pts.push([x, y, z]);
    for (i = 0; i < 8; i++) for (var j = i + 1; j < 8; j++) {
      var d = Math.abs(pts[i][0] - pts[j][0]) + Math.abs(pts[i][1] - pts[j][1]) + Math.abs(pts[i][2] - pts[j][2]);
      if (d === 2) rod(model, [pts[i][0], pts[i][1] + 1.3, pts[i][2]], [pts[j][0], pts[j][1] + 1.3, pts[j][2]], 0.03, steel);
    }
    if (type === "iron") pts.push([0, 0, 0]);
    else pts.push([1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]);
    pts.forEach(function (p) { atom(p[0], p[1] + 1.3, p[2], 0.28, mainMat); });
  }

  function molecule(type) {
    var center, outer, material = whiteMat, size = 0.3;
    if (type === "water") { center = redMat; outer = [[-0.95, -0.74, 0], [0.95, -0.74, 0]]; }
    else if (type === "co2") { center = darkMat; outer = [[-1.4, 0, 0], [1.4, 0, 0]]; material = redMat; size = 0.45; }
    else { center = darkMat; outer = [[0.7, 0.7, 0.7], [-0.7, -0.7, 0.7], [-0.7, 0.7, -0.7], [0.7, -0.7, -0.7]]; }
    atom(0, 1.5, 0, 0.5, center);
    outer.forEach(function (p) {
      rod(model, [0, 1.5, 0], [p[0], p[1] + 1.5, p[2]], 0.08, mainMat);
      atom(p[0], p[1] + 1.5, p[2], size, material);
    });
  }

  function solid(type) {
    var g, y = 1;
    if (type === "cube") g = box(2, 2, 2);
    else if (type === "prism") g = cyl(1.2, 1.2, 2, 3);
    else if (type === "pyramid") g = new T.ConeGeometry(1.4, 2.2, 4), y = 1.1;
    else if (type === "cylinder") g = cyl(1, 1, 2.2), y = 1.1;
    else if (type === "cone") g = new T.ConeGeometry(1.2, 2.4, 40), y = 1.2;
    else g = ball(1.2), y = 1.2;
    add(model, g, mainMat, 0, y, 0);
  }

  function part(type) {
    if (type === "bushing") {
      add(model, lathe([[0.5, 0], [1, 0], [1, 1.8], [0.5, 1.8], [0.5, 0]]), mainMat);
    } else if (type === "shaft") {
      add(model, cyl(0.9, 0.9, 0.7), mainMat, 0, 0.35, 0);
      add(model, cyl(0.65, 0.65, 1), mainMat, 0, 1.2, 0);
      add(model, cyl(0.4, 0.4, 0.8), mainMat, 0, 2.1, 0);
    } else if (type === "flange") {
      add(model, lathe([[0.45, 0], [1.5, 0], [1.5, 0.35], [0.8, 0.35], [0.8, 1.2], [0.45, 1.2], [0.45, 0]]), mainMat);
      for (var i = 0; i < 4; i++) {
        var a = i * Math.PI / 2;
        add(model, cyl(0.16, 0.16, 0.37, 20), darkMat, Math.cos(a) * 1.15, 0.18, Math.sin(a) * 1.15);
      }
    } else {
      add(model, box(2.4, 0.4, 1.4), mainMat, 0, 0.2, 0);
      add(model, box(0.4, 1.8, 1.4), mainMat, -1, 1.3, 0);
      add(model, cyl(0.35, 0.35, 0.5), mainMat, 0.5, 0.65, 0);
    }
  }

  var builders = { vessel: vessel, lattice: lattice, molecule: molecule, solid: solid, part: part };

  function clearModel() {
    // Eski geometriyalarni xotiradan o'chiramiz
    for (var i = model.children.length - 1; i >= 0; i--) {
      var child = model.children[i];
      if (child.geometry !== bubbleGeo) child.geometry.dispose();
      model.remove(child);
    }
    bubbles.length = 0;
    atoms.length = 0;
  }

  // ---------- Asboblar (bir marta yaratiladi, keyin ko'rsatiladi/yashiriladi) ----------
  var flame = null, mercury = null;
  var toolBuilders = {
    flask: function (g) { add(g, lathe([[0, 0], [0.5, 0], [0.16, 0.8], [0.16, 1.15]]), toolGlass); },
    beaker: function (g) { add(g, lathe([[0, 0], [0.4, 0], [0.4, 0.9], [0.45, 0.93]]), toolGlass); },
    tube: function (g) {
      add(g, box(1.1, 0.15, 0.4), wood, 0, 0.08, 0);
      for (var i = -1; i <= 1; i++) add(g, cyl(0.11, 0.11, 1.1, 16, true), toolGlass, i * 0.32, 0.7, 0);
    },
    burner: function (g) {
      add(g, cyl(0.25, 0.45, 0.5), steel, 0, 0.25, 0);
      add(g, cyl(0.08, 0.08, 0.2), darkMat, 0, 0.6, 0);
      flame = add(g, new T.ConeGeometry(0.16, 0.6, 16), flameMat, 0, 1, 0);
    },
    thermometer: function (g) {
      add(g, cyl(0.1, 0.1, 2, 16), toolGlass, 0, 1.2, 0);
      add(g, ball(0.17), redMat, 0, 0.2, 0);
      mercury = add(g, cyl(0.05, 0.05, 1, 10), redMat);
    },
    stand: function (g) {
      add(g, box(1, 0.12, 0.7), darkMat, 0, 0.06, 0);
      add(g, cyl(0.05, 0.05, 2.8, 10), steel, -0.35, 1.4, 0);
      add(g, box(0.8, 0.08, 0.08), steel, 0.05, 2.1, 0);
    },
    ruler: function (g) {
      add(g, box(2.4, 0.06, 0.35), yellow, 0, 0.04, 0);
      for (var i = 0; i <= 10; i++) add(g, box(0.025, 0.02, i % 5 ? 0.1 : 0.18), darkMat, -1.1 + i * 0.22, 0.08, -0.1);
    },
    compass: function (g) {
      rod(g, [0, 1.6, 0], [-0.5, 0, 0], 0.05, steel);
      rod(g, [0, 1.6, 0], [0.5, 0, 0], 0.05, steel);
      add(g, ball(0.12), darkMat, 0, 1.6, 0);
    },
    protractor: function (g) {
      add(g, new T.RingGeometry(0.55, 0.9, 32, 1, 0, Math.PI), plastic, 0, 0.1, 0);
      add(g, box(1.8, 0.1, 0.05), plastic, 0, 0.06, 0);
    },
    triangle: function (g) {
      rod(g, [-0.6, 0.05, 0.6], [0.8, 0.05, 0.6], 0.06, plastic);
      rod(g, [-0.6, 0.05, 0.6], [-0.6, 0.05, -0.8], 0.06, plastic);
      rod(g, [-0.6, 0.05, -0.8], [0.8, 0.05, 0.6], 0.06, plastic);
    },
    pencil: function (g) {
      rod(g, [-0.7, 0.1, 0], [0.6, 0.1, 0], 0.09, yellow);
      var tip = add(g, new T.ConeGeometry(0.09, 0.3, 12), wood, 0.75, 0.1, 0);
      tip.rotation.z = -Math.PI / 2;
    },
    board: function (g) {
      add(g, box(1.8, 1.4, 0.08), wood, 0, 0.8, 0);
      add(g, box(1.5, 1.1, 0.02), whiteMat, 0, 0.8, 0.06);
    }
  };
  // Har bir asbobning o'z joyi bor, ustma-ust tushmaydi
  var toolIds = Object.keys(C.tools), toolObjects = {}, active = {};
  function showTool(id, on) {
    active[id] = on;
    if (on && !toolObjects[id]) {
      var g = new T.Group();
      toolBuilders[id](g);
      var a = toolIds.indexOf(id) / toolIds.length * Math.PI * 2;
      g.position.set(Math.cos(a) * 3.8, 0, Math.sin(a) * 3.8);
      scene.add(g);
      toolObjects[id] = g;
    }
    if (toolObjects[id]) toolObjects[id].visible = on;
  }

  // ---------- Holat va interfeys ----------
  var subjectIndex = 0, topicIndex = 0, shapeId = "", spinning = false, dirty = true;
  var metalColors = { iron: "#8b929c", copper: "#c8743a", aluminium: "#c9d1d9" };
  var inputs = ["color", "scale", "angle", "cut", "temp", "conc"];
  var temp = 25;

  function topic() { return C.subjects[subjectIndex].topics[topicIndex]; }

  function apply() {
    var s = +$("scale").value / 100, cut = +$("cut").value, conc = +$("conc").value / 100;
    temp = +$("temp").value;
    model.scale.setScalar(s);
    model.rotation.y = +$("angle").value * Math.PI / 180;
    plane.constant = cut ? height * s * (1 - cut / 100) : 100;
    mainMat.color.set($("color").value);
    liquidMat.color.set($("color").value);
    if (temp > 60) liquidMat.color.lerp(hot, (temp - 60) / 100);
    liquidMat.opacity = 0.15 + conc * 0.8;
    $("scaleOut").textContent = $("scale").value + "%";
    $("angleOut").textContent = $("angle").value + "°";
    $("cutOut").textContent = cut + "%";
    $("tempOut").textContent = temp + " °C";
    $("concOut").textContent = $("conc").value + "%";
    for (var i = 0; i < bubbles.length; i++) bubbles[i].visible = temp >= 60 && i < (temp - 55) / 2;
    dirty = true;
  }

  // Asboblar holatini harorat bo'yicha yangilash
  function updateHeat() {
    if (flame) flame.scale.setScalar(0.4 + temp / 100);
    if (mercury) {
      var h = 0.2 + temp / 100 * 1.6;
      mercury.scale.y = h;
      mercury.position.y = 0.2 + h / 2;
    }
  }

  function buildModel() {
    clearModel();
    builders[topic().kind](shapeId);
    model.scale.setScalar(1);
    model.rotation.y = 0;
    model.updateMatrixWorld(true);
    height = new T.Box3().setFromObject(model).max.y;
    if (metalColors[shapeId]) $("color").value = metalColors[shapeId];
    apply();
  }

  function option(select, value, text) {
    var o = document.createElement("option");
    o.value = value;
    o.textContent = text;
    select.appendChild(o);
  }

  function renderUI() {
    document.documentElement.lang = LANGS[lang];
    document.querySelectorAll("[data-i18n]").forEach(function (el) { el.textContent = C.ui[el.dataset.i18n][lang]; });
    document.querySelectorAll("[data-lang]").forEach(function (el) { el.classList.toggle("on", el.dataset.lang === LANGS[lang]); });
    $("subject").textContent = "";
    $("topic").textContent = "";
    $("shape").textContent = "";
    $("tools").textContent = "";
    C.subjects.forEach(function (s, i) { option($("subject"), i, s.name[lang]); });
    C.subjects[subjectIndex].topics.forEach(function (t, i) { option($("topic"), i, t.name[lang]); });
    topic().shapes.forEach(function (id) { option($("shape"), id, C.shapes[id][lang]); });
    $("subject").value = subjectIndex;
    $("topic").value = topicIndex;
    $("shape").value = shapeId;
    $("info").textContent = topic().info[lang];
    toolIds.forEach(function (id) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = (active[id] ? "✓ " : "+ ") + C.tools[id][lang];
      b.className = active[id] ? "on" : "";
      b.onclick = function () { showTool(id, !active[id]); updateHeat(); renderUI(); dirty = true; };
      $("tools").appendChild(b);
    });
    document.querySelectorAll(".chem").forEach(function (el) { el.hidden = C.subjects[subjectIndex].id !== "chem"; });
  }

  function resetSettings() {
    inputs.forEach(function (id) { $(id).value = $(id).defaultValue; });
    spinning = false;
    mainMat.wireframe = liquidMat.wireframe = false;
    $("spin").classList.remove("on");
    $("wire").classList.remove("on");
  }

  function selectTopic() {
    shapeId = topic().shapes[0];
    toolIds.forEach(function (id) { showTool(id, topic().tools.indexOf(id) >= 0); });
    resetSettings();
    buildModel();
    updateHeat();
    renderUI();
    setView("iso");
  }

  $("subject").onchange = function () { subjectIndex = +this.value; topicIndex = 0; selectTopic(); };
  $("topic").onchange = function () { topicIndex = +this.value; selectTopic(); };
  $("shape").onchange = function () { shapeId = this.value; buildModel(); };
  inputs.forEach(function (id) {
    $(id).addEventListener("input", function () { apply(); updateHeat(); });
  });
  $("wire").onclick = function () {
    mainMat.wireframe = liquidMat.wireframe = !mainMat.wireframe;
    this.classList.toggle("on", mainMat.wireframe);
    dirty = true;
  };
  $("spin").onclick = function () { spinning = !spinning; this.classList.toggle("on", spinning); };
  $("reset").onclick = selectTopic;
  document.querySelectorAll("[data-lang]").forEach(function (el) {
    el.onclick = function () {
      lang = LANGS.indexOf(el.dataset.lang);
      try { localStorage.setItem("vl-lang", el.dataset.lang); } catch (e) {}
      renderUI();
    };
  });

  // ---------- Kamera: faqat aylantirish va yaqinlashtirish ----------
  var cam = { theta: 0.6, phi: 1.1, r: 12 };
  var target = new T.Vector3(0, 1, 0);
  var pointers = new Map(), pinch = 0;

  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function updateCamera() {
    cam.phi = clamp(cam.phi, 0.01, Math.PI - 0.01);
    cam.r = clamp(cam.r, 4, 30);
    var s = Math.sin(cam.phi) * cam.r;
    camera.position.set(target.x + s * Math.sin(cam.theta), target.y + Math.cos(cam.phi) * cam.r, target.z + s * Math.cos(cam.theta));
    camera.lookAt(target);
    dirty = true;
  }
  function setView(name) {
    var v = { iso: [0.6, 1.1], front: [0, Math.PI / 2], top: [0, 0.01], side: [Math.PI / 2, Math.PI / 2] }[name];
    cam.theta = v[0];
    cam.phi = v[1];
    cam.r = camera.aspect < 1 ? 15 : 11;
    updateCamera();
  }
  function distance() {
    var p = Array.from(pointers.values());
    return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
  }

  canvas.addEventListener("pointerdown", function (e) {
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) pinch = distance();
  });
  canvas.addEventListener("pointermove", function (e) {
    var p = pointers.get(e.pointerId);
    if (!p) return;
    var dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (pointers.size === 1) {
      cam.theta -= dx * 0.008;
      cam.phi -= dy * 0.008;
    } else if (pointers.size === 2) {
      var d = distance();
      if (d > 0 && pinch > 0) cam.r *= pinch / d;
      pinch = d;
    }
    updateCamera();
  });
  function release(e) { pointers.delete(e.pointerId); }
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("lostpointercapture", release);
  canvas.addEventListener("wheel", function (e) {
    e.preventDefault();
    cam.r *= e.deltaY > 0 ? 1.1 : 0.9;
    updateCamera();
  }, { passive: false });
  // iOS Safari sahifani kattalashtirib yubormasligi uchun
  document.addEventListener("gesturestart", function (e) { e.preventDefault(); });
  document.querySelectorAll("[data-view]").forEach(function (el) { el.onclick = function () { setView(el.dataset.view); }; });
  $("zoomIn").onclick = function () { cam.r *= 0.85; updateCamera(); };
  $("zoomOut").onclick = function () { cam.r *= 1.18; updateCamera(); };

  function resize() {
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    dirty = true;
  }
  window.addEventListener("resize", resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe($("stage"));

  // ---------- Render sikli: yangi obyekt yaratilmaydi ----------
  var last = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    var i, o;
    if (spinning) {
      cam.theta += dt * 0.5;
      updateCamera();
    }
    for (i = 0; i < bubbles.length; i++) {
      o = bubbles[i];
      if (!o.visible) continue;
      o.position.y += dt * (0.3 + temp / 100);
      if (o.position.y > o.userData.top) o.position.y = 0.1;
      dirty = true;
    }
    // Issiqlikda atomlar tebranadi (faqat 40 °C dan yuqorida)
    var amp = Math.max(0, temp - 40) / 1200;
    for (i = 0; i < atoms.length; i++) {
      o = atoms[i];
      o.position.x = o.userData.home.x + (amp ? Math.sin(now * 0.03 + i * 2) * amp : 0);
      if (amp) dirty = true;
    }
    if (flame && active.burner) {
      flame.scale.y = (0.4 + temp / 100) * (1 + Math.sin(now * 0.02) * 0.1);
      dirty = true;
    }
    if (dirty) {
      renderer.render(scene, camera);
      dirty = false;
    }
  }

  resize();
  selectTopic();
  requestAnimationFrame(frame);
})();
