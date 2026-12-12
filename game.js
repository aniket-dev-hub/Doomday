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
const beamImg = loadSprite([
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
    osc.frequency.setValueAtTime(860, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.07);
    gain.gain.setValueAtTime(0.038, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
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

function pickupSound() {
    if (muted || !audioCtx) return;
    beep(523.25, 0.08, "square", 0.05);
    setTimeout(() => beep(783.99, 0.12, "square", 0.05), 70);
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
let weaponLevel = 1;
let remainingToSpawn = 0;
let spawnTimer = 0;
let bossActive = false;

const keys = {};
const ship = {
    x: 360,
    y: 495,
    w: 80,
    h: 80,
    speed: 6.5
};

let bullets = [];
let enemies = [];
let enemyShots = [];
let booms = [];
let drops = [];
let stars = [];

for (let i = 0; i < 45; i++) {
    stars.push({
        x: Math.random() * 800,
        y: Math.random() * 600,
        spd: 2.5 + Math.random() * 4.5,
        len: 6 + Math.random() * 10
    });
}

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

function setupWave(w) {
    remainingToSpawn = 10 + w * 4;
    spawnTimer = 15;
    bossActive = false;

    if (w % 3 === 0) {
        bossActive = true;
        const hp = 26 + w * 6;
        enemies.push({
            x: 336,
            y: -110,
            targetY: 52,
            w: 128,
            h: 128,
            vx: 2.2,
            vy: 1.8,
            hp,
            maxHp: hp,
            points: 2000,
            sprite: enemySprites[0],
            type: "boss",
            fireCd: 55,
            flash: 0,
            seed: 0
        });
    }
}

function spawnSquadron() {
    const count = Math.min(remainingToSpawn, 2 + Math.floor(Math.random() * 3));
    const laneX = 80 + Math.random() * 560;
    const roll = Math.random();

    for (let i = 0; i < count; i++) {
        remainingToSpawn--;
        const spreadX = (i - (count - 1) / 2) * 58;
        const x = Math.max(24, Math.min(720, laneX + spreadX));
        const y = -45 - i * 32;

        if (roll < 0.25 && wave >= 2) {
            enemies.push({
                x,
                y,
                w: 58,
                h: 58,
                vx: (Math.random() - 0.5) * 1.4,
                vy: 1.9 + wave * 0.12,
                hp: 3,
                maxHp: 3,
                points: 350,
                sprite: enemySprites[2],
                type: "cruiser",
                fireCd: 50 + i * 15,
                flash: 0,
                seed: i * 5
            });
        } else if (roll < 0.6) {
            enemies.push({
                x,
                y,
                baseX: x,
                w: 44,
                h: 44,
                vx: 0,
                vy: 2.6 + wave * 0.16,
                hp: 1,
                maxHp: 1,
                points: 150,
                sprite: enemySprites[1],
                type: "weaver",
                fireCd: 65 + i * 20,
                flash: 0,
                seed: i * 4
            });
        } else {
            const aimX = (ship.x + ship.w / 2 - x) * 0.006;
            enemies.push({
                x,
                y,
                w: 42,
                h: 42,
                vx: aimX,
                vy: 3.2 + wave * 0.18,
                hp: 1,
                maxHp: 1,
                points: 120,
                sprite: enemySprites[0],
                type: "fighter",
                fireCd: 75 + i * 18,
                flash: 0,
                seed: i * 3
            });
        }
    }
}

function shoot() {
    const now = performance.now();
    if (now - lastShot < 130) return;
    lastShot = now;

    const cx = ship.x + ship.w / 2;
    const topY = ship.y + 6;

    if (weaponLevel === 1) {
        bullets.push({ x: cx - 18, y: topY + 6, vx: 0, vy: 11, w: 14, h: 28 });
        bullets.push({ x: cx + 4, y: topY + 6, vx: 0, vy: 11, w: 14, h: 28 });
    } else if (weaponLevel === 2) {
        bullets.push({ x: cx - 7, y: topY - 4, vx: 0, vy: 12, w: 14, h: 30 });
        bullets.push({ x: cx - 24, y: topY + 10, vx: -0.9, vy: 11.5, w: 14, h: 28 });
        bullets.push({ x: cx + 10, y: topY + 10, vx: 0.9, vy: 11.5, w: 14, h: 28 });
    } else {
        bullets.push({ x: cx - 15, y: topY - 2, vx: 0, vy: 12.5, w: 14, h: 30 });
        bullets.push({ x: cx + 1, y: topY - 2, vx: 0, vy: 12.5, w: 14, h: 30 });
        bullets.push({ x: cx - 28, y: topY + 12, vx: -1.5, vy: 11.5, w: 14, h: 28 });
        bullets.push({ x: cx + 14, y: topY + 12, vx: 1.5, vy: 11.5, w: 14, h: 28 });
    }

    laserSound();
}

function startGame() {
    score = 0;
    wave = 1;
    hull = 100;
    weaponLevel = 1;
    ship.x = 360;
    ship.y = 495;
    bullets = [];
    enemies = [];
    enemyShots = [];
    booms = [];
    drops = [];

    updateHud();
    setupWave(wave);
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

function overlap(a, b, pad = 0) {
    return (
        a.x + pad < b.x + b.w - pad &&
        a.x + a.w - pad > b.x + pad &&
        a.y + pad < b.y + b.h - pad &&
        a.y + a.h - pad > b.y + pad
    );
}

function fireEnemyBolt(e, spread = 0) {
    const bx = e.x + e.w / 2 - 8;
    const by = e.y + e.h - 4;
    const spd = 4.5 + Math.min(wave * 0.25, 2.8);
    const dx = ship.x + ship.w / 2 - (bx + 8);
    const dy = ship.y + ship.h / 2 - by;
    const len = Math.hypot(dx, dy) || 1;

    enemyShots.push({
        x: bx,
        y: by,
        w: 16,
        h: 18,
        vx: (dx / len) * spd * 0.55 + spread,
        vy: Math.max(spd * 0.85, (dy / len) * spd)
    });
}

function update() {
    tick++;
    bgY = (bgY + 2.4) % 128;

    for (let i = 0; i < stars.length; i++) {
        stars[i].y += stars[i].spd;
        if (stars[i].y > 600) {
            stars[i].y = -10;
            stars[i].x = Math.random() * 800;
        }
    }

    if (!running) return;

    if ((keys["ArrowLeft"] || keys["KeyA"]) && ship.x > 6) {
        ship.x -= ship.speed;
    }
    if ((keys["ArrowRight"] || keys["KeyD"]) && ship.x + ship.w < 794) {
        ship.x += ship.speed;
    }
    if ((keys["ArrowUp"] || keys["KeyW"]) && ship.y > 260) {
        ship.y -= ship.speed * 0.85;
    }
    if ((keys["ArrowDown"] || keys["KeyS"]) && ship.y + ship.h < 594) {
        ship.y += ship.speed * 0.85;
    }
    if (keys["Space"]) {
        shoot();
    }

    for (let i = bullets.length - 1; i >= 0; i--) {
        bullets[i].x += bullets[i].vx;
        bullets[i].y -= bullets[i].vy;
        if (bullets[i].y + bullets[i].h < 0) {
            bullets.splice(i, 1);
        }
    }

    if (remainingToSpawn > 0) {
        spawnTimer--;
        if (spawnTimer <= 0) {
            spawnSquadron();
            spawnTimer = Math.max(42, 95 - wave * 5);
        }
    }

    for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        if (e.flash > 0) e.flash--;

        if (e.type === "boss") {
            if (e.y < e.targetY) {
                e.y += e.vy;
            } else {
                e.x += e.vx;
                if (e.x <= 24 || e.x + e.w >= 776) {
                    e.vx *= -1;
                }
            }
            e.fireCd--;
            if (e.fireCd <= 0) {
                e.fireCd = Math.max(40, 68 - wave * 2);
                fireEnemyBolt(e, -1.6);
                fireEnemyBolt(e, 0);
                fireEnemyBolt(e, 1.6);
            }
            continue;
        }

        if (e.type === "weaver") {
            e.y += e.vy;
            e.x = e.baseX + Math.sin(tick * 0.05 + e.seed) * 55;
        } else {
            e.x += e.vx;
            e.y += e.vy;
        }

        if (e.x < 12) {
            e.x = 12;
            e.vx = Math.abs(e.vx);
        }
        if (e.x + e.w > 788) {
            e.x = 788 - e.w;
            e.vx = -Math.abs(e.vx);
        }

        e.fireCd--;
        if (e.fireCd <= 0 && e.y > 20 && e.y < 420) {
            e.fireCd = 85 + Math.floor(Math.random() * 55);
            if (e.type === "cruiser") {
                fireEnemyBolt(e, -1.1);
                fireEnemyBolt(e, 1.1);
            } else {
                fireEnemyBolt(e, 0);
            }
        }

        if (e.y > 620) {
            enemies.splice(i, 1);
        }
    }

    for (let i = enemyShots.length - 1; i >= 0; i--) {
        const s = enemyShots[i];
        s.x += s.vx;
        s.y += s.vy;
        if (s.y > 610 || s.x < -20 || s.x > 820) {
            enemyShots.splice(i, 1);
        }
    }

    for (let i = bullets.length - 1; i >= 0; i--) {
        for (let j = enemies.length - 1; j >= 0; j--) {
            if (overlap(bullets[i], enemies[j], 2)) {
                const e = enemies[j];
                e.hp--;
                e.flash = 4;
                bullets.splice(i, 1);

                if (e.hp <= 0) {
                    score += e.points;
                    booms.push({ x: e.x, y: e.y, size: e.w, timer: 14 });
                    boomSound();

                    if (e.type === "boss" || e.type === "cruiser" || Math.random() < 0.14) {
                        drops.push({
                            x: e.x + e.w / 2 - 12,
                            y: e.y + e.h / 2,
                            w: 24,
                            h: 24,
                            kind: weaponLevel < 3 && Math.random() < 0.6 ? "W" : "H"
                        });
                    }

                    enemies.splice(j, 1);
                    updateHud();
                }
                break;
            }
        }
    }

    for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.y += 2.4;
        if (overlap(d, ship, 10)) {
            if (d.kind === "W") {
                weaponLevel = Math.min(3, weaponLevel + 1);
                score += 250;
            } else {
                hull = Math.min(100, hull + 25);
                score += 150;
            }
            pickupSound();
            updateHud();
            drops.splice(i, 1);
        } else if (d.y > 620) {
            drops.splice(i, 1);
        }
    }

    for (let i = enemyShots.length - 1; i >= 0; i--) {
        if (overlap(enemyShots[i], ship, 18)) {
            enemyShots.splice(i, 1);
            hull -= 20;
            booms.push({ x: ship.x + 16, y: ship.y + 12, size: 48, timer: 14 });
            boomSound();
            updateHud();
            if (hull <= 0) {
                endGame();
                return;
            }
        }
    }

    for (let i = enemies.length - 1; i >= 0; i--) {
        if (overlap(enemies[i], ship, 18)) {
            const e = enemies[i];
            booms.push({ x: e.x, y: e.y, size: e.w, timer: 14 });
            if (e.type !== "boss") {
                enemies.splice(i, 1);
            }
            hull -= 25;
            boomSound();
            updateHud();
            if (hull <= 0) {
                endGame();
                return;
            }
        }
    }

    for (let i = booms.length - 1; i >= 0; i--) {
        booms[i].timer--;
        if (booms[i].timer <= 0) {
            booms.splice(i, 1);
        }
    }

    if (remainingToSpawn === 0 && enemies.length === 0) {
        wave++;
        hull = Math.min(100, hull + 10);
        updateHud();
        setupWave(wave);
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

    ctx.fillStyle = "rgba(56, 189, 248, 0.35)";
    for (let i = 0; i < stars.length; i++) {
        ctx.fillRect(stars[i].x, stars[i].y, 2, stars[i].len);
    }
}

function drawSprite(img, x, y, w, h, seed) {
    const frames = Math.max(1, Math.floor(img.naturalWidth / 16));
    const frame = Math.floor(tick / 10 + seed) % frames;
    ctx.drawImage(img, frame * 16, 0, 16, 16, x, y, w, h);
}

function draw() {
    drawSpace();

    if (running) {
        const flameH = 12 + (tick % 4) * 3;
        ctx.fillStyle = "#0ea5e9";
        ctx.beginPath();
        ctx.moveTo(ship.x + ship.w / 2 - 8, ship.y + ship.h - 14);
        ctx.lineTo(ship.x + ship.w / 2 + 8, ship.y + ship.h - 14);
        ctx.lineTo(ship.x + ship.w / 2, ship.y + ship.h - 14 + flameH);
        ctx.closePath();
        ctx.fill();
    }

    if (shipImg.complete && shipImg.naturalWidth > 0) {
        ctx.drawImage(shipImg, ship.x, ship.y, ship.w, ship.h);
    } else {
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(ship.x + 20, ship.y + 12, ship.w - 40, ship.h - 20);
    }

    for (let i = 0; i < bullets.length; i++) {
        const b = bullets[i];
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(b.x + 4, b.y, 6, b.h);
        ctx.fillStyle = "#e0f2fe";
        ctx.fillRect(b.x + 6, b.y + 2, 2, b.h - 6);
    }

    for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.sprite.complete && e.sprite.naturalWidth > 0) {
            drawSprite(e.sprite, e.x, e.y, e.w, e.h, e.seed);
            if (e.flash > 0) {
                ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
                ctx.fillRect(e.x + 4, e.y + 4, e.w - 8, e.h - 8);
            }
        } else {
            ctx.fillStyle = e.flash > 0 ? "#ffffff" : "#22c55e";
            ctx.fillRect(e.x, e.y, e.w, e.h);
        }

        if (e.type === "boss") {
            const ratio = Math.max(0, e.hp / e.maxHp);
            ctx.fillStyle = "#1e293b";
            ctx.fillRect(e.x, e.y - 12, e.w, 6);
            ctx.fillStyle = "#22c55e";
            ctx.fillRect(e.x, e.y - 12, e.w * ratio, 6);
        }
    }

    for (let i = 0; i < enemyShots.length; i++) {
        const s = enemyShots[i];
        if (boltImg.complete && boltImg.naturalWidth > 0) {
            drawSprite(boltImg, s.x, s.y, s.w, s.h, i);
        } else {
            ctx.fillStyle = "#ef4444";
            ctx.fillRect(s.x + 5, s.y, 6, s.h);
        }
    }

    for (let i = 0; i < drops.length; i++)