/* ========================================
   YUMMY DELIGHTS - WebGL Viscous Drops
   Metaball shader rendered behind frosted glass
   ======================================== */

var DropsRenderer = (function () {
  var canvas, gl;
  var program;
  var uTime, uResolution, uBlobs;
  var blobs = [];
  var NUM_BLOBS = 15;
  var NUM_ANCHOR = 6; // blobs that stay behind the title
  var startTime = Date.now();
  var animFrame;

  // Center of the title area in normalized coords
  var ANCHOR_X = 0.5;
  var ANCHOR_Y = 0.55;

  // -- Vertex Shader: fullscreen quad --
  var vertSrc = [
    'attribute vec2 a_position;',
    'void main() {',
    '  gl_Position = vec4(a_position, 0.0, 1.0);',
    '}'
  ].join('\n');

  // -- Fragment Shader: metaball field with center brightness --
  var fragSrc = [
    'precision highp float;',
    '',
    'uniform float u_time;',
    'uniform vec2 u_resolution;',
    'uniform vec3 u_blobs[' + NUM_BLOBS + '];',
    '',
    'void main() {',
    '  vec2 uv = gl_FragCoord.xy / u_resolution;',
    '  float aspect = u_resolution.x / u_resolution.y;',
    '  vec2 p = vec2(uv.x * aspect, uv.y);',
    '',
    '  float field = 0.0;',
    '',
    '  for (int i = 0; i < ' + NUM_BLOBS + '; i++) {',
    '    vec2 center = vec2(u_blobs[i].x * aspect, u_blobs[i].y);',
    '    float r = u_blobs[i].z;',
    '    if (r <= 0.0) continue;',
    '    float dx = p.x - center.x;',
    '    float dy = p.y - center.y;',
    '    float d2 = dx * dx + dy * dy;',
    '    field += (r * r) / (d2 + 0.00005);',
    '  }',
    '',
    '  // Smooth threshold for organic edges',
    '  float t = smoothstep(0.85, 1.4, field);',
    '',
    '  // Creamy white base with warm undertone',
    '  vec3 baseColor = vec3(1.0, 0.965, 0.94);',
    '  vec3 creamColor = vec3(1.0, 0.98, 0.97);',
    '  vec3 highlightColor = vec3(1.0, 1.0, 1.0);',
    '',
    '  // Layer colors by field intensity',
    '  vec3 color = mix(baseColor, creamColor, smoothstep(1.0, 1.8, field));',
    '  color = mix(color, highlightColor, smoothstep(2.0, 3.5, field));',
    '',
    '  // Subtle inner glow for pearlescent feel',
    '  float innerGlow = smoothstep(2.5, 5.0, field) * 0.12;',
    '  color += innerGlow;',
    '',
    '  // Center brightness boost — soft radial glow behind the title',
    '  vec2 centerUV = vec2(0.5, 0.55);',
    '  float distToCenter = length(uv - centerUV);',
    '  float centerBoost = smoothstep(0.35, 0.0, distToCenter) * 0.08;',
    '  color += centerBoost * t;',
    '',
    '  // Slight iridescent shift based on position',
    '  float irid = sin(uv.x * 6.28 + u_time * 0.3) * 0.015;',
    '  color.r += irid;',
    '  color.b -= irid * 0.5;',
    '',
    '  gl_FragColor = vec4(color, t * 0.9);',
    '}'
  ].join('\n');

  function createShader(type, source) {
    var shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('Shader compile error:', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  function initGL() {
    canvas = document.getElementById('drops-canvas');
    if (!canvas) return false;

    gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false });
    if (!gl) {
      console.warn('WebGL not available, using fallback');
      initFallback();
      return false;
    }

    var vert = createShader(gl.VERTEX_SHADER, vertSrc);
    var frag = createShader(gl.FRAGMENT_SHADER, fragSrc);
    if (!vert || !frag) return false;

    program = gl.createProgram();
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('Program link error:', gl.getProgramInfoLog(program));
      return false;
    }

    gl.useProgram(program);

    // Fullscreen quad geometry
    var verts = new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]);
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);

    var aPos = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    // Uniform locations
    uTime = gl.getUniformLocation(program, 'u_time');
    uResolution = gl.getUniformLocation(program, 'u_resolution');
    uBlobs = [];
    for (var i = 0; i < NUM_BLOBS; i++) {
      uBlobs.push(gl.getUniformLocation(program, 'u_blobs[' + i + ']'));
    }

    // Enable blending for transparent background
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    return true;
  }

  // Scale blob radii based on viewport aspect ratio
  // On portrait (tall) screens, blobs need to be smaller
  function getRadiusScale() {
    var aspect = window.innerWidth / window.innerHeight;
    // On landscape/desktop (aspect >= 1), scale = 1
    // On portrait mobile (aspect ~0.46), scale down significantly
    return Math.min(1, aspect * 1.1);
  }

  function initBlobs() {
    var rs = getRadiusScale();

    // --- Blob 0: FIXED CORE — never moves, only edges breathe ---
    blobs.push({
      x: ANCHOR_X,
      y: ANCHOR_Y,
      radius: 0.24 * rs,
      baseRadius: 0.24 * rs,
      vx: 0,
      vy: 0,
      targetX: ANCHOR_X,
      targetY: ANCHOR_Y,
      phase: Math.random() * Math.PI * 2,
      phaseY: Math.random() * Math.PI * 2,
      speed: 0.04,
      speedY: 0.03,
      retargetTimer: 9999,
      isAnchor: true,
      isCore: true
    });

    // --- Remaining anchor blobs: orbit around the title center ---
    for (var i = 1; i < NUM_ANCHOR; i++) {
      var angle = (i / NUM_ANCHOR) * Math.PI * 2;
      var dist = (0.04 + Math.random() * 0.08) * rs;
      var size = (0.05 + Math.random() * 0.05) * rs;

      blobs.push({
        x: ANCHOR_X + Math.cos(angle) * dist,
        y: ANCHOR_Y + Math.sin(angle) * dist,
        radius: size,
        baseRadius: size,
        vx: 0,
        vy: 0,
        targetX: ANCHOR_X + (Math.random() - 0.5) * 0.16,
        targetY: ANCHOR_Y + (Math.random() - 0.5) * 0.12,
        phase: Math.random() * Math.PI * 2,
        phaseY: Math.random() * Math.PI * 2,
        speed: 0.03 + Math.random() * 0.06,
        speedY: 0.02 + Math.random() * 0.05,
        retargetTimer: Math.random() * 300,
        isAnchor: true,
        isCore: false
      });
    }

    // --- Free blobs: roam anywhere ---
    for (var j = NUM_ANCHOR; j < NUM_BLOBS; j++) {
      var freeSize = (0.04 + Math.random() * 0.06) * rs;
      if (Math.random() > 0.7) freeSize += 0.03 * rs;

      blobs.push({
        x: Math.random(),
        y: Math.random(),
        radius: freeSize,
        vx: 0,
        vy: 0,
        targetX: Math.random(),
        targetY: Math.random(),
        phase: Math.random() * Math.PI * 2,
        phaseY: Math.random() * Math.PI * 2,
        speed: 0.04 + Math.random() * 0.1,
        speedY: 0.03 + Math.random() * 0.08,
        retargetTimer: Math.random() * 600,
        isAnchor: false
      });
    }
  }

  function updateBlobs(time) {
    for (var i = 0; i < blobs.length; i++) {
      var b = blobs[i];

      b.retargetTimer--;

      if (b.isCore) {
        // --- FIXED CORE: position locked, only radius breathes ---
        b.x = ANCHOR_X;
        b.y = ANCHOR_Y;
        var breathe = Math.sin(time * 0.0003 * b.speed + b.phase) * 0.015
                    + Math.sin(time * 0.00015 * b.speedY + b.phaseY) * 0.008;
        b.radius = b.baseRadius + breathe;

      } else if (b.isAnchor) {
        // --- ANCHOR BLOB LOGIC ---
        // Retarget within a bounded zone around the title
        if (b.retargetTimer <= 0) {
          var spread = 0.12 + Math.sin(time * 0.0002) * 0.04;
          b.targetX = ANCHOR_X + (Math.random() - 0.5) * spread * 2;
          b.targetY = ANCHOR_Y + (Math.random() - 0.5) * spread * 1.4;
          b.retargetTimer = 300 + Math.random() * 500;
        }

        // Pull toward target
        var dx = b.targetX - b.x;
        var dy = b.targetY - b.y;
        b.vx += dx * 0.00025;
        b.vy += dy * 0.00025;

        // Spring pull back toward center
        var anchorDx = ANCHOR_X - b.x;
        var anchorDy = ANCHOR_Y - b.y;
        var distFromCenter = Math.sqrt(anchorDx * anchorDx + anchorDy * anchorDy);
        var pullStrength = 0.00008 + distFromCenter * 0.0006;
        b.vx += anchorDx * pullStrength;
        b.vy += anchorDy * pullStrength;

        // Very heavy damping
        b.vx *= 0.982;
        b.vy *= 0.982;

        // Slow organic wobble
        var wobbleX = Math.sin(time * 0.0003 * b.speed + b.phase) * 0.00025;
        var wobbleY = Math.cos(time * 0.0003 * b.speedY + b.phaseY) * 0.0002;

        b.x += b.vx + wobbleX;
        b.y += b.vy + wobbleY;

      } else {
        // --- FREE BLOB LOGIC ---
        if (b.retargetTimer <= 0) {
          b.targetX = Math.random();
          b.targetY = Math.random();
          b.retargetTimer = 500 + Math.random() * 800;
        }

        var fdx = b.targetX - b.x;
        var fdy = b.targetY - b.y;
        b.vx += fdx * 0.00012;
        b.vy += fdy * 0.00012;

        // Slight downward gravity
        b.vy -= 0.00003;

        // Heavy damping
        b.vx *= 0.985;
        b.vy *= 0.985;

        // Slow wobble
        var fwobbleX = Math.sin(time * 0.0004 * b.speed + b.phase) * 0.00015;
        var fwobbleY = Math.cos(time * 0.0004 * b.speedY + b.phaseY) * 0.00012;

        b.x += b.vx + fwobbleX;
        b.y += b.vy + fwobbleY;

        // Soft boundary
        if (b.x < -0.05) b.vx += 0.0003;
        if (b.x > 1.05) b.vx -= 0.0003;
        if (b.y < -0.05) { b.vy += 0.0004; b.y = -0.05; }
        if (b.y > 1.05) { b.vy -= 0.0003; }
      }
    }
  }

  function resize() {
    if (!canvas) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = window.innerWidth;
    var h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    if (gl) {
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
  }

  function render() {
    var elapsed = (Date.now() - startTime) / 1000;

    updateBlobs(Date.now() - startTime);

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.uniform1f(uTime, elapsed);
    gl.uniform2f(uResolution, canvas.width, canvas.height);

    for (var i = 0; i < NUM_BLOBS; i++) {
      if (i < blobs.length) {
        gl.uniform3f(uBlobs[i], blobs[i].x, blobs[i].y, blobs[i].radius);
      } else {
        gl.uniform3f(uBlobs[i], 0, 0, 0);
      }
    }

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    animFrame = requestAnimationFrame(render);
  }

  // Canvas 2D fallback if WebGL not available
  function initFallback() {
    canvas = document.getElementById('drops-canvas');
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    initBlobs();
    resize();

    function drawFallback() {
      var w = canvas.width;
      var h = canvas.height;
      updateBlobs(Date.now() - startTime);
      ctx.clearRect(0, 0, w, h);

      for (var i = 0; i < blobs.length; i++) {
        var b = blobs[i];
        var x = b.x * w;
        var y = (1 - b.y) * h;
        var r = b.radius * Math.min(w, h) * 1.5;

        var grad = ctx.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, 'rgba(255, 248, 243, 0.9)');
        grad.addColorStop(0.5, 'rgba(255, 240, 235, 0.5)');
        grad.addColorStop(1, 'rgba(255, 235, 228, 0)');

        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
      }

      requestAnimationFrame(drawFallback);
    }

    drawFallback();
  }

  // Public API
  return {
    init: function () {
      var success = initGL();
      if (success) {
        initBlobs();
        resize();
        render();
      }
      window.addEventListener('resize', resize);
    },

    // Let app.js nudge blobs on interaction
    nudge: function (nx, ny, force) {
      for (var i = 0; i < blobs.length; i++) {
        var b = blobs[i];
        var dx = b.x - nx;
        var dy = b.y - ny;
        var dist = Math.sqrt(dx * dx + dy * dy) + 0.01;
        if (dist < 0.4) {
          var strength = (force || 0.003) / dist;
          if (b.isCore) continue; // core never moves
          var mult = b.isAnchor ? 0.3 : 1.0;
          b.vx += dx * strength * mult;
          b.vy += dy * strength * mult;
        }
      }
    },

    // Intensify motion for celebrations
    excite: function () {
      for (var i = 0; i < blobs.length; i++) {
        var b = blobs[i];
        if (b.isCore) continue; // core stays fixed
        var mag = b.isAnchor ? 0.004 : 0.008;
        b.vx += (Math.random() - 0.5) * mag;
        b.vy += (Math.random() - 0.5) * mag;
        b.retargetTimer = 0;
      }
    }
  };
})();
