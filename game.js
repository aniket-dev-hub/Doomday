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
    let index = 0;
    img.onerror = () => {
        index++;
        if (index < paths.length) {
            img.src = paths[index];
        }
    };
    img.src = paths[0];
    return img;
}

const f4ShipImg = loadSprite(["assets/4d.png"]);
const spaceBgImg = loadSprite([
    "assets/Mini Pixel Pack 3/Space_BG (2 frames) (64 x 64).png"
]);
const enemySprites = [
    loadSprite(["assets/Mini Pixel Pack 3/Enemies/Alan (16 x 16).png"]),
    loadSprite(["assets/Mini Pixel Pack 3/Enemies/Bon_Bon (16 x 16).png"]),
    loadSprite(["assets/Mini Pixel Pack 3/Enemies/Lips (16 x 16).png"])
];
const playerLaserImg = loadSprite([
    "assets/Mini Pixel Pack 3/Projectiles/Player_beam (16 x 16).png",
    "assets/Mini Pixel Pack 3/Player_beam (16 x 16).png"
]);
const enemyLaserImg = loadSprite([
    "assets/Mini Pixel Pack 3/Projectiles/Enemy_projectile (16 x 16).png",
    "assets/Mini Pixel Pack 3/Enemy_projectile (16 x 16).png"
]);
const explosionImg = loadSprite([
    "assets/Mini Pixel Pack 3/Effects/Explosion (16 x 16).png",
    "assets/Mini Pixel Pack 3/Explosion (16 x 16).png"
]);

let audioCtx = null;
let isMuted = false;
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

function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === "suspended") {
        audioCtx.resume();
    }
}

function playTone(freq, duration, type, volume) {
    if (isMuted || !audioCtx || freq <= 0) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration);
}

function startMusic() {
    initAudio();
    stopMusic();
    noteStep = 0;
    musicTimer = setInterval(() => {
        if (!gameRunning || isMuted) return;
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
    if (isMuted || !audioCtx) return;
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
    if (isMuted || !audioCtx) return;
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
    isMuted = !isMuted;
    audioStateEl.textContent = isMuted ? "OFF" : "ON";
}

audioToggle.addEventListener("click", toggleMute);

let gameRunning = false;
let score = 0;
let wave = 1;
let health = 100;
let bgScrollY = 0;
let lastShotTime = 0;

const keys = {};
const player = {
    x: canvas.width / 2 - 28,
    y: canvas.height - 76,
    w: 56,
    h: 56,
    speed: 6
};

let playerBullets = [];
let enemies = [];
let enemyBullets = [];
let explosions = [];
let enemyDirection = 1;

window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (e.code === "KeyM") {
        toggleMute();
    }
    if (e.code === "Space" && gameRunning) {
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
    const spacingX = 76;
    const spacingY = 54;
    const startX = 95;
    const startY = 50;

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            enemies.push({
                x: startX + c * spacingX,
                y: startY + r * spacingY,
                w: 40,
                h: 40,
                sprite: enemySprites[r % enemySprites.length],
                points: (rows - r) * 100
            });
        }
    }
}

function shootPlayerLaser() {
    const now = performance.now();
    if (now - lastShotTime < 170) return;
    lastShotTime = now;

    playerBullets.push({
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
    playerBullets = [];
    enemyBullets = [];
    explosions = [];
    enemyDirection = 1;

    updateHud();
    spawnWave(wave);
    overlay.classList.add("hidden");
    gameRunning = true;
    startMusic();
}

function endGame() {
    gameRunning = false;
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
    bgScrollY = (bgScrollY + 1.5) % 128;
    if (!gameRunning) return;

    if ((keys["ArrowLeft"] || keys["KeyA"]) && player.x > 12) {
        player.x -= player.speed;
    }
    if ((keys["ArrowRight"] || keys["KeyD"]) && player.x + player.w < canvas.width - 12) {
        player.x += player.speed;
    }
    if (keys["Space"]) {
        shootPlayerLaser();
    }

    for (let i = playerBullets.length - 1; i >= 0; i--) {
        playerBullets[i].y -= playerBullets[i].speed;
        if (playerBullets[i].y + playerBullets[i].h < 0) {
            playerBullets.splice(i, 1);
        }
    }

    let hitEdge = false;
    const speed = 1.1 + wave * 0.25;
    for (let i = 0; i < enemies.length; i++) {
        enemies[i].x += speed * enemyDirection;
        if (enemies[i].x <= 15 || enemies[i].x + enemies[i].w >= canvas.width - 15) {
            hitEdge = true;
        }
    }

    if (hitEdge) {
        enemyDirection *= -1;
        for (let i = 0; i < enemies.length; i++) {
            enemies[i].y += 20;
            if (enemies[i].y + enemies[i].h >= player.y) {
                health = 0;
                updateHud();
                endGame();
                return;
            }
        }
    }

    if (enemies.length > 0 && Math.random() < 0.02 + wave * 0.004) {
        const shooter = enemies[Math.floor(Math.random() * enemies.length)];
        enemyBullets.push({
            x: shooter.x + shooter.w / 2 - 6,
            y: shooter.y + shooter.h,
            w: 12,
            h: 22,
            speed: 4.2 + wave * 0.3
        });
    }

    for (let i = enemyBullets.length - 1; i >= 0; i--) {
        enemyBullets[i].y += enemyBullets[i].speed;
        if (enemyBullets[i].y > canvas.height) {
            enemyBullets.splice(i, 1);
        }
    }

    for (let i = playerBullets.length - 1; i >= 0; i--) {
        for (let j = enemies.length - 1; j >= 0; j--) {
            if (isColliding(playerBullets[i], enemies[j])) {
                score += enemies[j].points;
                explosions.push({ x: enemies[j].x, y: enemies[j].y, timer: 14 });
                playExplosionSfx();
                enemies.splice(j, 1);
                playerBullets.splice(i, 1);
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

function drawScrollingSpace() {
    ctx.fillStyle = "#03060c";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (spaceBgImg.complete && spaceBgImg.naturalWidth > 0) {
        const tileSize = 128;
        for (let x = 0; x < canvas.width; x += tileSize) {
            for (let y = -tileSize; y < canvas.height + tileSize; y += tileSize) {
                ctx.drawImage(
                    spaceBgImg,
                    0,
                    0,
                    64,
                    64,
                    x,
                    y + bgScrollY,
                    tileSize,
                    tileSize
                );
            }
        }
    }
}

function draw() {
    drawScrollingSpace();

    if (f4ShipImg.complete && f4ShipImg.naturalWidth > 0) {
        ctx.drawImage(f4ShipImg, player.x, player.y, player.w, player.h);
    } else {
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(player.x + 12, player.y + 8, player.w - 24, player.h - 12);
    }

    for (let i = 0; i < playerBullets.length; i++) {
        const b = playerBullets[i];
        if (playerLaserImg.complete && playerLaserImg.naturalWidth > 0) {
            ctx.drawImage(playerLaserImg, 0, 0, 16, 16, b.x, b.y, b.w, b.h);
        } else {
            ctx.fillStyle = "#38bdf8";
            ctx.fillRect(b.x + 5, b.y, 6, b.h);
        }
    }

    for (let i = 0; i < enemies.length; i++) {
        const enemy = enemies[i];
        if (enemy.sprite.complete && enemy.sprite.naturalWidth > 0) {
            ctx.drawImage(enemy.sprite, 0, 0, 16, 16, enemy.x, enemy.y, enemy.w, enemy.h);
        } else {
            ctx.fillStyle = "#22c55e";
            ctx.fillRect(enemy.x, enemy.y, enemy.w, enemy.h);
        }
    }

    for (let i = 0; i < enemyBullets.length; i++) {
        const eb = enemyBullets[i];
        if (enemyLaserImg.complete && enemyLaserImg.naturalWidth > 0) {
            ctx.drawImage(enemyLaserImg, 0, 0, 16, 16, eb.x, eb.y, eb.w, eb.h);
        } else {
            ctx.fillStyle = "#ef4444";
            ctx.fillRect(eb.x + 3, eb.y, 6, eb.h);
        }
    }

    for (let i = 0; i < explosions.length; i++) {
        const ex = explosions[i];
        if (explosionImg.complete && explosionImg.naturalWidth > 0) {
            const frames = Math.max(1, Math.floor(explosionImg.naturalWidth / 16));
            const frame = Math.min(frames - 1, Math.floor((1 - ex.timer / 14) * frames));
            ctx.drawImage(explosionImg, frame * 16, 0, 16, 16, ex.x, ex.y, 44, 44);
        } else {
            ctx.fillStyle = "#f97316";
            ctx.fillRect(ex.x, ex.y, 36, 36);
        }
    }
}

function gameLoop() {
    update();
    draw();
    requestAnimationFrame(gameLoop);
}

startBtn.addEventListener("click", startGame);
gameLoop();