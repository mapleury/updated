// ========================= UTIL =========================
const $ = (sel) => document.querySelector(sel);
const rand = (a, b) => a + Math.random() * (b - a);

// ========================= STAGE 1: BOOT =========================
(function boot(){
  const fill = $('#bootBarFill');
  const pct  = $('#bootPct');
  const duration = 4200; // ms
  const start = performance.now();

  function tick(now){
    const elapsed = now - start;
    const p = Math.min(1, elapsed / duration);
    const val = Math.floor(p * 100);
    fill.style.width = val + '%';
    pct.textContent = val + '%';
    if (p < 1){
      requestAnimationFrame(tick);
    } else {
      setTimeout(runDissolveTransition, 200);
    }
  }
  requestAnimationFrame(tick);
})();

// ========================= STAGE: DARK PIXEL DISSOLVE TRANSITION =========================
// Same dark background throughout -- no white flash. Grid tiles fade out
// with a soft accent glow, spreading from the center, revealing the greeting underneath.
function runDissolveTransition(){
  const bootScreen = $('#boot-screen');
  const canvas = $('#dissolveCanvas');
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  canvas.style.display = 'block';
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  ctx.scale(dpr, dpr);

  bootScreen.classList.add('fade-out');

  const cell = 34;
  const cols = Math.ceil(window.innerWidth / cell);
  const rows = Math.ceil(window.innerHeight / cell);
  const cx = cols / 2, cy = rows / 2;
  const cells = [];
  let maxDist = 0;
  for (let y = 0; y < rows; y++){
    for (let x = 0; x < cols; x++){
      const d = Math.hypot(x - cx, y - cy);
      maxDist = Math.max(maxDist, d);
      cells.push({ x, y, d });
    }
  }

  const totalDuration = 1100;
  const start = performance.now();

  function draw(now){
    const elapsed = now - start;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.fillStyle = '#0b0d17';
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);

    for (const c of cells){
      const delay = (c.d / maxDist) * (totalDuration * 0.6);
      const localP = Math.max(0, Math.min(1, (elapsed - delay) / (totalDuration * 0.4)));
      const glow = Math.sin(localP * Math.PI); // fades in then out
      if (glow > 0.02){
        ctx.fillStyle = `rgba(155,159,247,${glow * 0.35})`;
        ctx.fillRect(c.x * cell, c.y * cell, cell - 2, cell - 2);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.03)';
      ctx.strokeRect(c.x * cell, c.y * cell, cell, cell);
    }

    if (elapsed < totalDuration + (totalDuration * 0.6)){
      requestAnimationFrame(draw);
    } else {
      canvas.style.display = 'none';
      bootScreen.remove();
      startGreetingStage();
    }
  }
  requestAnimationFrame(draw);
}

// ========================= STAGE 2: GREETING =========================
function startGreetingStage(){
  const field = $('#sparkleField');
  for (let i = 0; i < 20; i++){
    const s = document.createElement('div');
    s.className = 'sparkle';
    s.style.left = rand(5, 95) + '%';
    s.style.top = rand(10, 90) + '%';
    s.style.animationDelay = rand(0, 3) + 's';
    s.style.animationDuration = rand(2.4, 4) + 's';
    field.appendChild(s);
  }
  setupRulesScrollReveal();
}

// ========================= STAGE 3: RULES SCROLL REVEAL =========================
// Greeting -> Rules is a normal, natural scroll -- there is nothing further down
// the document to accidentally skip to, since the race/victory/final stages
// live outside the scroll flow and only appear when explicitly unlocked below.
function setupRulesScrollReveal(){
  const panel = $('#rulesPanel');
  const heartsField = $('#heartsField');

  let heartsSpawned = false;
  function spawnHearts(){
    if (heartsSpawned) return;
    heartsSpawned = true;
    for (let i = 0; i < 12; i++){
      const h = document.createElement('div');
      h.className = 'pixel-heart';
      h.textContent = '♥';
      h.style.left = rand(2, 92) + '%';
      h.style.animationDelay = rand(0, 5) + 's';
      h.style.animationDuration = rand(4.5, 7) + 's';
      heartsField.appendChild(h);
    }
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting){
        panel.classList.add('in-view');
        spawnHearts();
      }
    });
  }, { threshold: 0.3 });
  observer.observe(panel);
}

// ========================= STAGE LOCK CONTROLLER =========================
// Only one gated overlay stage is ever unlocked/visible at a time.
// Each stage is only shown after the previous one is explicitly completed.
const overlayStages = ['race-stage', 'victory-stage', 'final-stage'];
function showOverlayStage(id){
  overlayStages.forEach(sid => {
    document.getElementById(sid).classList.toggle('active', sid === id);
  });
  document.body.style.overflow = 'hidden';
}

// ========================= STAGE 3 -> 4: PROCEED BUTTON =========================
$('#proceedBtn').addEventListener('click', () => {
  showOverlayStage('race-stage');
  setTimeout(startRaceSequence, 500);
});

// ========================= STAGE 4: RACE MINI-GAME =========================
let raceStarted = false;
function startRaceSequence(){
  if (raceStarted) return;
  raceStarted = true;

  const canvas = $('#raceCanvas');
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const overlay = $('#countdownOverlay');
  const boostBtn = $('#boostBtn');

  const trackY = H * 0.55;
  const laneGap = 60;

  // calm dark-pixel palette for the cars: soft periwinkle player, muted slate rival
  const player = { x: 40, y: trackY - laneGap/2, speed: 0, baseSpeed: 3.2, body: '#D72631', trim: '#141726', smoke: [] };
  const rival  = { x: 40, y: trackY + laneGap/2, speed: 0, baseSpeed: 2.7, body: '#5c6079', trim: '#dfe1f2', smoke: [] };

  const finishX = W - 90;
  let boosting = false;
  boostBtn.addEventListener('click', () => { boosting = true; setTimeout(()=> boosting = false, 220); });

  function drawTrack(offset){
    ctx.fillStyle = '#10131f';
    ctx.fillRect(0,0,W,H);
    // faint pixel stars in the sky
    ctx.fillStyle = 'rgba(240,207,110,0.5)';
    for (let i=0;i<10;i++){
      const sx = (i*97) % W;
      const sy = 14 + (i*53) % 60;
      ctx.fillRect(sx, sy, 3, 3);
    }
    // road
    ctx.fillStyle = '#181c2e';
    ctx.fillRect(0, trackY - laneGap - 30, W, laneGap*2 + 60);
    // lane dashes scrolling
    ctx.fillStyle = '#9b9ff7';
    const dashW = 24, gap = 20, total = dashW+gap;
    let start = -((offset) % total);
    for (let x = start; x < W; x += total){
      ctx.fillRect(x, trackY - 3, dashW, 5);
    }
    // border edges
    ctx.fillStyle = '#2e3350';
    ctx.fillRect(0, trackY - laneGap - 30, W, 4);
    ctx.fillRect(0, trackY + laneGap + 26, W, 4);
  }

  function drawCar(car){
    ctx.save();
    ctx.translate(car.x, car.y);
    if (car.speed > car.baseSpeed + 0.5){
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      for (let i=0;i<3;i++) ctx.fillRect(-18 - i*10, -4 + i*4, 10, 3);
    }
    const blockSize = 4;
    const pattern = [
      "  1111  ",
      " 111111 ",
      "22222222",
      "22222222",
      "2 2222 2",
    ];
    for (let r=0;r<pattern.length;r++){
      for (let c=0;c<pattern[r].length;c++){
        const ch = pattern[r][c];
        if (ch === ' ') continue;
        ctx.fillStyle = ch === '1' ? '#eef0fb' : (ch==='2' ? car.body : car.trim);
        ctx.fillRect(c*blockSize, r*blockSize, blockSize, blockSize);
      }
    }
    ctx.fillStyle = '#0b0d17';
    ctx.fillRect(2, pattern.length*blockSize-2, 4, 4);
    ctx.fillRect(24, pattern.length*blockSize-2, 4, 4);
    ctx.restore();

    car.smoke.forEach((s) => {
      ctx.fillStyle = `rgba(255,255,255,${s.life * 0.4})`;
      ctx.fillRect(car.x - 6 + s.x, car.y + 14 + s.y, 4, 4);
      s.x -= 1.5; s.y += rand(-0.3,0.3); s.life -= 0.03;
    });
    car.smoke = car.smoke.filter(s => s.life > 0);
    if (Math.random() < 0.5) car.smoke.push({x:0,y:0,life:1});
  }

  function runCountdown(cb){
    const steps = ['3','2','1','GO!'];
    let i = 0;
    overlay.classList.add('show');
    function step(){
      overlay.textContent = steps[i];
      overlay.classList.remove('countdown-pop');
      void overlay.offsetWidth;
      overlay.classList.add('countdown-pop');
      i++;
      if (i < steps.length){
        setTimeout(step, 800);
      } else {
        setTimeout(() => { overlay.classList.remove('show'); cb(); }, 700);
      }
    }
    step();
  }

  let offset = 0;
  let finished = false;
  function loop(){
    if (finished) return;
    offset += Math.max(player.speed, rival.speed);

    const playerTarget = player.baseSpeed + (boosting ? 2.2 : 0) + Math.sin(offset*0.02)*0.3;
    const rivalTarget = rival.baseSpeed + Math.sin(offset*0.03 + 1)*0.3;
    player.speed += (playerTarget - player.speed) * 0.08;
    rival.speed  += (rivalTarget - rival.speed) * 0.08;

    player.progress = (player.progress || 0) + player.speed;
    rival.progress  = (rival.progress || 0) + rival.speed;

    const raceLength = 2600;
    const pP = Math.min(1, player.progress / raceLength);
    const pR = Math.min(1, rival.progress / raceLength);

    player.x = 60 + pP * (finishX - 60 - 40);
    rival.x  = 60 + pR * (finishX - 60 - 60); // rival slightly capped so player noses ahead

    drawTrack(offset);

    const flag = 12;
    for (let i=0;i<H/flag;i++){
      ctx.fillStyle = i % 2 === 0 ? '#0b0d17' : '#eef0fb';
      ctx.fillRect(finishX, i*flag, 10, flag);
    }

    drawCar(rival);
    drawCar(player);

    if (pP >= 1 && !finished){
      finished = true;
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(finishX-80, player.y+16, 70, 4);
      setTimeout(() => goToVictory(), 500);
      return;
    }
    requestAnimationFrame(loop);
  }

  runCountdown(() => { drawTrack(0); requestAnimationFrame(loop); });
}

// ========================= STAGE 5: VICTORY =========================
function goToVictory(){
  showOverlayStage('victory-stage');
  launchConfetti();
}

function launchConfetti(){
  const canvas = $('#confettiCanvas');
  const parent = canvas.parentElement;
  const resize = () => { canvas.width = parent.clientWidth; canvas.height = parent.clientHeight; };
  resize();
  const ctx = canvas.getContext('2d');
  const colors = ['#9b9ff7', '#f0cf6e', '#f3a8c6', '#eef0fb'];
  const pieces = Array.from({length: 80}, () => ({
    x: rand(0, canvas.width), y: rand(-canvas.height, 0),
    size: rand(4, 7), speed: rand(1.4, 3.6), drift: rand(-1, 1),
    color: colors[Math.floor(rand(0, colors.length))], rot: rand(0, Math.PI*2)
  }));
  let frames = 0;
  function tick(){
    ctx.clearRect(0,0,canvas.width, canvas.height);
    pieces.forEach(p => {
      p.y += p.speed; p.x += p.drift; p.rot += 0.05;
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size/2, -p.size/2, p.size, p.size);
      ctx.restore();
      if (p.y > canvas.height + 20){ p.y = -20; p.x = rand(0, canvas.width); }
    });
    frames++;
    if (frames < 240) requestAnimationFrame(tick);
    else ctx.clearRect(0,0,canvas.width,canvas.height);
  }
  tick();
}

// ========================= VIDEO MODAL =========================
const videoModal = $('#videoModal');
const video = $('#birthdayVideo');
const fallback = $('#videoFallback');

$('#viewVideoBtn').addEventListener('click', () => {
  videoModal.classList.add('show');
  video.currentTime = 0;
  video.play().catch(() => { fallback.classList.add('show'); });
});
$('#laterBtn').addEventListener('click', goToFinal);
$('#closeModalBtn').addEventListener('click', () => {
  videoModal.classList.remove('show');
  video.pause();
});
video.addEventListener('error', () => fallback.classList.add('show'));
video.addEventListener('ended', () => {
  videoModal.classList.remove('show');
  goToFinal();
});

// ========================= STAGE 6: FINAL =========================
function goToFinal(){
  showOverlayStage('final-stage');
}

function showEnding(){
  $('#finalPanel').style.display = 'none';
  const ending = $('#endingMessage');
  ending.classList.add('show');
  launchEndingEffects();
}
$('#firstBtn').addEventListener('click', showEnding);
$('#secondBtn').addEventListener('click', showEnding);

function launchEndingEffects(){
  const canvas = $('#endingCanvas');
  const parent = canvas.parentElement;
  const resize = () => { canvas.width = parent.clientWidth; canvas.height = parent.clientHeight; };
  resize();
  const ctx = canvas.getContext('2d');
  const items = Array.from({length: 50}, () => ({
    x: rand(0, canvas.width), y: rand(0, canvas.height),
    size: rand(6, 12), speed: rand(0.5, 1.4),
    heart: Math.random() < 0.5
  }));
  let frames = 0;
  function tick(){
    ctx.clearRect(0,0,canvas.width, canvas.height);
    items.forEach(p => {
      p.y -= p.speed;
      if (p.y < -20){ p.y = canvas.height + 20; p.x = rand(0, canvas.width); }
      ctx.font = p.size + 'px monospace';
      ctx.fillStyle = p.heart ? '#f3a8c6' : '#f0cf6e';
      ctx.fillText(p.heart ? '♥' : '★', p.x, p.y);
    });
    frames++;
    if (frames < 600) requestAnimationFrame(tick);
  }
  tick();
}

window.addEventListener('resize', () => {
  const c1 = $('#confettiCanvas'); if (c1 && c1.parentElement){ c1.width = c1.parentElement.clientWidth; c1.height = c1.parentElement.clientHeight; }
  const c2 = $('#endingCanvas'); if (c2 && c2.parentElement){ c2.width = c2.parentElement.clientWidth; c2.height = c2.parentElement.clientHeight; }
});