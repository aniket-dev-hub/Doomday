const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const waveEl = document.getElementById("wave");
const healthEl = document.getElementById("health");
const overlay = document.getElementById("overlay");
const titleEl = document.getElementById("title");
const subtitleEl = document.getElementById("subtitle");
const startBtn = document.getElementById("startBtn");
const audioToggle = document.getElementById("audioToggle");
const audioStateEl = document.getElementById("audioState");

function loadSprite(paths) {
    const img = new Image();
    let i = 0;
    img.onerror = () => {
        i++;
        if (i < paths.length) {
            img.src = paths[i];
        }
    };
    img.src = paths[0];
    return img;
}

const shipImg = loadSprite(["assets/4d.png"]);
const spaceImg = loadSprite([
    "assets/Mini Pixel Pack 3/Space_BG (2 frames) (64 x 64).png"
]);
const enemySprites = [
    loadSprite(["assets/Mini Pixel Pack 3/Enemies/Alan (16 x 16).png"]),
    loadSprite(["assets/Mini Pixel Pack 3/Enemies/Bon_Bon (16 x 16).png"]),
    loadSprite(["assets/Mini Pixel Pack 3/Enemies/Lips (16 x 16).png"])
];
const laserImg = loadSprite([
    "assets/Mini Pixel Pack 3/Projectiles/Player_beam (16 x 16).png",
    "assets/Mini Pixel Pack 3/Player_beam (16 x 16).png"
]);
const boltImg = loadSprite([
    "assets/Mini Pixel Pack 3/Projectiles/Enemy_projectile (16 x 16).png",
    "assets/Mini Pixel Pack 3/Enemy_projectile (16 x 16).png"
]);
const boomImg = loadSprite([
    "assets/Mini Pixel Pack 3/Effects/Explosion (16 x 16).png",
    "assets/Mini Pixel Pack 3/Explosion (16 x 16).png"
]);

let audioCtx = null;
let muted = false;
let musicLoop = null;
let step = 0;

const lead = [
    261.63, 0, 392.00, 392.00, 440.00, 392.00, 329.63, 0,
    293.66, 0, 440.00, 440.00, 493.88, 440.00, 392.00, 0,
    329.63, 0, 523.25, 523.25, 587.33, 523.25, 493.88, 392.00,
    440.00, 493.88, 523.25, 0, 392.00, 0, 0, 0
];

const bass = [
    130.81, 130.81, 196.00, 130.81, 130.81, 130.81, 196.00, 130.81,
    146.83, 146.83, 220.00, 146.83, 146.83, 146.83, 220.00, 146.83,
    164.81, 164.81, 246.94, 164.81, 164.81, 164.81, 246.94, 164.81,
    174.61, 196.00, 261.63, 196.00, 130.81, 130.81, 130.81, 0
];

function setupAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === "suspended") {
        audioCtx.resume();
    }
}

function beep(freq, time, type, vol) {
    if (muted || !audioCtx || freq <= 0) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + time);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + time);
}

function startMusic() {
    setupAudio();
    stopMusic();
    step = 0;
    musicLoop = setInterval(() => {
        if (!running || muted) return;
        const i = step % lead.length;
        beep(lead[i], 0.16, "square", 0.04);
        beep(bass[i], 0.16, "triangle", 0.055);
        step++;
    }, 165);
}

function stopMusic() {
    if (musicLoop) {
        clearInterval(musicLoop);
        musicLoop = null;
    }
}

function laserSound() {
    if (muted || !audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(840, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.075);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
}

function boomSound() {
    if (muted || !audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.2);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
}

function toggleMute() {
    muted = !muted;
    audioStateEl.textContent = muted ? "OFF" : "ON";
}

audioToggle.addEventListener("click", toggleMute);

let running = false;
let score = 0;
let wave = 1;
let hull = 100;
let bgY = 0;
let tick = 0;
let lastShot = 0;
let spawnTimer = 25;
let lastSpawnX = 400;
let kills = 0;
let invuln = 0;

const keys = {};
const player = {
    x: 372,
    y: 505,
    w: 56,
    h: 56,
    speed: 6
};

let bullets = [];
let enemies = [];
let enemyShots = [];
let booms = [];

window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (e.code === "KeyM") {
        toggleMute();
    }
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code) && running) {
        e.preventDefault();
    }
});

window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
});

function spawnEnemy() {
    let x = 40 + Math.random() * 680;
    let tries = 0;
    while (Math.abs(x - lastSpawnX) < 120 && tries < 10) {
        x = 40 + Math.random() * 680;
        tries++;
    }
    lastSpawnX = x;

    const kind = Math.floor(Math.random() * enemySprites.length);
    const speed = 1.9 + Math.random() * 1.3 + wave * 0.18;
    const drift = (Math.random() - 0.5) * 1.2;

    enemies.push({
        x,
        y: -48,
        w: 44,
        h: 44,
        vx: drift,
        vy: speed,
        sprite: enemySprites[kind],
        points: (kind + 1) * 100,
        fireTimer: 55 + Math.floor(Math.random() * 75),
        seed: Math.floor(Math.random() * 20)
    });
}

function shoot() {
    const now = performance.now();
    if (now - lastShot < 150) return;
    lastShot = now;

    bullets.push({
        x: player.x + player.w / 2 - 8,
        y: player.y - 10,
        w: 16,
        h: 28,
        speed: 10.5
    });
    laserSound();
}

function startGame() {
    score = 0;
    wave = 1;
    hull = 100;
    kills = 0;
    invuln = 0;
    player.x = 372;
    player.y = 505;
    bullets = [];
    enemies = [];
    enemyShots = [];
    booms = [];
    spawnTimer = 18;

    updateHud();
    overlay.classList.add("hidden");
    running = true;
    startMusic();
}

function endGame() {
    running = false;
    stopMusic();
    titleEl.textContent = "TIMELINE COLLAPSED // GAME OVER";
    subtitleEl.textContent = `FINAL SCORE: ${score} | WAVE REACHED: ${wave}`;
    startBtn.textContent = "RELAUNCH FANTASTICAR";
    overlay.classList.remove("hidden");
}

function updateHud() {
    scoreEl.textContent = score;
    waveEl.textContent = wave;
    healthEl.textContent = `${Math.max(0, hull)}%`;
}

function bulletHitsEnemy(b, e) {
    return (
        b.x < e.x + e.w &&
        b.x + b.w > e.x &&
        b.y < e.y + e.h &&
        b.y + b.h > e.y
    );
}

function hitsShip(obj) {
    const sx = player.x + 16;
    const sy = player.y + 14;
    const sw = player.w - 32;
    const sh = player.h - 24;
    return (
        obj.x + 4 < sx + sw &&
        obj.x + obj.w - 4 > sx &&
        obj.y + 4 < sy + sh &&
        obj.y + obj.h - 4 > sy
    );
}

function damageShip(amount) {
    if (invuln > 0) return;
    hull -= amount;
    invuln = 45;
    booms.push({ x: player.x + 6, y: player.y + 6, timer: 14 });
    boomSound();
    updateHud();
    if (hull <= 0) {
        endGame();
    }
}

function update() {
    tick++;
    bgY = (bgY + 2.5) % 128;
    if (!running) return;
    if (invuln > 0) invuln--;

    if ((keys["ArrowLeft"] || keys["KeyA"]) && player.x > 8) {
        player.x -= player.speed;
    }
    if ((keys["ArrowRight"] || keys["KeyD"]) && player.x + player.w < 792) {
        player.x += player.speed;
    }
    if ((keys["ArrowUp"] || keys["KeyW"]) && player.y > 220) {
        player.y -= player.speed * 0.85;
    }
    if ((keys["ArrowDown"] || keys["KeyS"]) && player.y + player.h < 592) {
        player.y += player.speed * 0.85;
    }
    if (keys["Space"]) {
        shoot();
    }

    for (let i = bullets.length - 1; i >= 0; i--) {
        bullets[i].y -= bullets[i].speed;
        if (bullets[i].y + bullets[i].h < 0) {
            bullets.splice(i, 1);
        }
    }

    spawnTimer--;
    if (spawnTimer <= 0) {
        spawnEnemy();
        const minGap = Math.max(26, 54 - wave * 3);
        const maxGap = Math.max(48, 94 - wave * 4);
        spawnTimer = minGap + Math.floor(Math.random() * (maxGap - minGap));
    }

    for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        e.x += e.vx;
        e.y += e.vy;

        if (e.x < 16 || e.x + e.w > 784) {
            e.vx *= -1;
        }

        e.fireTimer--;
        if (e.fireTimer <= 0 && e.y > 20 && e.y < 420) {
            e.fireTimer = 95 + Math.floor(Math.random() * 80);
            enemyShots.push({
                x: e.x + e.w / 2 - 7,
                y: e.y + e.h,
                w: 14,
                h: 22,
                speed: 4.3 + wave * 0.25
            });
        }

        if (e.y > 620) {
            enemies.splice(i, 1);
        }
    }

    for (let i = enemyShots.length - 1; i >= 0; i--) {
        enemyShots[i].y += enemyShots[i].speed;
        if (enemyShots[i].y > 620) {
            enemyShots.splice(i, 1);
        }
    }

    for (let i = bullets.length - 1; i >= 0; i--) {
        for (let j = enemies.length - 1; j >= 0; j--) {
            if (bulletHitsEnemy(bullets[i], enemies[j])) {
                score += enemies[j].points;
                kills++;
                if (kills % 12 === 0) {
                    wave++;
                }
                booms.push({ x: enemies[j].x, y: enemies[j].y, timer: 14 });
                boomSound();
                enemies.splice(j, 1);
                bullets.splice(i, 1);
                updateHud();
                break;
            }
        }
    }

    for (let i = enemyShots.length - 1; i >= 0; i--) {
        if (hitsShip(enemyShots[i])) {
            enemyShots.splice(i, 1);
            damageShip(20);
            if (!running) return;
        }
    }

    for (let i = enemies.length - 1; i >= 0; i--) {
        if (hitsShip(enemies[i])) {
            booms.push({ x: enemies[i].x, y: enemies[i].y, timer: 14 });
            enemies.splice(i, 1);
            damageShip(25);
            if (!running) return;
        }
    }

    for (let i = booms.length - 1; i >= 0; i--) {
        booms[i].timer--;
        if (booms[i].timer <= 0) {
            booms.splice(i, 1);
        }
    }
}

function drawSpace() {
    ctx.fillStyle = "#03060c";
    ctx.fillRect(0, 0, 800, 600);

    if (spaceImg.complete && spaceImg.naturalWidth > 0) {
        const tile = 128;
        for (let x = 0; x < 800; x += tile) {
            for (let y = -tile; y < 728; y += tile) {
                ctx.drawImage(spaceImg, 0, 0, 64, 64, x, y + bgY, tile, tile);
            }
        }
    }
}

function drawFrame(img, x, y, w, h, seed) {
    const count = Math.max(1, Math.floor(img.naturalWidth / 16));
    const frame = Math.floor(tick / 10 + seed) % count;
    ctx.drawImage(img, frame * 16, 0, 16, 16, x, y, w, h);
}

function draw() {
    ctx.imageSmoothingEnabled = false;
    drawSpace();

    if (invuln === 0 || Math.floor(invuln / 5) % 2 === 0) {
        if (shipImg.complete && shipImg.naturalWidth > 0) {
            ctx.drawImage(shipImg, player.x, player.y, player.w, player.h);
        } else {
            ctx.fillStyle = "#38bdf8";
            ctx.fillRect(player.x + 14, player.y + 8, player.w - 28, player.h - 12);
        }
    }

    for (let i = 0; i < bullets.length; i++) {
        const b = bullets[i];
        if (laserImg.complete && laserImg.naturalWidth > 0) {
            drawFrame(laserImg, b.x, b.y, b.w, b.h, i);
        } else {
            ctx.fillStyle = "#38bdf8";
            ctx.fillRect(b.x + 5, b.y, 6, b.h);
        }
    }

    for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.sprite.complete && e.sprite.naturalWidth > 0) {
            drawFrame(e.sprite, e.x, e.y, e.w, e.h, e.seed);
        } else {
            ctx.fillStyle = "#22c55e";
            ctx.fillRect(e.x, e.y, e.w, e.h);
        }
    }

    for (let i = 0; i < enemyShots.length; i++) {
        const s = enemyShots[i];
        if (boltImg.complete && boltImg.naturalWidth > 0) {
            drawFrame(boltImg, s.x, s.y, s.w, s.h, i);
        } else {
            ctx.fillStyle = "#ef4444";
            ctx.fillRect(s.x + 4, s.y, 6, s.h);
        }
    }

    for (let i = 0; i < booms.length; i++) {
        const ex = booms[i];
        if (boomImg.complete && boomImg.naturalWidth > 0) {
            const count = Math.max(1, Math.floor(boomImg.naturalWidth / 16));
            const frame = Math.min(count - 1, Math.floor((1 - ex.timer / 14) * count));
            ctx.drawImage(boomImg, frame * 16, 0, 16, 16, ex.x, ex.y, 44, 44);
        } else {
            ctx.fillStyle = "#f97316";
            ctx.fillRect(ex.x, ex.y, 36, 36);
        }
    }
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

startBtn.addEventListener("click", startGame);
loop();