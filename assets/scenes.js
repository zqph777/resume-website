(() => {
  const T = window.THREE;
  if (!T) return;

  const profiles = [
    { sky: '#686175', haze: '#e8b399', floor: '#8d7882', light: '#ffe2ac', sun: [.35, .535], line: .454, water: 1, stars: 0, clouds: 0, under: 0, aerial: 0, night: 0 },
    { sky: '#28798f', haze: '#397e87', floor: '#07354c', light: '#a4ccbd', sun: [.46, .94], line: .82, water: 0, stars: .12, clouds: 0, under: .68, aerial: 0, night: 0 },
    { sky: '#237087', haze: '#18566e', floor: '#042239', light: '#66c6ce', sun: [.45, .92], line: .74, water: 0, stars: .23, clouds: 0, under: 1, aerial: 0, night: 0 },
    { sky: '#13161b', haze: '#352e2e', floor: '#282625', light: '#b1c4ba', sun: [.51, .60], line: .26, water: 0, stars: 1, clouds: 1, under: 0, aerial: 0, night: 0 },
    { sky: '#39749c', haze: '#c4cacf', floor: '#d0b397', light: '#fff2da', sun: [.70, .47], line: .23, water: 0, stars: .11, clouds: .66, under: 0, aerial: 0, night: 0 },
    { sky: '#92aeab', haze: '#579891', floor: '#2d6763', light: '#c9e9cd', sun: [.45, .83], line: .744, water: 0, stars: .34, clouds: 0, under: .72, aerial: 0, night: 0 },
    { sky: '#6aa2a6', haze: '#5d9298', floor: '#2d7583', light: '#cdd9ce', sun: [.69, .37], line: .47, water: 0, stars: 0, clouds: 0, under: 0, aerial: 1, night: 0 },
    { sky: '#0c192e', haze: '#48658b', floor: '#010919', light: '#729eca', sun: [.29, .71], line: .756, water: 1, stars: .4, clouds: 0, under: 0, aerial: 0, night: 1 }
  ];

  const colorFields = ['sky', 'haze', 'floor', 'light'];
  const scalarFields = ['line', 'water', 'stars', 'clouds', 'under', 'aerial', 'night'];
  const backgrounds = profiles.map(profile => Object.assign({}, profile,
    Object.fromEntries(colorFields.map(name => [name, new T.Color(profile[name])]))));

  function lettering(first, second, color) {
    const image = document.createElement('canvas');
    image.width = 1280;
    image.height = 284;
    const context = image.getContext('2d');
    const typeface = '"Microsoft YaHei", "PingFang SC", "Arial Black", sans-serif';
    context.fillStyle = color;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = '900 100px ' + typeface;
    if (first) context.fillText(first, 640, 61);
    context.font = '900 162px ' + typeface;
    context.fillText(second, 640, first ? 196 : 144);
    const texture = new T.CanvasTexture(image);
    texture.colorSpace = T.SRGBColorSpace;
    return texture;
  }

  // Paint the face, bevel and side walls into the same atlas used by the water reflection.
  function nightLettering() {
    const canvas = document.createElement('canvas');
    canvas.width = 1536;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    const name = document.getElementById('name').textContent.trim();
    ctx.font = '900 320px "Microsoft YaHei", "PingFang SC", sans-serif';
    const m = ctx.measureText(name);
    ctx.translate(38, 380);
    ctx.scale(1450 / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight),
      334 / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent));
    const x = m.actualBoundingBoxLeft, y = -m.actualBoundingBoxDescent;
    const gradient = (top, bottom) => {
      const paint = ctx.createLinearGradient(0, -338, 0, 0);
      paint.addColorStop(0, top);
      paint.addColorStop(1, bottom);
      return paint;
    };
    ctx.fillStyle = gradient('#95d7fd', '#154a86');
    for (let i = 18; i > 0; i--) ctx.fillText(name, x + i, y - i * .66);
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#b0e3ff';
    ctx.strokeText(name, x, y);
    ctx.fillStyle = gradient('#21558c', '#78c5ff');
    ctx.fillText(name, x, y);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    return texture;
  }

  // Store local water displacement in viewport-height units. Each stroke pushes
  // nearby samples along its path; reversing direction can undo the displacement.
  function waterCurrent() {
    const width = 112, height = 72;
    const offsets = new Float32Array(width * height * 2);
    const pixels = new Uint8Array(width * height * 4).fill(128);
    const texture = new T.DataTexture(pixels, width, height);
    texture.minFilter = texture.magFilter = T.LinearFilter;
    texture.needsUpdate = true;
    let active = false;

    function drag(fromX, fromY, x, y, aspect) {
      const dx = (x-fromX)*aspect, dy = y-fromY;
      const length = Math.hypot(dx,dy);
      if (!length) return;
      const radius = .115;
      const steps = Math.ceil(length / (radius*.32));
      for (let n=0; n<steps; n++) {
        const t = (n+.5)/steps;
        const cx = fromX + (x-fromX)*t, cy = fromY + dy*t;
        const left = Math.max(0, Math.floor((cx-radius/aspect)*width));
        const right = Math.min(width-1, Math.ceil((cx+radius/aspect)*width));
        const bottom = Math.max(0, Math.floor((cy-radius)*height));
        const top = Math.min(height-1, Math.ceil((cy+radius)*height));
        for (let row=bottom; row<=top; row++) {
          const ry = ((row+.5)/height-cy)/radius;
          for (let col=left; col<=right; col++) {
            const rx = ((col+.5)/width-cx)*aspect/radius;
            const kernel = Math.max(0, 1-rx*rx-ry*ry);
            const weight = .61*kernel*kernel/steps;
            const i = 2*(row*width+col);
            offsets[i] = T.MathUtils.clamp(offsets[i]+dx*weight,-.10,.10);
            offsets[i+1] = T.MathUtils.clamp(offsets[i+1]+dy*weight,-.10,.10);
          }
        }
      }
      active = true;
    }

    function relax(elapsed) {
      if (!active) return;
      const decay = Math.exp(-2.15*elapsed);
      active = false;
      for (let i=0; i<offsets.length; i++) {
        offsets[i] *= decay;
        const packed = Math.round(offsets[i]*1270);
        if (packed) active = true;
        else offsets[i] = 0;
        pixels[(i>>1)*4+(i%2)] = 128+packed;
      }
      texture.needsUpdate = true;
    }
    return { texture, drag, relax };
  }

  const waterOffsetShader = `
    uniform sampler2D currentMap;
    uniform float aspect;
    vec2 waterOffset(vec2 uv) {
      return (texture2D(currentMap,uv).rg*255.-128.) / (1270.*vec2(aspect,1.));
    }
  `;

  function backdrop(current) {
    const empty = lettering('', '', '#fff');
    const white = '#e5dfd3';
    const titles = [empty, empty, empty,
      lettering('工具与协作', '技能特长', white),
      lettering('个人项目', '作品集', '#fff2d9'),
      lettering('机器人及仿真', '竞赛经历', '#143f3d'),
      empty, empty];
    const uniforms = {
      time: { value: 0 }, aspect: { value: 1 }, narrow: { value: 0 }, topTitleY: { value: .90 },
      gaze: { value: new T.Vector2() },
      wake: { value: Array.from({ length: 9 }, () => new T.Vector3()) },
      chapter: { value: 0 },
      ...Object.fromEntries(colorFields.map(name => [name, { value: new T.Color() }])),
      ...Object.fromEntries(scalarFields.map(name => [name, { value: 0 }])),
      sun: { value: new T.Vector2() },
      titleA: { value: empty }, titleB: { value: empty },
      titleBlend: { value: 0 },
      titleReveal: { value: 1 },
      nightTitle: { value: nightLettering() },
      waterGrain: { value: new T.TextureLoader().load(window.resumeWaterGrain) },
      currentMap: { value: current.texture },
      emergence: { value: 1 },
      spray: { value: 1 }
    };
    uniforms.waterGrain.value.wrapS = uniforms.waterGrain.value.wrapT = T.RepeatWrapping;

    const material = new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms,
      vertexShader: `
        varying vec2 surface;
        void main() {
          surface = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 surface;
        uniform vec3 sky, haze, floorTint, light;
        uniform vec2 sun, gaze;
        uniform vec3 wake[9];
        ${waterOffsetShader}
        uniform float chapter, emergence, spray, topTitleY;
        uniform sampler2D titleA, titleB, nightTitle, waterGrain;
        uniform float time, line, water, stars, clouds, under, aerial, night, narrow, titleBlend, titleReveal;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }

        float noiseValue(vec2 p) {
          vec2 n = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(n), hash(n + vec2(1, 0)), u.x),
                     mix(hash(n + vec2(0, 1)), hash(n + vec2(1, 1)), u.x), u.y);
        }

        float fbm(vec2 p) {
          return .54 * noiseValue(p) + .27 * noiseValue(p * 2.07) +
                 .13 * noiseValue(p * 4.18) + .06 * noiseValue(p * 8.2);
        }

        float within(vec2 p) {
          return step(0., p.x) * step(0., p.y) * step(p.x, 1.) * step(p.y, 1.);
        }

        vec3 nightSea(vec2 uv) {
          float zoom = mix(.65,1.,emergence);
          float base = mix(.61,.445,emergence);
          float horizon = mix(.71,.745,emergence);
          vec2 seaUV = uv - waterOffset(uv)*smoothstep(0.,.06,horizon-uv.y);
          float depth = max(0., horizon-seaUV.y);
          vec2 p = vec2((seaUV.x-.5)*aspect,depth);
          float skyBand = smoothstep(0., .33, uv.y-horizon);
          vec3 skyColor = mix(vec3(.082,.139,.231),vec3(.007,.020,.046),skyBand);
          float surfaceNoise = fbm(vec2(p.x*1.8,depth*35.)/(depth+.43)+vec2(time*.064,-time*.23));
          float waviness = surfaceNoise-.5;
          float moon = exp(-pow((seaUV.x-.20)*2.8,2.));
          vec3 sea = mix(vec3(.0003,.001,.005),vec3(.071,.122,.207),
            exp(-depth*(8.8-2.5*moon))) + vec3(.065,.102,.17)*moon*surfaceNoise*exp(-depth*3.5);
          sea += vec3(.028,.045,.076)*moon*waviness;
          vec3 color = mix(sea,skyColor,smoothstep(-.008,.016,uv.y-horizon));

          float width = min(.73,1.31/aspect)*zoom;
          float height = min(.205,width*aspect*.29);
          vec2 reflectedUV = mix(uv,seaUV,smoothstep(0.,.035,base-uv.y));
          float below = max(0.,base-reflectedUV.y);
          float edge = base + waviness*.006;
          float lift = (1.-emergence)*height;
          vec2 word = vec2((uv.x-.5)/width+.5,(uv.y-base+lift)/height+.05);
          float bend = below*(.54*sin(below*66.-time*1.35)+.32*sin(below*119.+time*1.7)+waviness*1.4);
          vec2 mirror = vec2((reflectedUV.x-.5)/width+.5+bend, (below*1.17+lift)/height+.05);
          vec4 face = texture2D(nightTitle,word);
          vec4 echo = texture2D(nightTitle,mirror);
          float above = smoothstep(edge-.0015,edge+.0015,uv.y);
          color = mix(color,echo.rgb*vec3(.39,.51,.68),echo.a*within(mirror)*(1.-above)*exp(-below*4.6));
          color = mix(color,face.rgb,face.a*within(word)*above);

          // Flat, expanding wakes break into pinpricks of light across the foreground.
          vec2 plane = vec2(p.x,(base-seaUV.y)*2.45);
          float dist = length(plane);
          float angle = atan(plane.y,plane.x+.00001);
          float phase = dist*1.65-time*.34 + .12*sin(angle*4.+time*.42) + waviness*.64;
          float ridge = abs(fract(phase)-.5);
          float arc = exp(-ridge*ridge*71.) * (.5+.5*sin(angle*3.-time*.64+dist*6.));
          vec2 grainUV = plane*vec2(.83,1.4)+vec2(time*.019,0.);
          float lace = texture2D(waterGrain,grainUV).r;
          vec2 grid = seaUV*vec2(aspect,1.)*530.;
          vec2 id = floor(grid);
          float spark = (1.-smoothstep(.035,.28,length(fract(grid)-.2-.60*vec2(hash(id),hash(id+3.)))))
            * pow(hash(id+7.),5.)*(.56+.44*sin(time*3.+hash(id)*32.));
          float intensity = spray*smoothstep(-.01,.055,base-uv.y)*exp(-dist*.70);
          float foam = arc*smoothstep(.27,.75,lace+waviness*.5);
          color += intensity*(vec3(.06,.30,.88)*arc*(.16+lace*lace*2.) +
            vec3(.60,1.25,2.)*(foam*foam*1.8 + spark*(.10+arc*20.+foam*21.)));
          return color;
        }

        void main() {
          vec2 metric = vec2(aspect, 1.);
          if (night >= .999) {
            vec3 sea = nightSea(surface);
            sea *= 1.-.21*smoothstep(.35,.80,length(surface-.51));
            gl_FragColor = vec4(sea+(hash(gl_FragCoord.xy)-.5)*.001,1.);
            #include <colorspace_fragment>
            return;
          }
          vec2 uv = surface + gaze * vec2(.012 / aspect, .009);
          // A swept brush in viewport-height units keeps fast, diagonal strokes connected.
          float brush = 0.;
          if (chapter >= 3. && chapter < 6. && wake[0].z > .005) {
            vec2 p = surface * metric;
            for (int i = 1; i < 9; ++i) {
              vec2 a = wake[i-1].xy * metric;
              vec2 span = wake[i].xy * metric - a;
              float f = clamp(dot(p-a,span) / max(.000001,dot(span,span)),0.,1.);
              vec2 offset = p-a-f*span;
              float strength = mix(wake[i-1].z,wake[i].z,f);
              float falloff = mix(44.,165.,aerial) + float(i)*3.;
              brush = max(brush, strength * exp(-dot(offset,offset)*falloff));
            }
          }
          float liquid = smoothstep(4.25,4.9,chapter);
          vec2 flow = vec2(0.);
          float filament = 0.;
          if (brush > .006 && liquid > .001) {
            vec2 p = surface*metric;
            float folds = fbm(p*9.+vec2(time*.16,-time*.21));
            float phase = brush*mix(12.,25.,aerial) + folds*mix(9.,2.,aerial);
            float wave = sin(phase);
            filament = pow(max(0.,wave),34.) * smoothstep(.05,.49,brush);
            flow = vec2(cos(phase),sin(phase+folds*3.)) * brush * mix(.015,.007,aerial);
            uv += flow / metric * liquid;
          }
          vec2 d = (uv - sun) * vec2(aspect, 1);
          float r = length(d);
          float horizon = uv.y - line;
          vec3 color = mix(haze, sky, smoothstep(-.015, .51, horizon));
          color = mix(floorTint, color, smoothstep(-.43, .18, horizon));

          float mist = smoothstep(.36, .79, fbm(vec2(uv.x * aspect * 2.55 + time * .019, horizon * 18.0)));
          mist *= smoothstep(.012, .09, horizon) * (1.0 - smoothstep(.42, .75, horizon));
          color = mix(color, mix(haze, light, .65), mist * (.63 - night * .57) * (1. - under) * (1.-clouds*.94));
          float sunDisc = (1.0 - smoothstep(.031, .036, r)) * water * (1. - night);
          color += light * (exp(-r * 5.9) * .53 + exp(-r * 26.) * .75) * (1. - night * .74);
          color += vec3(1.0, .96, .83) * sunDisc * 1.65;

          if (clouds > .015) {
            vec2 p = vec2(uv.x * aspect, uv.y) * vec2(5.0, 6.8) + vec2(time * .062, time * .013);
            float shape = fbm(p + fbm(p * 1.9) * .94);
            float spaceScene = smoothstep(.75, .94, clouds);
            float edges = smoothstep(.35, .97, abs(uv.x - .5) * 2.);
            float lower = 1. - smoothstep(.33, .66, uv.y);
            float shelf = mix(smoothstep(.29, .66, uv.y), clamp(edges + lower * .64, 0., 1.), spaceScene);
            float cloudEdge = smoothstep(.46, .71, shape + .17 * edges + .08 * lower) * shelf;
            float shadow = fbm(p + vec2(.19, .33));
            vec3 cloudColor = mix(vec3(.28, .245, .226), vec3(.95, .915, .846), smoothstep(-.16, .10, shape - shadow + .045));
            cloudColor *= 1. - spaceScene * lower * (1. - smoothstep(.12, .44, uv.x)) * .66;
            color = mix(color, cloudColor, cloudEdge * min(1., clouds * 1.22));
          }

          if (water > .005) {
            float depth = max(.014, -horizon + .026);
            float wave = fbm(vec2(uv.x * aspect * 6.2 / (depth + .18), depth * 124.0 - time * .67));
            float fine = noiseValue(vec2(uv.x * aspect * 38.0, depth * 720.0 + time * 1.2));
            float broken = abs(d.x + (wave - .5) * depth * .43);
            float reflection = exp(-broken * (14.5 - depth * 16.0));
            vec3 sea = mix(floorTint, haze, .22 + .58 * pow(wave, 1.2));
            sea += light * reflection * (.20 + 1.0 * pow(max(0., wave + .22 * fine), 2.0)) * (1.0 - smoothstep(.06, .57, depth)) * (1. - night * .51);
            float nightGlare = .17 + .83 * exp(-pow(abs(uv.x - .19) * 3.25, 2.0));
            sea = mix(sea, vec3(.0008, .0022, .007) + sea * nightGlare * .74, night);
            float ridge = .036 + .058 * fbm(vec2(uv.x * 15.4, 9.2));
            float slope = (1. - smoothstep(.135, .232, uv.x)) * ridge;
            float island = (1. - smoothstep(slope - .003, slope + .003, max(0., horizon))) * (1. - smoothstep(.15, .24, uv.x));
            color = mix(color, vec3(.19, .155, .221), island * (1. - night) * (1. - narrow) * .91);
            sea = mix(sea, vec3(.15, .122, .18), (1. - smoothstep(slope * .53, slope * .67, depth - .025)) * (1. - smoothstep(.17, .24, uv.x)) * (1. - night) * (1. - narrow) * .48);
            color = mix(color, sea, (1.0 - smoothstep(-.003, .003, horizon)) * water);
          }

          if (under > .015) {
            float ray = .27 + .73 * fbm(vec2((uv.x - .5) / (1.67 - uv.y) * 20.0 + time * .08, .7));
            float shaft = pow(ray, 3.) * smoothstep(.14, .96, uv.y);
            color += light * shaft * under * .54;
            float surfaceLine = exp(-abs(uv.y - line) * 190.);
            color += light * surfaceLine * .345 * under;
          }

          if (aerial > .015) {
            vec2 p = (surface-waterOffset(surface))*metric;
            p.y += smoothstep(6.,6.55,chapter)*.64;
            vec2 current = vec2(sin(p.y*7.+time*.35),cos(p.x*5.-time*.29))*.009;
            float grain = texture2D(waterGrain,p*1.19+current+vec2(time*.013,time*.007)).r;
            float swell = fbm(p*2.8+vec2(time*.06,0.));
            float foam = smoothstep(.43,.95,grain)*(.4+.6*swell);
            float sunWash = smoothstep(.04,1.37,uv.x*.66+uv.y*.52 + swell*.38);
            vec3 waterTop = mix(vec3(.009,.125,.153),vec3(.36,.53,.51),sunWash);
            waterTop *= .62+swell*.37+grain*.49;
            waterTop += vec3(.40,.46,.43)*foam;
            color = mix(color, waterTop, aerial);
          }

          vec2 grid = uv * vec2(207.0 * aspect, 207.0);
          vec2 cell = floor(grid);
          vec2 seed = vec2(hash(cell + 2.0), hash(cell + 19.0));
          float star = 1.0 - smoothstep(.036, .16, length(fract(grid) - seed * .64 - .18));
          float glint = star * step(.936, hash(cell + 1.0)) * (.55 + .45 * sin(seed.x * 12.0 + time * .75));
          color += light * glint * stars * (.55 + night * 2.6 * (1. - smoothstep(.11, .68, uv.y)));

          float topTitle = smoothstep(2.,3.,chapter) * (1.-smoothstep(4.,5.,chapter));
          float titleY = mix(mix(.723,.713,narrow), topTitleY, topTitle);
          vec2 sceneTitle = (surface + (gaze*.004 + flow*liquid)/metric - vec2(.5, titleY)) /
            vec2(mix(.79, 1.03, narrow), mix(.172, .133, narrow)) + .5;
          vec4 a = texture2D(titleA, sceneTitle);
          vec4 b = texture2D(titleB, sceneTitle);
          float maskA = a.a * (1. - titleBlend);
          float maskB = b.a * titleBlend * titleReveal;
          color = mix(color, a.rgb, maskA * within(sceneTitle) * .91);
          color = mix(color, b.rgb, maskB * within(sceneTitle) * .91);

          if (brush > .006) {
            if (liquid < 1.) {
              vec2 dust = surface * metric * 245.;
              vec2 cellId = floor(dust);
              vec2 center = .5 + .32*sin(vec2(hash(cellId),hash(cellId+4.))*60.+time*1.4);
              float fleck = 1.-smoothstep(.015,.18,length(fract(dust)-center));
              float glitter = fleck*step(.81,hash(cellId+1.))*brush;
              color += mix(vec3(.53,.69,.71),vec3(1.,.67,.24),smoothstep(3.,4.,chapter))
                * (brush*brush*.14 + glitter*1.8)*(1.-liquid);
            }
            color += mix(vec3(.90,.83,.47),vec3(.50,.83,.85),aerial)
              * (filament*mix(.34,.095,aerial) + brush*.028)*liquid;
          }

          if (night > .015) {
            color = mix(color,nightSea(surface),night);
          }

          color *= 1.0 - .21 * smoothstep(.35, .80, length(uv - .51));
          color += (hash(gl_FragCoord.xy) - .5) * mix(.012,.001,night);
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }
      `
    });
    material.uniforms.floorTint = material.uniforms.floor;

    const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -10;
    return { mesh, uniforms, titles };
  }


  const vector = (x, y, z) => new T.Vector3(x, y, z);
  const tau = Math.PI * 2;
  const color = value => new T.Color(value);

  function random(seed) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function terrainNoise(x, y, z) {
    return .48 * Math.sin(x * 3.8 + y * 4.4) * Math.sin(z * 4.9 - x * 2.7)
      + .28 * Math.cos(x * 8.7 - y * 7.6) * Math.sin(z * 10.3 + y * 5.8)
      + .16 * Math.sin(x * 22.2 + z * 15.6) * Math.cos(y * 17.1 - z * 11.7)
      + .08 * Math.cos(x * 39 + z * 31 - y * 13);
  }

  function roughMap() {
    const surface = document.createElement('canvas');
    surface.width = surface.height = 192;
    const context = surface.getContext('2d');
    const image = context.createImageData(192, 192);
    const rand = random(810);
    for (let y = 0; y < 192; y++) {
      for (let x = 0; x < 192; x++) {
        const tone = 130 + terrainNoise(x / 28, y / 31, .2) * 126 + (rand() - .5) * 44;
        const offset = (y * 192 + x) * 4;
        image.data[offset] = image.data[offset + 1] = image.data[offset + 2] = tone;
        image.data[offset + 3] = 255;
      }
    }
    context.putImageData(image, 0, 0);
    const texture = new T.CanvasTexture(surface);
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    return texture;
  }

  let geology;
  function terrainMaterial(roughness = .84, metalness = .05, bump = .07) {
    geology ||= roughMap();
    return new T.MeshStandardMaterial({ vertexColors: true, roughness, metalness, bumpMap: geology, bumpScale: bump });
  }

  function rock(radius, detail, palette, strength = .24, material = terrainMaterial()) {
    const geometry = new T.IcosahedronGeometry(1, detail);
    const pos = geometry.attributes.position;
    const low = color(palette[0]);
    const high = color(palette[1]);
    const tint = color('#fff');
    const tones = [];

    for (let index = 0; index < pos.count; index++) {
      const x = pos.getX(index);
      const y = pos.getY(index);
      const z = pos.getZ(index);
      const strata = terrainNoise(x + .29, y - .15, z);
      const scale = radius * (1 + strata * strength);
      pos.setXYZ(index, x * scale, y * scale, z * scale);
      tint.copy(low).lerp(high, T.MathUtils.clamp(.49 + strata * .64 + y * .28, 0, 1));
      tones.push(tint.r, tint.g, tint.b);
    }

    geometry.setAttribute('color', new T.Float32BufferAttribute(tones, 3));
    return new T.Mesh(geometry, material);
  }

  function land(profile, palette, shore = false) {
    const segments = 112;
    const geometry = new T.BufferGeometry();
    const vertices = [];
    const shades = [];
    const uv = [];
    const faces = [];
    const dark = color(palette[0]);
    const light = color(palette[1]);
    const top = color(palette[2]);
    const tint = color('#fff');

    profile.forEach(([height, radius, turf], row) => {
      for (let column = 0; column < segments; column++) {
        const a = column / segments * tau;
        const x = Math.cos(a) * radius;
        const z = Math.sin(a) * radius;
        const noise = terrainNoise(x, height * 2.3, z);
        const ridge = 1 + .084 * Math.cos(a * 3.0) + .113 * noise;
        vertices.push(x * ridge, height + Math.min(.13, radius * .16) * noise, z * ridge);
        tint.copy(dark).lerp(light, .43 + .47 * noise).lerp(top, turf * (.84 + .19 * noise));
        shades.push(tint.r, tint.g, tint.b);
        uv.push(x * .76, z * .76 + height * .93);
        if (row + 1 < profile.length) {
          const a = row * segments + column;
          const b = row * segments + (column + 1) % segments;
          faces.push(a, b, a + segments, b, b + segments, a + segments);
        }
      }
    });

    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(shades, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
    return new T.Mesh(geometry, terrainMaterial(shore ? .82 : .90, .045, .13));
  }

  function branch(points, width, bark, segments = 12) {
    const curve = new T.CatmullRomCurve3(points);
    return new T.Mesh(new T.TubeGeometry(curve, segments, width, 6), bark);
  }

  function palm(height, seed) {
    const tree = new T.Group();
    const bark = new T.MeshStandardMaterial({ color: '#4b352b', roughness: .87 });
    const tip = vector(height * .12, height, 0);
    tree.add(branch([vector(0, 0, 0), vector(-height * .048, height * .55, .02), tip], height * .014, bark, 17));
    const rand = random(seed);
    const vertices = [];
    const tones = [];
    const hue = color('#5f752b');
    const shade = color('#2a431a');
    const tint = color('#fff');

    for (let frond = 0; frond < 14; frond++) {
      const a = frond * tau / 14 + rand() * .38;
      const length = height * (.20 + rand() * .14);
      const arc = .24 + rand() * .39;
      const direction = vector(Math.cos(a), 0, Math.sin(a));
      const perpendicular = vector(-direction.z, 0, direction.x);

      for (let i = 0; i < 17; i++) {
        const t = i / 17;
        const center = tip.clone().addScaledVector(direction, length * t);
        center.y += length * (Math.sin(t * Math.PI * .86) * arc - t * t * .48);
        const width = length * (.03 + .17 * Math.sin(t * Math.PI)) * (rand() * .38 + .72);
        for (const side of [-1, 1]) {
          const leaf = center.clone().addScaledVector(direction, length * .22).addScaledVector(perpendicular, width * side);
          leaf.y -= width * (.56 + rand() * .53);
          const base = center.clone().addScaledVector(direction, length * .055);
          vertices.push(...center.toArray(), ...leaf.toArray(), ...base.toArray());
          tint.copy(shade).lerp(hue, .16 + rand() * .76);
          for (let vertex = 0; vertex < 3; vertex++) tones.push(tint.r, tint.g, tint.b);
        }
      }
    }

    const leaves = new T.BufferGeometry();
    leaves.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    leaves.setAttribute('color', new T.Float32BufferAttribute(tones, 3));
    leaves.computeVertexNormals();
    tree.add(new T.Mesh(leaves, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .87 })));
    return tree;
  }

  function suit(pose) {
    const model = new T.Group();
    const fabric = new T.MeshStandardMaterial({ color: '#d5cfc0', roughness: .77 });
    const padding = new T.MeshStandardMaterial({ color: '#918f87', roughness: .69 });
    const visor = new T.MeshStandardMaterial({ color: '#0d2735', roughness: .16, metalness: .52 });

    function segment(radius, height, x, y, z, surface, rotation = 0) {
      const piece = new T.Mesh(new T.CapsuleGeometry(radius, height, 6, 14), surface);
      piece.position.set(x, y, z);
      piece.rotation.z = rotation;
      model.add(piece);
      return piece;
    }

    segment(.20, .34, 0, .20, 0, fabric);
    segment(.15, .40, 0, .24, -.18, padding);
    segment(.19, .09, 0, .64, .04, fabric);
    segment(.137, .055, 0, .653, .163, visor);
    if (pose === 'seated') {
      const seam = new T.MeshStandardMaterial({ color: '#697880', roughness: .56 });
      const panel = new T.Mesh(new T.BoxGeometry(.195,.128,.038),padding);
      panel.position.set(0,.28,.19);
      model.add(panel);
      for (let i=0; i<3; i++) {
        const control = new T.Mesh(new T.BoxGeometry(.035,.028,.014), i===0 ? visor : fabric);
        control.position.set(-.055+i*.054,.295,.215);
        model.add(control);
      }
      const collar = new T.Mesh(new T.TorusGeometry(.145,.023,8,28),seam);
      collar.rotation.x = Math.PI/2;
      collar.position.set(0,.468,.022);
      model.add(collar);
    }
    for (const side of [-1, 1]) {
      const upper = segment(.088, .29, side * .26, .23, 0, fabric, side * .29);
      const forearm = segment(.081, .25, side * .32, -.04, .03, fabric, side * .12);
      if (pose === 'shore' && side === -1) {
        const shoulder = new T.Group();
        shoulder.name = 'shore-shoulder';
        shoulder.position.set(-.21,.39,0);
        model.add(shoulder);
        shoulder.add(upper);
        upper.position.sub(shoulder.position);

        const elbow = new T.Group();
        elbow.name = 'shore-elbow';
        elbow.position.set(-.09,-.29,.02);
        shoulder.add(elbow);
        elbow.add(forearm);
        forearm.position.sub(shoulder.position).sub(elbow.position);
        const glove = segment(.084,.044,0,0,0,fabric);
        elbow.add(glove);
        glove.position.set(-.04,-.31,.03);
      }
      if (pose === 'seated' && side === -1) {
        const waving = new T.Group();
        waving.name = 'waving-arm';
        waving.position.set(-.19,.39,0);
        model.add(waving);
        waving.add(upper, forearm);
        upper.position.set(-.13,-.11,0);
        upper.rotation.z = -.82;
        forearm.position.set(-.30,-.10,.035);
        forearm.rotation.z = .10;
        const glove = segment(.087,.038,0,0,0,padding);
        waving.add(glove);
        glove.position.set(-.31,.085,.035);
      }
      if (pose === 'seated') {
        segment(.104,.24,side*.115,-.10,.15,fabric).rotation.x = 1.25;
        segment(.090,.25,side*.128,-.31,.31,fabric);
        segment(.095,.10,side*.13,-.53,.35,padding);
        continue;
      }
      segment(.096, .29, side * .111, -.23, 0, fabric, side * .08);
      segment(.087, .24, side * .123, -.55, .025, fabric, -side * .06);
      segment(.088, .095, side * .125, -.73, .067, padding, side * .04);
    }
    return model;
  }

  function island() {
    const group = new T.Group();
    const base = land([[.09, .02, 1], [.07, .52, 1], [.04, .99, .91], [-.03, 1.49, .82], [-.10, 1.83, .73], [-.18, 2.13, .91], [-.25, 2.27, .94], [-.29, 2.28, .64], [-.41, .05, 0]], ['#2d2727', '#7d6c58', '#615750'], true);
    base.scale.z = .49;
    group.add(base);
    const material = terrainMaterial(.90, .03, .08);
    const rand = random(314);
    for (let n = 0; n < 35; n++) {
      const size = .07 + rand() * .25;
      const stone = rock(size, 5, ['#282320', '#665045'], .34, material);
      const cluster = n < 14 ? -.96 : .69;
      stone.position.set(cluster + (rand() - .5) * 1.23, -.056 + rand() * .19, (rand() - .5) * .61);
      stone.scale.set(1.2, .64 + rand() * .46, .81);
      stone.rotation.set(rand() * 2, rand() * tau, rand() * .6);
      group.add(stone);
    }
    [[-1.20, -.04, 1.16], [-.48, -.18, 1.85], [-.66, .28, .76], [-.02, .26, 1.10], [.42, -.17, 1.52], [1.05, .16, 1.22], [1.5, .14, .88]]
      .forEach(([x, z, height], i) => {
        const tree = palm(height, 190 + i);
        tree.position.set(x, -.048, z);
        tree.rotation.y = i * 2.57;
        group.add(tree);
      });
    const astronaut = suit('shore');
    astronaut.scale.setScalar(.21);
    astronaut.position.set(-1.45, .06, .512);
    astronaut.rotation.y = .26;
    group.add(astronaut);
    return { group };
  }

  function reflectionFor(shore, waterUniforms) {
    const mesh = shore.clone();
    const time = { value: 0 };
    const line = { value: 0 };
    const materials = new Map();
    mesh.traverse(node => {
      if (!node.isMesh) return;
      if (!materials.has(node.material)) {
        const coating = node.material.clone();
        coating.transparent = true;
        coating.depthWrite = false;
        coating.customProgramCacheKey = () => waterUniforms ? 'reflection-current' : 'reflection';
        coating.onBeforeCompile = shader => {
          shader.uniforms.reflectionTime = time;
          shader.uniforms.reflectionLine = line;
          if (waterUniforms) {
            shader.uniforms.currentMap = waterUniforms.currentMap;
            shader.uniforms.aspect = waterUniforms.aspect;
          }
          shader.vertexShader = (waterUniforms ? waterOffsetShader : '') +
            'uniform float reflectionTime, reflectionLine;\nvarying float reflectionDepth;\n' +
            shader.vertexShader.replace('#include <project_vertex>', `
              #include <project_vertex>
              reflectionDepth = reflectionLine - (gl_Position.y / gl_Position.w * .5 + .5);
              float ripples = sin(reflectionDepth * 394.0 + reflectionTime * 1.9) +
                .37 * sin(reflectionDepth * 617.0 - reflectionTime * .96);
              gl_Position.x += ripples * (.003 + .061 * max(0.0, reflectionDepth)) * gl_Position.w;
              ${waterUniforms ? `
                vec2 uv = gl_Position.xy / gl_Position.w * .5 + .5;
                gl_Position.xy += 2. * gl_Position.w * waterOffset(uv) * smoothstep(0.,.035,reflectionDepth);
              ` : ''}
            `);
          shader.fragmentShader = 'uniform float reflectionTime;\nvarying float reflectionDepth;\n' +
            shader.fragmentShader.replace('#include <opaque_fragment>', `
              #include <opaque_fragment>
              float edge = smoothstep(-.003, .016, reflectionDepth) *
                (1.0 - smoothstep(.14, .38, reflectionDepth));
              float ripples = .72 + .28 * sin(reflectionDepth * 890.0 + reflectionTime * 2.4);
              gl_FragColor.a *= .71 * edge * ripples;
            `);
        };
        materials.set(node.material, coating);
      }
      node.material = materials.get(node.material);
      node.renderOrder = 2;
    });
    return { mesh, line, time };
  }

  function ring(radius, tint, thickness = .008, opacity = .65) {
    return new T.Mesh(new T.TorusGeometry(radius, thickness, 9, 128),
      new T.MeshBasicMaterial({ color: tint, transparent: true, opacity, depthWrite: false }));
  }

  function points(data, material) {
    const shape = new T.BufferGeometry();
    shape.setAttribute('position', new T.Float32BufferAttribute(data, 3));
    return new T.Points(shape, material);
  }

  function sparkle(size, tint, opacity = .8) {
    const surface = document.createElement('canvas');
    surface.width = surface.height = 64;
    const c = surface.getContext('2d');
    const light = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    light.addColorStop(0, 'rgba(255,255,255,1)');
    light.addColorStop(.13, 'rgba(255,255,255,.86)');
    light.addColorStop(.37, 'rgba(255,255,255,.29)');
    light.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = light;
    c.fillRect(0, 0, 64, 64);
    const material = new T.SpriteMaterial({ map: new T.CanvasTexture(surface), color: tint, transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false });
    const sprite = new T.Sprite(material);
    sprite.scale.setScalar(size);
    return sprite;
  }

  // Full-screen optics for the two moments when the camera crosses a surface.
  function openingOptics() {
    const uniforms = { seconds: { value: 0 }, aspect: { value: 1 } };
    const material = new T.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, depthTest: false,
      vertexShader: `
        varying vec2 screen;
        void main() {
          screen = uv;
          gl_Position = vec4(position.xy, 0., 1.);
        }
      `,
      fragmentShader: `
        varying vec2 screen;
        uniform float seconds, aspect;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(41.23, 73.16))) * 43758.54); }
        float noise2(vec2 p) {
          vec2 cell = floor(p), f = fract(p);
          f = f*f*(3.-2.*f);
          return mix(mix(hash(cell),hash(cell+vec2(1,0)),f.x),
                     mix(hash(cell+vec2(0,1)),hash(cell+1.),f.x),f.y);
        }
        float fog(vec2 p) {
          return .52*noise2(p)+.28*noise2(p*2.05)+.14*noise2(p*4.2)+.06*noise2(p*8.6);
        }
        float trails(float angle, float depth, float lanes, float speed) {
          float lane = angle*lanes;
          float id = floor(lane);
          float seed = hash(vec2(id, lanes));
          float f = abs(fract(lane)-.5);
          float lateral = 1.-smoothstep(.065,.24+min(.25,fwidth(lane)),f);
          float z = fract(depth*(2.4+2.*seed) - speed + seed*17.);
          float dash = smoothstep(.41,.93,z)*(1.-smoothstep(.93,1.,z));
          return lateral*dash*step(.41,seed)*(.27+.73*seed);
        }
        void main() {
          vec2 p = (screen-.5)*vec2(aspect,1.);
          float r = max(.0001,length(p));
          float angle = atan(p.y,p.x)/6.2831853+.5;
          float t = seconds;
          if (t < 5.) {
            float opacity = smoothstep(3.28,3.60,t)*(1.-smoothstep(3.86,4.34,t));
            vec3 vapor = mix(vec3(.43,.47,.42),vec3(.24,.42,.46),smoothstep(3.59,3.91,t));
            vapor *= .73+.36*fog(p*3.+t*.36)-.19*r;
            gl_FragColor=vec4(vapor,opacity);
          } else {
            // The rim starts as a point in the water, then passes beyond the viewport.
            float age = max(0.,t-9.53);
            float radius = .014*exp(min(6.1,6.45*age));
            float edge = r-radius;
            float rimWidth = .003+.010*min(1.,radius);
            float inside = 1.-smoothstep(-rimWidth, rimWidth,edge);
            float rim = exp(-abs(edge)/rimWidth);
            float halo = exp(-abs(edge)/(rimWidth*5.3));
            float logR = log(r+.003);
            float velocity = age*(2.4+min(age,1.65)*.65);
            float jets = trails(angle,logR,497.,velocity)+.68*trails(fract(angle+.277),logR,763.,velocity*1.28);
            // Make the nebula spiral in depth; using sine/cosine keeps the polar seam closed.
            float swirl = angle*6.2831853 + .37*logR - age*.72;
            vec2 polar = vec2(cos(swirl),sin(swirl));
            float gas = fog(polar*3.8 + vec2(logR*.85-age*.72,age*.47));
            float arms = pow(.5+.5*cos(swirl*2.+2.8*gas),2.7);
            float cloud = arms*smoothstep(.34,.8,gas)*smoothstep(.015,.20,r);
            cloud *= .33+.67*fog(polar*8.9+vec2(logR*2.7-age,age*.23));
            vec3 space = vec3(.002,.008,.033) + vec3(.009,.046,.115)*arms;
            space += cloud*mix(vec3(.065,.33,.62),vec3(.26,.89,1.),gas);
            space += vec3(.36,.61,.92)*jets*smoothstep(.018,.10,r);
            space += vec3(.54,.25,.062)*exp(-r*(26.-min(age,2.)*7.));
            float warm = smoothstep(11.39,12.34,t);
            vec3 mist = mix(vec3(.43,.34,.23),vec3(.97,.96,.84),.23+.67*fog(p*3.8+vec2(age*.15,0.)));
            space = mix(space,mist,warm);
            space += vec3(.23,.48,.59)*cloud*(1.-smoothstep(12.,12.75,t));
            vec3 rgb = space + vec3(.72,.94,1.)*rim*2.7 + vec3(.34,.70,.83)*halo*.61;
            float exit = 1.-smoothstep(12.36,13.35,t);
            float opacity = max(inside,max(rim,halo*.69))*smoothstep(9.52,9.72,t)*exit;
            gl_FragColor = vec4(rgb,opacity);
          }
          #include <colorspace_fragment>
        }
      `
    });
    const mesh = new T.Mesh(new T.PlaneGeometry(2,2), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 100;
    mesh.visible = false;
    return { mesh, uniforms };
  }

  function shoal() {
    const group = new T.Group();
    const spinner = new T.Group();
    const rand = random(2819);
    const count = 2050;
    const material = new T.MeshStandardMaterial({ color: '#8fb5be', emissive: '#317283', emissiveIntensity: .23, roughness: .49, metalness: .61 });
    const swimTime = { value: 0 };
    material.onBeforeCompile = shader => {
      shader.uniforms.swimTime = swimTime;
      shader.vertexShader = 'uniform float swimTime;\n' + shader.vertexShader.replace('#include <project_vertex>', `
        vec4 swimming = instanceMatrix * vec4(transformed, 1.);
        float phase = swimming.x * .73 + swimming.y * .83 + swimming.z * .32;
        swimming.y += .44 * sin(phase + swimTime * .83) + .15 * sin(swimming.x * 2.1 - swimTime * .72);
        swimming.x += .29 * cos(swimming.y * 1.14 - swimTime * .93);
        swimming.z += .52 * sin(phase * .7 - swimTime * .49);
        vec4 mvPosition = modelViewMatrix * swimming;
        gl_Position = projectionMatrix * mvPosition;
      `);
    };
    const fish = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), material, count);
    const tail = new T.InstancedMesh(new T.ConeGeometry(1, 1, 3), material, count);
    const o = new T.Object3D();
    const direction = new T.Vector3();
    const base = vector(1, 0, 0);
    const offset = new T.Vector3();

    for (let index = 0; index < count; index++) {
      const theta = rand() * tau;
      const thickness = Math.pow(rand(), 2.4) * 1.25 - .29;
      const ribbon = Math.cos(theta * 3.0) * .20 + Math.sin(theta * 2.0) * .35;
      const x = Math.cos(theta) * (4.1 + thickness);
      const y = Math.sin(theta) * (2.26 + thickness) + .42 * Math.sin(x * .68);
      const z = Math.sin(theta + .62) * 1.16 + ribbon + (rand() - .5) * 1.10;
      const measure = .025 + .060 * rand();
      direction.set(-Math.sin(theta) * 4, Math.cos(theta) * 2.1, Math.cos(theta + .62)).normalize();
      o.position.set(x, y, z);
      o.quaternion.setFromUnitVectors(base, direction);
      o.scale.set(measure, measure * .23, measure * .19);
      o.updateMatrix();
      fish.setMatrixAt(index, o.matrix);

      offset.copy(direction).multiplyScalar(measure * .93);
      o.position.sub(offset);
      o.rotateZ(Math.PI / 2);
      o.scale.set(measure * .26, measure * .46, measure * .20);
      o.updateMatrix();
      tail.setMatrixAt(index, o.matrix);
    }

    spinner.add(fish, tail);
    group.add(spinner);
    group.rotation.set(.17, .12, -.13);
    const bed = new T.PlaneGeometry(18, 14, 62, 40);
    bed.rotateX(-Math.PI / 2);
    const pos = bed.attributes.position;
    const colors = [];
    const darkRock = new T.Color('#17414a'), paleRock = new T.Color('#688274');
    const bedColor = new T.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const ridge = terrainNoise(x * .39, .16, z * .37);
      pos.setY(i, -x * .46 + .73 * ridge + z * .07);
      bedColor.copy(darkRock).lerp(paleRock, .42 + ridge * .43);
      colors.push(bedColor.r, bedColor.g, bedColor.b);
    }
    bed.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    bed.computeVertexNormals();
    const bank = new T.Mesh(bed, terrainMaterial());
    bank.position.set(-7.1, -3.4, -1.45);
    group.add(bank);

    const jellyfish = new T.Group();
    const bell = new T.SphereGeometry(1, 20, 10, 0, tau, 0, Math.PI * .54);
    const skin = new T.MeshPhongMaterial({ color: '#99dedf', emissive: '#214f65',
      transparent: true, opacity: .34, shininess: 73, side: T.DoubleSide, depthWrite: false });
    const threads = new T.LineBasicMaterial({ color: '#94d4de', transparent: true, opacity: .34 });
    for (let n = 0; n < 10; n++) {
      const animal = new T.Group();
      const cap = new T.Mesh(bell, skin);
      cap.scale.y = .64;
      animal.add(cap);
      const strands = [];
      for (let k = 0; k < 10; k++) {
        const angle = k * tau / 10;
        for (let j = 0; j < 5; j++) {
          for (const h of [j, j + 1]) {
            strands.push(Math.cos(angle) * (.72 - h * .048) + .11 * Math.sin(h + k),
              -.10 - h * .20, Math.sin(angle) * .62);
          }
        }
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute(strands, 3));
      animal.add(new T.LineSegments(geometry, threads));
      animal.scale.setScalar(.09 + .19 * rand());
      animal.position.set((rand() - .5) * 11, (rand() - .5) * 4.8, -1 - rand() * 3);
      animal.rotation.z = (rand() - .5) * 1.4;
      jellyfish.add(animal);
    }
    group.add(jellyfish);
    return { group, spinner, jellyfish, bank, swimTime };
  }

  function asteroid() {
    const group = new T.Group();
    const boulder = rock(1.46, 15, ['#4e514e', '#a19a87'], .32, terrainMaterial(.43, .42, .19));
    boulder.scale.set(.94, 1.14, .93);
    group.add(boulder);
    const plate = new T.Group();
    const aluminum = new T.MeshPhysicalMaterial({ color: '#697572', roughness: .34, metalness: .72, clearcoat: .68 });
    for (const [r, thickness] of [[.29, .036], [.43, .041], [.59, .036], [.72, .026]]) {
      const rail = new T.Mesh(new T.TorusGeometry(r, thickness, 12, 92), aluminum);
      rail.position.z = .06 * (1 / r - 1);
      plate.add(rail);
      const glow = ring(r - thickness, '#73d9cf', .011, .7);
      glow.position.z = rail.position.z + .031;
      plate.add(glow);
    }
    const lens = new T.Mesh(new T.SphereGeometry(.28, 20, 14), new T.MeshStandardMaterial({
      color: '#25444a', emissive: '#22656a', emissiveIntensity: .45, metalness: .6, roughness: .28
    }));
    lens.scale.z = .23;
    plate.add(lens);
    plate.position.set(-.29, .65, 1.09);
    plate.rotation.set(-.53, -.31, .11);
    group.add(plate);

    const debris = new T.Group();
    const rand = random(3752);
    const fragments = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), terrainMaterial(.82, .16, 0), 420);
    fragments.material.vertexColors = false;
    fragments.material.color.set('#af9a7a');
    const o = new T.Object3D();
    const dust = [];

    for (let n = 0; n < 2400; n++) {
      const angle = rand() * tau;
      const radius = 1.73 + Math.pow(rand(), 1.51) * 1.35;
      const z = (rand() - .5) * (.12 + radius * .14);
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      dust.push(x, y, z);
      if (n < 420) {
        const size = .014 + Math.pow(rand(), 2.1) * .087;
        o.position.set(x, y, z);
        o.scale.set(size, size * (.62 + rand() * .6), size * .67);
        o.rotation.set(rand() * tau, rand() * tau, rand() * tau);
        o.updateMatrix();
        fragments.setMatrixAt(n, o.matrix);
      }
    }

    debris.add(fragments, points(dust, new T.PointsMaterial({ color: '#ccac7e', size: .017, transparent: true, opacity: .58, depthWrite: false })));
    const disc = new T.Group();
    disc.rotation.set(1.29, .06, .38);
    disc.add(debris);
    group.add(disc);
    return { group, spinner: debris, speed: .12 };
  }

  function leafTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(16, 16, 13, 6.4, -.66, 0, tau);
    ctx.fill();
    return new T.CanvasTexture(canvas);
  }

  function crystal(radius, shade) {
    return new T.Mesh(new T.OctahedronGeometry(radius), new T.MeshStandardMaterial({
      color: shade, emissive: shade, emissiveIntensity: .22, roughness: .28, metalness: .41, flatShading: true
    }));
  }

  function forest() {
    const group = new T.Group();
    const island = land([[.13, .02, 1], [.12, .71, .84], [.09, 1.18, .61], [-.01, 1.54, .58], [-.20, 1.60, .23], [-.55, 1.28, 0], [-.94, .99, 0], [-1.42, .53, 0], [-1.85, .22, 0], [-2.02, .035, 0]], ['#4b4137', '#8d7761', '#687646']);
    group.add(island);
    const bark = new T.MeshStandardMaterial({ color: '#6f5437', roughness: .89 });
    const rand = random(8194);
    const leafPositions = [];
    const leafColors = [];
    const grass = [];
    const leafDark = color('#3c6225');
    const leafLight = color('#b2bd55');
    const tint = color('#fff');

    for (const [x, z, height] of [[-.66, -.18, 1.78], [-.21, -.63, 1.93], [.42, -.50, 1.78], [.82, -.12, 1.35], [.03, .57, 1.2], [-1.04, .21, 1.23], [.72, .44, 1.12]]) {
      group.add(branch([vector(x, .02, z), vector(x + .06, height * .58, z), vector(x - .04, height, z - .07)], .026, bark, 13));
      for (let n = 0; n < 14; n++) {
        const angle = n * 2.39;
        const start = height * (.39 + rand() * .52);
        const length = .16 + rand() * .43;
        const bx = x + Math.cos(angle) * length;
        const bz = z + Math.sin(angle) * length;
        const by = start + .18 + rand() * .41;
        group.add(branch([vector(x, start, z), vector((x + bx) / 2, start + .18, (z + bz) / 2), vector(bx, by, bz)], .006 + rand() * .012, bark, 5));
        for (let l = 0; l < 125; l++) {
          const phi = rand() * tau;
          const extent = Math.cbrt(rand()) * .29;
          const rise = (rand() - .5) * .50;
          leafPositions.push(bx + Math.cos(phi) * extent, by + rise, bz + Math.sin(phi) * extent * 1.10);
          tint.copy(leafDark).lerp(leafLight, rand() * .85 + .10 + rise * .14);
          leafColors.push(tint.r, tint.g, tint.b);
        }
      }
    }

    const foliage = new T.InstancedMesh(new T.PlaneGeometry(.108, .073), new T.MeshStandardMaterial({
      map: leafTexture(), alphaTest: .36, side: T.DoubleSide, roughness: .87
    }), leafPositions.length / 3);
    const leaf = new T.Object3D();
    for (let n = 0; n < foliage.count; n++) {
      leaf.position.fromArray(leafPositions, n * 3);
      leaf.rotation.set(rand() * tau, rand() * tau, rand() * tau);
      leaf.scale.setScalar(.65 + rand() * .79);
      leaf.updateMatrix();
      foliage.setMatrixAt(n, leaf.matrix);
      tint.fromArray(leafColors, n * 3);
      foliage.setColorAt(n, tint);
    }
    group.add(foliage);
    for (let i = 0; i < 2550; i++) {
      const angle = rand() * tau;
      const r = Math.sqrt(rand()) * 1.49;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      grass.push(x, .08 - r * .054, z, x + (rand() - .5) * .085, .13 + rand() * .155 - r * .04, z + (rand() - .5) * .073);
    }
    const blades = new T.BufferGeometry();
    blades.setAttribute('position', new T.Float32BufferAttribute(grass, 3));
    group.add(new T.LineSegments(blades, new T.LineBasicMaterial({ color: '#737945', transparent: true, opacity: .66 })));

    const satellites = new T.Group();
    for (const [x, y, z, radius] of [[-.21, 1.15, 1.25, .25], [2.14, -.13, .11, .16], [-2.13, -.11, -.14, .13], [1.00, .57, -1.22, .14]]) {
      const shard = crystal(radius, '#ffefd6');
      shard.scale.y = 1.58;
      shard.position.set(x, y, z);
      const light = sparkle(radius * 4.1, '#ffe3be', .52);
      light.position.copy(shard.position);
      satellites.add(shard, light);
    }
    group.add(satellites);
    const sunlight = sparkle(1.36, '#ffd57f', .83);
    sunlight.position.set(.03, .39, .81);
    group.add(sunlight);
    return { group, spinner: satellites, speed: .16 };
  }

  function droplet() {
    const group = new T.Group();
    const outline = [];
    for (let n = 0; n <= 128; n++) {
      const t = n / 128;
      const radius = Math.pow(Math.sin(t * Math.PI), .73) * (1.70 - 1.21 * t);
      outline.push(new T.Vector2(Math.max(.0001, radius), (t - .48) * 3.10));
    }
    const shape = new T.LatheGeometry(outline, 116);
    const material = new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { time: { value: 0 }, touchLight: { value: new T.Vector3() }, aspect: { value: 1 } },
      vertexShader: `
        uniform float time;
        varying vec3 N, E, local;
        varying vec4 clip;
        void main(){
          local = position;
          // A swell travels up the drop. Stretch vertically as the waist narrows.
          float phase = position.y * 2.7 - time * 2.25;
          float stretch = 1. + .065 * sin(time * 1.8);
          float radiusScale = (1. + .058 * sin(phase)) / sqrt(stretch);
          float slope = .058 * 2.7 * cos(phase) / sqrt(stretch);
          vec3 deformed = vec3(position.x * radiusScale, position.y * stretch, position.z * radiusScale);
          vec2 radialNormal = normal.xz / radiusScale;
          float verticalNormal = (normal.y - slope * dot(position.xz,radialNormal)) / stretch;
          N = normalize(normalMatrix * vec3(radialNormal.x,verticalNormal,radialNormal.y));
          vec4 view = modelViewMatrix * vec4(deformed,1.);
          E = normalize(-view.xyz);
          gl_Position = projectionMatrix * view;
          clip = gl_Position;
        }
      `,
      fragmentShader: `
        varying vec3 N, E, local;
        varying vec4 clip;
        uniform float time, aspect;
        uniform vec3 touchLight;
        void main(){
          vec2 offset = (clip.xy/clip.w*.5+.5-touchLight.xy)*vec2(aspect,1.);
          float movingLight = touchLight.z*exp(-dot(offset,offset)*96.);
          float rim = pow(1.0 - abs(dot(normalize(N), normalize(E))), 2.4);
          vec3 highlight = normalize(vec3(-.65+.42*sin(time*.85), .38+.27*cos(time*.85), .57));
          float shine = pow(max(0.0, dot(reflect(normalize(-E),normalize(N)), highlight)), 11.);
          float wave = sin(18.0*local.x + 7.*local.z + 5.*sin(local.y*4.));
          float stream = abs(sin(13.*local.y + 3.*cos(4.9*local.z + local.x) + .4 * time));
          float vein = pow(1.0 - abs(wave * stream), 15.0);
          float caustic = .19 + .45 * pow(.5 + .5 * sin(local.y * 7. + local.z * 9. - time * .27), 3.);
          vec3 refl = reflect(-normalize(E),normalize(N));
          vec2 p = refl.xy*7. + local.yz*2.;
          p += movingLight*vec2(.96,-.65);
          p += .48*sin(p.yx*2.3+time*.13);
          float facets = sin(p.x*2.7+sin(p.y*3.2))*cos(p.y*2.8+p.x*.7);
          float fleck = smoothstep(.38,.93,facets);
          vec3 shade = mix(vec3(.012,.045,.048), vec3(.22,.42,.38), rim + caustic * .40);
          shade += vec3(.54,.79,.73)*(vein*.24 + shine*.68 + fleck*(.3+.47*rim));
          shade += vec3(.67,.85,.61)*movingLight*(.09+.55*fleck);
          gl_FragColor = vec4(shade, .72 + .21 * rim);
          #include <colorspace_fragment>
        }
      `
    });
    group.add(new T.Mesh(shape, material));
    const bubbles = new T.Group();
    for (const size of [1.43, 1.49]) {
      const loop = ring(size, '#b0ded3', .012, .65);
      loop.rotation.x = 1.45;
      bubbles.add(loop);
    }
    const surface = new T.MeshPhysicalMaterial({ color: '#b9e2d7', roughness: .32, metalness: .29, clearcoat: .9, transparent: true, opacity: .63 });
    const rand = random(219);
    for (let i = 0; i < 58; i++) {
      const size = i < 4 ? .11 + rand() * .15 : .008 + rand() * .033;
      const bubble = new T.Mesh(new T.SphereGeometry(size, i < 4 ? 18 : 7, i < 4 ? 10 : 5), surface);
      const r = 1.55 + rand() * 2.08;
      const angle = rand() * tau;
      bubble.position.set(Math.cos(angle) * r, Math.sin(angle) * r * .68, (rand() - .5) * .93);
      bubbles.add(bubble);
      if (i < 8) {
        const glint = sparkle(.25 + size*2.1, '#bff9dc', .82);
        glint.position.copy(bubble.position);
        bubbles.add(glint);
      }
    }
    group.add(bubbles);
    return { group, spinner: bubbles, speed: .056, time: material.uniforms.time, optics: material.uniforms };
  }

  function float() {
    const group = new T.Group();
    const base = new T.Mesh(new T.TorusGeometry(.62, .248, 22, 96),
      new T.MeshPhysicalMaterial({ color: '#c78e79', roughness: .49, clearcoat: .64 }));
    const frosting = new T.Mesh(new T.TorusGeometry(.62, .222, 22, 96, tau),
      new T.MeshPhysicalMaterial({ color: '#e386aa', roughness: .38, clearcoat: .65 }));
    frosting.position.z = .050;
    group.add(base, frosting);
    const rand = random(122);
    const colors = ['#f4d282', '#9fc1ee', '#d55069', '#eee2a8'].map(color => new T.MeshStandardMaterial({ color, roughness: .75 }));
    for (let n = 0; n < 90; n++) {
      const angle = rand() * tau;
      const distance = .62 + (rand() - .5) * .35;
      const candy = new T.Mesh(new T.CapsuleGeometry(.013, .036, 3, 5), colors[n % colors.length]);
      candy.position.set(Math.cos(angle) * distance, Math.sin(angle) * distance, Math.sqrt(Math.max(0, .0493 - (distance - .62) ** 2)) + .055);
      candy.rotation.z = rand() * tau;
      group.add(candy);
    }
    return { group };
  }

  function night() {
    const group = suit('seated');
    return { group, arm: group.getObjectByName('waving-arm') };
  }

  // Both sides are live scenes, so the next world is already moving inside the opening.
  function chapterCrossing(renderer, scene, camera) {
    const targets = [0, 1].map(() => new T.WebGLRenderTarget(1, 1));
    const uniforms = {
      before: { value: targets[0].texture }, after: { value: targets[1].texture },
      phase: { value: 0 }, chapter: { value: 3 }, aspect: { value: 1 }, time: { value: 0 }
    };
    const material = new T.ShaderMaterial({
      uniforms, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 uvp; void main(){uvp=uv; gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `
        varying vec2 uvp;
        uniform sampler2D before, after;
        uniform float phase, chapter, aspect, time;
        float hash(vec2 p) { return fract(sin(dot(p,vec2(53.3,97.1)))*43758.54); }
        float noise(vec2 p) {
          vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                     mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
        }
        float billow(vec2 p) {
          return noise(p)*.54+noise(p*2.07)*.27+noise(p*4.13)*.13+noise(p*8.2)*.06;
        }
        void main(){
          vec2 p=(uvp-.5)*vec2(aspect,1.);
          float r=length(p), extent=.5*length(vec2(aspect,1.));
          vec3 rgb;
          if(chapter < 3.5) {
            float fogTime=phase*1.35+time*.04;
            vec2 q=p*3.5+vec2(fogTime,-fogTime);
            float vapor=billow(q+billow(q*1.7));
            float cover=sin(phase*3.14159)*1.65;
            float density=smoothstep(.60,1.12,cover+(vapor-.5)*.75+r*.16/max(1.,aspect));
            vec3 cloud=mix(vec3(.45,.43,.39),vec3(.86,.83,.75),vapor);
            rgb=mix(texture2D(before,uvp).rgb,texture2D(after,uvp).rgb,smoothstep(.44,.56,phase));
            rgb=mix(rgb,cloud,density);
          } else if(chapter < 4.5) {
            float radius=(extent+.14)*pow(phase,2.);
            float edge=r-radius;
            float pulse=sin(phase*3.14159);
            vec2 ray=(uvp-.5)*pulse*.26;
            vec3 forest=vec3(0.);
            for(int i=0;i<8;i++) forest+=texture2D(before,uvp-ray*(float(i)/7.)).rgb;
            vec2 lens=.5+(uvp-.5)/(1.+(1.-phase)*1.65);
            rgb=mix(texture2D(after,lens).rgb,forest*.125,smoothstep(-.01,.01,edge));
            rgb+=pulse*vec3(1.,.77,.4)*(1.4*exp(-abs(edge)*200.)+.3*exp(-abs(edge)*33.));
          } else {
            float pool=billow(p*4.+time*.065);
            float edge=r/extent+(pool-.5)*.29-mix(-.3,1.3,phase);
            float crest=exp(-edge*edge*26.)*sin(phase*3.14159);
            vec2 bend=p/vec2(aspect,1.)*sin(edge*31.-phase*7.)*crest*.04;
            rgb=mix(texture2D(after,uvp+bend).rgb,texture2D(before,uvp-bend).rgb,smoothstep(-.21,.21,edge));
            rgb+=vec3(.09,.20,.18)*crest*(.4+pool);
          }
          gl_FragColor=vec4(rgb,1.);
          #include <colorspace_fragment>
        }
      `
    });
    const screen = new T.Scene();
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    screen.add(quad);
    return (from, fraction, time, pose) => {
      uniforms.phase.value = fraction;
      uniforms.chapter.value = from;
      uniforms.time.value = time;
      uniforms.aspect.value = camera.aspect;
      targets.forEach((target, i) => {
        target.setSize(Math.max(1, Math.round(renderer.domElement.width*.8)), Math.max(1, Math.round(renderer.domElement.height*.8)));
        pose(from + i);
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
      });
      renderer.setRenderTarget(null);
      renderer.render(screen, camera);
    };
  }

  function create(canvas, { detail = false, start = 0 } = {}) {
    let renderer;
    try {
      renderer = new T.WebGLRenderer({ canvas, alpha: detail, antialias: true, powerPreference: 'low-power' });
    } catch {
      canvas.hidden = true;
      return;
    }

    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.setClearColor('#05070d', detail ? 0 : 1);
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(38, 1, .1, 66);
    const factories = [island, null, shoal, asteroid, forest, droplet, detail ? float : null, night];
    const worlds = factories.map((factory, index) => factory && (!detail || index === start) ? factory() : undefined);
    const current = detail ? null : waterCurrent();
    const background = detail ? null : backdrop(current);
    if (background) worlds[5].optics.touchLight.value = background.uniforms.wake.value[0];
    const reflection = detail ? null : reflectionFor(worlds[0].group);
    const shoreArms = detail ? [] : [worlds[0].group, reflection.mesh].map(model => ({
      shoulder: model.getObjectByName('shore-shoulder'),
      elbow: model.getObjectByName('shore-elbow')
    }));
    const nightReflection = detail ? null : reflectionFor(worlds[7].group, background.uniforms);
    const reflectedArm = nightReflection?.mesh.getObjectByName('waving-arm');
    const optics = detail ? null : openingOptics();
    // Sample the rendered geometry as well as the sky so silhouettes streak with the camera.
    let blurTarget;
    let blurScene;
    let blurAmount;
    function renderRush(amount) {
      if (!blurTarget) {
        blurTarget = new T.WebGLRenderTarget(1, 1, { depthBuffer: true });
        blurAmount = { value: 0 };
        const pass = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
          depthTest: false, depthWrite: false,
          uniforms: { picture: { value: blurTarget.texture }, amount: blurAmount },
          vertexShader: 'varying vec2 screen; void main(){screen=uv;gl_Position=vec4(position.xy,0.,1.);}',
          fragmentShader: `
            uniform sampler2D picture;
            uniform float amount;
            varying vec2 screen;
            void main() {
              vec2 ray = (screen - vec2(.5, .49)) * amount;
              vec3 sum = vec3(0.);
              for (int i=0; i<12; ++i) {
                float f = float(i)/11.;
                sum += texture2D(picture, screen-ray*f).rgb*(1.-.67*f);
              }
              gl_FragColor = vec4(sum/7.98, 1.);
              #include <colorspace_fragment>
            }
          `
        }));
        pass.frustumCulled = false;
        blurScene = new T.Scene();
        blurScene.add(pass);
      }
      blurTarget.setSize(Math.max(1, Math.round(canvas.width * .68)), Math.max(1, Math.round(canvas.height * .68)));
      blurAmount.value = amount;
      renderer.setRenderTarget(blurTarget);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(blurScene, camera);
    }
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const outline = new T.DirectionalLight('#ffffff', 1.35);
    const key = new T.DirectionalLight('#f8ddc7', 2.35);
    key.position.set(-5, 4.4, 2.8);
    outline.position.set(4, 2, -4);
    scene.add(new T.HemisphereLight('#d3e6f3', '#5d4e43', 1.47), key, outline);
    scene.add(...worlds.filter(Boolean).map(({ group }) => group));
    if (background) scene.add(background.mesh, reflection.mesh, nightReflection.mesh, optics.mesh);

    let progress = start;
    let openingTime = 0;
    let frame;
    let time = 0;
    let last;
    let lost = false;
    let narrow = false;
    const pointer = new T.Vector2();
    const gaze = new T.Vector2();
    const brush = new T.Vector2();
    let brushStrength = 0;
    let brushActive = false;
    let draggingWater = false;
    let crossing;
    const gleam = detail ? null : sparkle(1, '#ffdf96');
    if (gleam) {
      gleam.renderOrder = 7;
      scene.add(gleam);
    }
    let detailAngle = 0;
    let pageVisible = true;
    let slowFrames = 0;
    let resolutionScale = 1;
    const waterPoint = new T.Vector3();

    const shotLayouts = [
      { x: .13, y: .25, z: 0, scale: .87, mobileY: .07, mobileScale: .63 },
      { x: .04, y: 0, z: -1, scale: 1, mobileY: .19, mobileScale: .74 },
      { x: 0, y: -.21, z: 0, scale: 1.17, mobileY: .07, mobileScale: .64 },
      { x: -.10, y: .37, z: 0, scale: .81, mobileY: .46, mobileScale: .68 },
      { x: -1.8, y: .20, z: 0, scale: .98, mobileY: .68, mobileScale: .54 },
      { x: 0, y: .22, z: 0, scale: 1.06, mobileY: .46, mobileScale: .68 },
      { x: 3.51, y: -1.69, z: -.08, scale: .86, mobileY: -1.45, mobileScale: .51 },
      { x: -1.14, y: .52, z: -.25, scale: .42, mobileY: .11, mobileScale: .40 }
    ];

    function schedule() {
      if (frame === undefined && !lost && !document.hidden && pageVisible) frame = requestAnimationFrame(draw);
    }

    function size() {
      const { width, height } = canvas.getBoundingClientRect();
      if (!width || !height) return;
      narrow = width < 760;
      // Leave room below the canopy for the project directory on short phones.
      shotLayouts[4].mobileY = height < 660 ? 1.02 : .68;
      shotLayouts[4].mobileScale = height < 660 ? .38 : .54;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(resolutionScale * Math.min(devicePixelRatio || 1, detail || narrow ? 1.35 : 1.48));
      renderer.setSize(width, height, false);
      if (background) {
        worlds[5].optics.aspect.value = camera.aspect;
        background.uniforms.aspect.value = camera.aspect;
        background.uniforms.narrow.value = Number(narrow);
        // On smaller screens leave the top row free for the navigation buttons.
        const headerSpace = width >= 1400 ? 12 : narrow ? 58 : 74;
        background.uniforms.topTitleY.value = 1-Math.max(.10, headerSpace/height + (narrow ? .067 : .086));
        optics.uniforms.aspect.value = camera.aspect;
      }
      schedule();
    }

    function animateWorld(world, index, shot, now) {
      const { group, spinner, speed } = world;
      const distance = index - shot;
      const fade = 1 - Math.min(1, Math.abs(distance));
      group.visible = fade > .135;
      if (!group.visible) return;

      const placement = shotLayouts[index];
      const mobileX = index === 6 ? .95 : index === 7 ? -.64 : 0;
      const y = narrow ? placement.mobileY : placement.y;
      const drift = index >= 3 && index <= 6 ? Math.sin(now * .86 + index) * .038 : 0;
      const scale = (narrow ? placement.mobileScale : placement.scale) * Math.pow(fade, .77);
      group.position.set((narrow ? mobileX : placement.x) + distance * 2.73,
        y + drift - distance * .30, placement.z - Math.abs(distance) * 3.71);
      group.scale.setScalar(scale);
      if (index !== 1 && index !== 2) {
        const interactive = index >= 3 && index <= 6;
        group.rotation.y = (index === 0 ? -.035 : -.25) + Math.sin(now * .24) * .19
          + gaze.x * (interactive ? .26 : .06) + distance * .49;
        group.rotation.x = interactive ? -gaze.y * .12 : 0;
      }
      if (spinner) {
        if (index === 4 || index === 5) spinner.rotation.y = now * speed;
        else spinner.rotation.z = now * speed + .04;
      }
      if (world.time) world.time.value = now;
    }

    function resetPointer() {
      pointer.set(0, 0);
      brushActive = false;
      draggingWater = false;
    }

    function updatePointer(elapsed) {
      const trail = background.uniforms.wake.value;
      if (motion.matches) {
        gaze.set(0, 0);
        brushStrength = 0;
        trail.forEach(point => { point.z = 0; });
        return;
      }
      gaze.lerp(pointer, 1 - Math.exp(-7 * elapsed));
      const follow = 1 - Math.exp(-13 * elapsed);
      for (let i = trail.length - 1; i > 0; i--) trail[i].lerp(trail[i-1], follow);
      trail[0].set(brush.x, brush.y, brushStrength);
      brushStrength *= Math.exp(-2.7 * elapsed);
    }

    function poseScene(shot) {
      const ease = T.MathUtils.smoothstep;
      const t = openingTime;
      const film = shot < 3;
      // Change underwater and night-sky environments behind the opaque crossings.
      const environment = !film ? shot : t < 3.52 ? 0 : t < 3.91 ? 2 * ease(t, 3.52, 3.91) :
        2 + ease(t, 10.51, 11.65);
      const lower = Math.floor(environment);
      const upper = Math.min(backgrounds.length - 1, lower + 1);
      const fraction = environment - lower;
      const a = backgrounds[lower];
      const b = backgrounds[upper];
      const u = background.uniforms;
      for (const field of colorFields) u[field].value.lerpColors(a[field], b[field], fraction);
      for (const field of scalarFields) u[field].value = T.MathUtils.lerp(a[field], b[field], fraction);
      const ending = ease(shot, 6, 7);
      u.emergence.value = ease(ending,.40,.91);
      u.spray.value = ease(ending,.69,1.);
      if (shot > 6) {
        u.night.value = ease(ending,.19,.56);
        u.aerial.value = 1.-u.night.value;
      }
      u.line.value += narrow ? .05 * Math.max(0, 1 - environment) - .22 * u.night.value : 0;
      u.sun.value.set(T.MathUtils.lerp(a.sun[0], b.sun[0], fraction), T.MathUtils.lerp(a.sun[1], b.sun[1], fraction));
      u.titleA.value = background.titles[lower];
      u.titleB.value = background.titles[upper];
      u.titleBlend.value = T.MathUtils.smoothstep(fraction, .17, .85);
      u.titleReveal.value = 1;
      u.time.value = time;
      u.chapter.value = environment;
      const interactive = !motion.matches && !film && shot >= 3 && shot <= 6;
      u.gaze.value.copy(gaze).multiplyScalar(interactive ? 1 : 0);

      worlds.forEach((world, index) => {
        if (world) animateWorld(world, index, film ? (t < 3.65 ? 0 : t < 10.53 ? 2 : 3) : shot, time);
      });
      const cameraY = narrow ? .32 : .67;
      camera.position.set(gaze.x * (interactive ? .66 : .16) + .11 * Math.sin(shot * 1.35),
        cameraY + (interactive ? gaze.y * .38 : 0), 10.3 - Math.sin(shot * Math.PI) * .17);
      camera.lookAt(interactive ? gaze.x * .14 : 0, (narrow ? -.10 : .45) + (interactive ? gaze.y * .07 : 0), 0);
      nightReflection.mesh.visible = shot > 6 && u.emergence.value > .005;
      if (shot >= 6) {
        camera.updateMatrixWorld();
        const viewHeight = 2*camera.position.z*Math.tan(camera.fov*Math.PI/360);
        const place = (group, x, y, scale) => {
          group.position.set(x*2-1,y*2-1,.5).unproject(camera).sub(camera.position);
          group.position.multiplyScalar(-camera.position.z/group.position.z).add(camera.position);
          group.scale.setScalar(scale*viewHeight);
        };
        const astronaut = worlds[7];
        astronaut.group.visible = nightReflection.mesh.visible;
        if (astronaut.group.visible) {
          const rise = u.emergence.value;
          const base = .61-.165*rise;
          const width = Math.min(.73,1.31/camera.aspect)*(.65+.35*rise);
          const height = Math.min(.205,width*camera.aspect*.29);
          const x = .5-width*.14;
          const scale = Math.min(.105,width*camera.aspect*.12)*rise;
          const seat = base+height*(rise-.14);
          place(astronaut.group,x,seat,scale);
          astronaut.group.rotation.set(-.035,-.13,0);
          astronaut.arm.rotation.z = -.14+Math.sin(time*2.8)*.24;
          place(nightReflection.mesh,x,base-(seat-base)*.84,scale);
          nightReflection.mesh.rotation.copy(astronaut.group.rotation);
          nightReflection.mesh.scale.y *= -.84;
          reflectedArm.rotation.copy(astronaut.arm.rotation);
          nightReflection.line.value = base;
          nightReflection.time.value = time;
        }
      }
      gleam.visible = shot === 4 && brushStrength > .01;
      if (gleam.visible) {
        camera.updateMatrixWorld();
        // Project onto a plane in front of the canopy so the glow stays under the cursor.
        gleam.position.set(brush.x*2-1, brush.y*2-1, .5).unproject(camera).sub(camera.position);
        gleam.position.multiplyScalar((3.2-camera.position.z)/gleam.position.z).add(camera.position);
        gleam.scale.setScalar(.48 + .52 * brushStrength);
        gleam.material.opacity = brushStrength * .80;
      }
      const shore = worlds[0].group;
      optics.mesh.visible = film && !motion.matches &&
        ((t > 3.28 && t < 4.34) || (t > 9.52 && t < 13.35));
      optics.uniforms.seconds.value = t;
      if (film && t < 3.91) {
        const approach = ease(t, .12, 2.95);
        const pitch = ease(t, 2.65, 3.60);
        const lift = motion.matches ? 0 : ease(t,.35,.96) * (1-ease(t,2.39,2.94));
        const wave = Math.sin(tau*2*ease(t,.96,2.39));
        for (const { shoulder, elbow } of shoreArms) {
          shoulder.rotation.z = -lift * (1.78 + .13*wave);
          elbow.rotation.z = -lift * (1.05 + .53*wave);
        }
        camera.position.z -= approach * 3.5;
        camera.position.y -= .33 * approach;
        camera.lookAt(0, (narrow ? -.1 : .45) - .16 * approach - 4.65 * pitch, 0);
        u.line.value += .58 * pitch - .045 * approach;
        u.sun.value.y += .58 * pitch - .044 * approach;
      }
      if (film && t >= 3.65 && t < 10.53) {
        const arrival = ease(t, 3.85, 4.65);
        const depart = ease(t, 6.2, 9.45);
        const school = worlds[2];
        school.swimTime.value = time * .51 + t * .52;
        school.spinner.rotation.set(.27 + .22 * Math.sin(time * .23), -.25 + .39 * (t - 4),
          -.41 + .20 * Math.sin(t * .89));
        school.spinner.position.set(1.04 + 4.65 * depart, .43 - .34 * depart, -.74 - 5.8 * depart);
        school.spinner.scale.setScalar(.86 - .27 * depart);
        school.bank.position.x = -7.1 - 4.2 * depart;
        school.jellyfish.position.y = .34 * Math.sin(time * .55);
        camera.position.z -= 2.35 * (1 - arrival);
        camera.lookAt(-.38 * (1 - arrival), (narrow ? -.10 : .45) - .79 * (1 - arrival), 0);
        u.line.value = 1.04;
        u.light.value.multiplyScalar(.68 - .49 * depart);
        u.floor.value.multiplyScalar(.91 - .53 * depart);
      }
      if (film && t >= 10.53) {
        // The destination grows out of the vapor along the same optical axis.
        const arrival = ease(t, 12.52, 13.45);
        worlds[3].group.scale.multiplyScalar(.12 + .88 * arrival);
        u.titleBlend.value = 1;
        u.titleB.value = background.titles[3];
        u.titleReveal.value = ease(t, 12.78, 13.26);
      }
      reflection.mesh.visible = shore.visible;
      if (shore.visible) {
        const waterHeight = shore.position.y - .27 * shore.scale.y;
        reflection.mesh.position.copy(shore.position);
        reflection.mesh.position.y = waterHeight * 2 - shore.position.y;
        reflection.mesh.rotation.copy(shore.rotation);
        reflection.mesh.scale.copy(shore.scale);
        reflection.mesh.scale.y *= -1;
        camera.updateMatrixWorld();
        waterPoint.set(shore.position.x, waterHeight, shore.position.z).project(camera);
        reflection.line.value = waterPoint.y * .5 + .5;
        reflection.time.value = time;
      }
    }

    function draw(now) {
      frame = undefined;
      if (lost || document.hidden || !pageVisible) return;
      const frameTime = Math.max(0, (now - (last || now)) / 1000);
      const elapsed = Math.min(.08, frameTime);
      if (!detail && !motion.matches && resolutionScale > .65) {
        slowFrames = frameTime > .085 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
        if (slowFrames >= 5) {
          resolutionScale = Math.max(.65, resolutionScale * .84);
          slowFrames = 0;
          size();
        }
      }
      last = now;
      if (!motion.matches) time += elapsed;

      if (detail) {
        const world = worlds[start];
        const group = world.group;
        camera.position.set(0, .15, 8.9);
        camera.lookAt(0, .10, 0);
        group.scale.setScalar(start === 6 ? 1.52 : 1);
        group.position.y = start === 4 ? .02 : 0;
        group.rotation.y = -.26 + detailAngle + Math.sin(time * .30) * .22;
        if (world.spinner) world.spinner.rotation.z = time * world.speed;
        if (world.time) world.time.value = time;
      } else {
        current.relax(motion.matches ? Infinity : frameTime);
        updatePointer(elapsed);
        const chapter = Math.floor(progress);
        const fraction = progress - chapter;
        if (!motion.matches && chapter >= 3 && chapter < 6 && fraction > .001 && fraction < .999) {
          if (!crossing) crossing = chapterCrossing(renderer, scene, camera);
          crossing(chapter, fraction, time, poseScene);
          canvas.dataset.ready = 'true';
          schedule();
          return;
        }
        poseScene(progress);
      }
      const ramp = T.MathUtils.smoothstep;
      const t = openingTime;
      const rush = !detail && !motion.matches && progress < 3
        ? .33 * ramp(t, 3.01, 3.54) * (1 - ramp(t, 3.96, 4.51))
          + .24 * ramp(t, 12.39, 12.83) * (1 - ramp(t, 12.97, 13.35))
        : 0;
      if (rush > .004) renderRush(rush);
      else renderer.render(scene, camera);
      canvas.dataset.ready = 'true';
      if (!motion.matches) schedule();
    }

    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      lost = true;
      canvas.style.visibility = 'hidden';
    });
    canvas.addEventListener('webglcontextrestored', () => {
      lost = false;
      canvas.style.visibility = '';
      size();
    });
    if (detail && window.IntersectionObserver) {
      new IntersectionObserver(entries => {
        pageVisible = entries[0].isIntersecting;
        schedule();
      }).observe(canvas);
    }
    window.addEventListener('resize', size);
    if (!detail) {
      window.addEventListener('pointermove', event => {
        if (motion.matches || event.pointerType !== 'mouse' ||
            document.documentElement.classList.contains('intro-open') || document.querySelector('.site-menu[open]')) {
          resetPointer();
          return;
        }
        const x = event.clientX / innerWidth;
        const y = 1 - event.clientY / innerHeight;
        const horizon = .71 + .035*background.uniforms.emergence.value;
        const overWater = progress >= 5.5 && (progress < 6.5 || y < horizon);
        if (overWater && draggingWater) current.drag(brush.x,brush.y,x,y,camera.aspect);
        draggingWater = overWater;
        pointer.set(x*2-1, y*2-1);
        const distance = Math.hypot((x-brush.x)*camera.aspect, y-brush.y);
        if (!brushActive || brushStrength < .005) {
          background.uniforms.wake.value.forEach(point => point.set(x,y,0));
        }
        brushStrength = Math.min(1, brushStrength + (brushActive ? distance*9 : .22));
        brush.set(x, y);
        brushActive = true;
      }, { passive: true });
      document.addEventListener('pointerleave', resetPointer);
      window.addEventListener('blur', resetPointer);
      motion.addEventListener('change', resetPointer);
    }
    document.addEventListener('visibilitychange', schedule);
    motion.addEventListener('change', schedule);
    size();

    return {
      setProgress(value, seconds = 13.45) {
        if (!detail && ((progress >= 5.5 && progress < 6.5) !== (value >= 5.5 && value < 6.5))) {
          resetPointer();
          current.relax(Infinity);
        }
        progress = T.MathUtils.clamp(value, 0, backgrounds.length - 1);
        openingTime = seconds;
        schedule();
      },
      rotate(amount) {
        detailAngle += amount;
        schedule();
      }
    };
  }

  window.ResumeScene = { create };
})();
