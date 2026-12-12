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
const enemyBoltImg = loadSprite([
    "assets/Mini Pixel Pack 3/Projectiles/Enemy_projectile (16 x 16).png",
    "assets/Mini Pixel Pack 3/Enemy_projectile (16 x 16).png"
]);
const explosionImg = loadSprite([
    "assets/Mini Pixel Pack 3/Effects/Explosion (16 x 16).png",
    "assets/Mini Pixel Pack 3/Explosion (16 x 16).png"
]);

let audioCtx = null;
let muted = false;
let musicTimer = null;
let noteStep = 0;

const leadNotes = [
    261.63, 0, 392.00, 392.00, 440.00, 392.00, 329.63, 0,
    293.66, 0, 440.00, 440.00, 493.88, 440.00, 392.00, 0,
    329.63, 0, 523.25, 523.25, 587.33, 523.25, 493.88, 392.00,
    440.00, 493.88, 523.25, 0, 392.00, 0, 0, 0
];

const bassNotes = [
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

function playTone(freq, duration, waveType, volume) {
    if (muted || !audioCtx || freq <= 0) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = waveType;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration);
}

function startMusic() {
    setupAudio();
    stopMusic();
    noteStep = 0;
    musicTimer = setInterval(() => {
        if (!running || muted) return;
        const idx = noteStep % leadNotes.length;
        playTone(leadNotes[idx], 0.16, "square", 0.045);
        playTone(bassNotes[idx], 0.16, "triangle", 0.06);
        noteStep++;
    }, 170);
}

function stopMusic() {
    if (musicTimer) {
        clearInterval(musicTimer);
        musicTimer = null;
    }
}

function playShootSfx() {
    if (muted || !audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(780, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.08);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
}

function playExplosionSfx() {
    if (muted || !audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(35, now + 0.2);
    gain.gain.setValueAtTime(0.075, now);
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
let health = 100;
let bgScroll = 0;
let lastShot = 0;
let tick = 0;

const keys = {};
const player = {
    x: canvas.width / 2 - 28,
    y: canvas.height - 76,
    w: 56,
    h: 56,
    speed: 6
};

let bullets = [];
let enemies = [];
let enemyBullets = [];
let explosions = [];
let moveDir = 1;

window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (e.code === "KeyM") {
        toggleMute();
    }
    if (e.code === "Space" && running) {
        e.preventDefault();
    }
});

window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
});

function spawnWave(waveNum) {
    enemies = [];
    const rows = Math.min(3 + Math.floor(waveNum / 2), 5);
    const cols = 8;
    const gapX = 76;
    const gapY = 54;
    const startX = 95;
    const startY = 50;

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            enemies.push({
                x: startX + c * gapX,
                y: startY + r * gapY,
                w: 40,
                h: 40,
                sprite: enemySprites[r % enemySprites.length],
                points: (rows - r) * 100
            });
        }
    }
}

function shootLaser() {
    const now = performance.now();
    if (now - lastShot < 180) return;
    lastShot = now;

    bullets.push({
        x: player.x + player.w / 2 - 8,
        y: player.y - 12,
        w: 16,
        h: 28,
        speed: 9.5
    });
    playShootSfx();
}

function startGame() {
    score = 0;
    wave = 1;
    health = 100;
    player.x = canvas.width / 2 - player.w / 2;
    bullets = [];
    enemyBullets = [];
    explosions = [];
    moveDir = 1;

    updateHud();
    spawnWave(wave);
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
    healthEl.textContent = `${Math.max(0, health)}%`;
}

function isColliding(a, b) {
    return (
        a.x < b.x + b.w &&
        a.x + a.w > b.x &&
        a.y < b.y + b.h &&
        a.y + a.h > b.y
    );
}

function update() {
    tick++;
    bgScroll = (bgScroll + 1.5) % 128;
    if (!running) return;

    if ((keys["ArrowLeft"] || keys["KeyA"]) && player.x > 12) {
        player.x -= player.speed;
    }
    if ((keys["ArrowRight"] || keys["KeyD"]) && player.x + player.w < canvas.width - 12) {
        player.x += player.speed;
    }
    if (keys["Space"]) {
        shootLaser();
    }

    for (let i = bullets.length - 1; i >= 0; i--) {
        bullets[i].y -= bullets[i].speed;
        if (bullets[i].y + bullets[i].h < 0) {
            bullets.splice(i, 1);
        }
    }

    let hitEdge = false;
    const speed = 1.15 + wave * 0.22;
    for (let i = 0; i < enemies.length; i++) {
        enemies[i].x += speed * moveDir;
        if (enemies[i].x <= 16 || enemies[i].x + enemies[i].w >= canvas.width - 16) {
            hitEdge = true;
        }
    }

    if (hitEdge) {
        moveDir *= -1;
        for (let i = 0; i < enemies.length; i++) {
            enemies[i].y += 18;
            if (enemies[i].y + enemies[i].h >= player.y) {
                health = 0;
                updateHud();
                endGame();
                return;
            }
        }
    }

    if (enemies.length > 0 && Math.random() < 0.018 + wave * 0.003) {
        const shooter = enemies[Math.floor(Math.random() * enemies.length)];
        enemyBullets.push({
            x: shooter.x + shooter.w / 2 - 6,
            y: shooter.y + shooter.h,
            w: 14,
            h: 22,
            speed: 4.2 + wave * 0.25
        });
    }

    for (let i = enemyBullets.length - 1; i >= 0; i--) {
        enemyBullets[i].y += enemyBullets[i].speed;
        if (enemyBullets[i].y > canvas.height) {
            enemyBullets.splice(i, 1);
        }
    }

    for (let i = bullets.length - 1; i >= 0; i--) {
        for (let j = enemies.length - 1; j >= 0; j--) {
            if (isColliding(bullets[i], enemies[j])) {
                score += enemies[j].points;
                explosions.push({ x: enemies[j].x, y: enemies[j].y, timer: 14 });
                playExplosionSfx();
                enemies.splice(j, 1);
                bullets.splice(i, 1);
                updateHud();
                break;
            }
        }
    }

    for (let i = enemyBullets.length - 1; i >= 0; i--) {
        if (isColliding(enemyBullets[i], player)) {
            enemyBullets.splice(i, 1);
            health -= 25;
            explosions.push({ x: player.x + 8, y: player.y, timer: 14 });
            playExplosionSfx();
            updateHud();
            if (health <= 0) {
                endGame();
                return;
            }
        }
    }

    for (let i = explosions.length - 1; i >= 0; i--) {
        explosions[i].timer--;
        if (explosions[i].timer <= 0) {
            explosions.splice(i, 1);
        }
    }

    if (enemies.length === 0) {
        wave++;
        updateHud();
        spawnWave(wave);
    }
}

function drawSpace() {
    ctx.fillStyle = "#03060c";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (spaceImg.complete && spaceImg.naturalWidth > 0) {
        const tile = 128;
        for (let x = 0; x < canvas.width; x += tile) {
            for (let y = -tile; y < canvas.height + tile; y += tile) {
                ctx.drawImage(spaceImg, 0, 0, 64, 64, x, y + bgScroll, tile, tile);
            }
        }
    }
}

function drawSprite(img, x, y, w, h) {
    const frames = Math.max(1, Math.floor(img.naturalWidth / 16));
    const frame = Math.floor(tick / 12) % frames;
    ctx.drawImage(img, frame * 16, 0, 16, 16, x, y, w, h);
}

function draw() {
    drawSpace();

    if (shipImg.complete && shipImg.naturalWidth > 0) {
        ctx.drawImage(shipImg, player.x, player.y, player.w, player.h);
    } else {
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(player.x + 12, player.y + 8, player.w - 24, player.h - 12);
    }

    for (let i = 0; i < bullets.length; i++) {
        const b = bullets[i];
        if (laserImg.complete && laserImg.naturalWidth > 0) {
            drawSprite(laserImg, b.x, b.y, b.w, b.h);
        } else {
            ctx.fillStyle = "#38bdf8";
            ctx.fillRect(b.x + 5, b.y, 6, b.h);
        }
    }

    for (let i = 0; i < enemies.length; i++) {
        const enemy = enemies[i];
        if (enemy.sprite.complete && enemy.sprite.naturalWidth > 0) {
            drawSprite(enemy.sprite, enemy.x, enemy.y, enemy.w, enemy.h);
        } else {
            ctx.fillStyle = "#22c55e";
            ctx.fillRect(enemy.x, enemy.y, enemy.w, enemy.h);
        }
    }

    for (let i = 0; i < enemyBullets.length; i++) {
        const eb = enemyBullets[i];
        if (enemyBoltImg.complete && enemyBoltImg.naturalWidth > 0) {
            drawSprite(enemyBoltImg, eb.x, eb.y, eb.w, eb.h);
        } else {
            ctx.fillStyle = "#ef4444";
            ctx.fillRect(eb.x + 3, eb.y, 6, eb.h);
        }
    }

    for (let i = 0; i < explosions.length; i++) {
        const ex = explosions[i];
        if (explosionImg.complete && explosionImg.naturalWidth > 0) {
            drawSprite(explosionImg, ex.x, ex.y, 44, 44);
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