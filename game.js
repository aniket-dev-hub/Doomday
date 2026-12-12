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
const botSprites = [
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

function playNote(freq, dur, waveType, vol) {
    if (muted || !audioCtx || freq <= 0) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = waveType;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + dur);
}

function startMusic() {
    setupAudio();
    stopMusic();
    step = 0;
    musicLoop = setInterval(() => {
        if (!running || muted) return;
        const i = step % leadNotes.length;
        playNote(leadNotes[i], 0.16, "square", 0.04);
        playNote(bassNotes[i], 0.16, "triangle", 0.055);
        step++;
    }, 165);
}

function stopMusic() {
    if (musicLoop) {
        clearInterval(musicLoop);
        musicLoop = null;
    }
}

function playLaserSound() {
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

function playBoomSound() {
    if (muted || !audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.22);
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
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
let lastFire = 0;
let tick = 0;
let shake = 0;
let diveCooldown = 140;

const keys = {};
const ship = {
    x: canvas.width / 2 - 32,
    y: canvas.height - 82,
    w: 64,
    h: 64,
    speed: 6.5
};

let shots = [];
let bots = [];
let botShots = [];
let booms = [];
let sparks = [];
let swarmDir = 1;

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

function addSparks(x, y, color, count) {
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 1.5 + Math.random() * 3.5;
        sparks.push({
            x,
            y,
            vx: Math.cos(angle) * spd,
            vy: Math.sin(angle) * spd,
            life: 16 + Math.floor(Math.random() * 10),
            color
        });
    }
}

function buildWave(w) {
    bots = [];
    diveCooldown = Math.max(70, 150 - w * 10);

    if (w % 3 === 0) {
        const bossHp = 22 + w * 5;
        bots.push({
            x: canvas.width / 2 - 56,
            y: 55,
            homeX: canvas.width / 2 - 56,
            homeY: 55,
            w: 112,
            h: 112,
            hp: bossHp,
            maxHp: bossHp,
            sprite: botSprites[0],
            points: 1500,
            isBoss: true,
            diving: false,
            flash: 0,
            offset: 0,
            fireTimer: 50
        });

        for (let i = 0; i < 6; i++) {
            const gx = 95 + i * 114;
            bots.push({
                x: gx,
                y: 185,
                homeX: gx,
                homeY: 185,
                w: 42,
                h: 42,
                hp: 2,
                maxHp: 2,
                sprite: botSprites[(i % 2) + 1],
                points: 250,
                isBoss: false,
                diving: false,
                flash: 0,
                offset: i * 4
            });
        }
        return;
    }

    const rows = Math.min(3 + Math.floor(w / 2), 5);
    const cols = 8;
    const gapX = 78;
    const gapY = 52;
    const startX = 92;
    const startY = 48;

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const hp = r === 0 ? 2 + Math.floor(w / 4) : 1;
            const gx = startX + c * gapX;
            const gy = startY + r * gapY;
            bots.push({
                x: gx,
                y: gy,
                homeX: gx,
                homeY: gy,
                w: 42,
                h: 42,
                hp,
                maxHp: hp,
                sprite: botSprites[r % botSprites.length],
                points: (rows - r) * 120,
                isBoss: false,
                diving: false,
                diveVx: 0,
                diveVy: 0,
                flash: 0,
                offset: r * 3 + c * 2
            });
        }
    }
}

function fireLaser() {
    const now = performance.now();
    if (now - lastFire < 135) return;
    lastFire = now;

    shots.push({
        x: ship.x + ship.w / 2 - 12,
        y: ship.y - 16,
        w: 24,
        h: 34,
        speed: 11
    });

    if (wave >= 4) {
        shots.push({
            x: ship.x + 6,
            y: ship.y + 8,
            w: 18,
            h: 28,
            speed: 10.5
        });
        shots.push({
            x: ship.x + ship.w - 24,
            y: ship.y + 8,
            w: 18,
            h: 28,
            speed: 10.5
        });
    }

    playLaserSound();
}

function startGame() {
    score = 0;
    wave = 1;
    hull = 100;
    ship.x = canvas.width / 2 - ship.w / 2;
    shots = [];
    botShots = [];
    booms = [];
    sparks = [];
    swarmDir = 1;
    shake = 0;

    syncHud();
    buildWave(wave);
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

function syncHud() {
    scoreEl.textContent = score;
    waveEl.textContent = wave;
    healthEl.textContent = `${Math.max(0, hull)}%`;
}

function hits(a, b, pad = 0) {
    return (
        a.x + pad < b.x + b.w - pad &&
        a.x + a.w - pad > b.x + pad &&
        a.y + pad < b.y + b.h - pad &&
        a.y + a.h - pad > b.y + pad
    );
}

function fireBotShot(bot, aimAtPlayer) {
    const bx = bot.x + bot.w / 2 - 10;
    const by = bot.y + bot.h - 4;
    const spd = 4.6 + Math.min(wave * 0.35, 3.2);

    if (aimAtPlayer) {
        const dx = ship.x + ship.w / 2 - (bx + 10);
        const dy = ship.y + ship.h / 2 - by;
        const dist = Math.hypot(dx, dy) || 1;
        botShots.push({
            x: bx,
            y: by,
            w: 20,
            h: 20,
            vx: (dx / dist) * spd * 0.65,
            vy: Math.max(spd * 0.85, (dy / dist) * spd)
        });
    } else {
        botShots.push({
            x: bx,
            y: by,
            w: 20,
            h: 20,
            vx: 0,
            vy: spd
        });
    }
}

function update() {
    tick++;
    bgY = (bgY + 1.8) % 128;
    if (shake > 0) shake--;
    if (!running) return;

    if ((keys["ArrowLeft"] || keys["KeyA"]) && ship.x > 10) {
        ship.x -= ship.speed;
    }
    if ((keys["ArrowRight"] || keys["KeyD"]) && ship.x + ship.w < canvas.width - 10) {
        ship.x += ship.speed;
    }
    if (keys["Space"]) {
        fireLaser();
    }

    for (let i = shots.length - 1; i >= 0; i--) {
        shots[i].y -= shots[i].speed;
        if (shots[i].y + shots[i].h < 0) {
            shots.splice(i, 1);
        }
    }

    let wallHit = false;
    const marchSpeed = 1.4 + Math.min(wave * 0.25, 2.5);

    for (let i = 0; i < bots.length; i++) {
        const b = bots[i];
        if (b.flash > 0) b.flash--;

        if (b.isBoss) {
            b.x += marchSpeed * 1.35 * swarmDir;
            b.y = 55 + Math.sin(tick * 0.04) * 14;
            if (b.x <= 24 || b.x + b.w >= canvas.width - 24) {
                wallHit = true;
            }
            b.fireTimer--;
            if (b.fireTimer <= 0) {
                b.fireTimer = Math.max(38, 72 - wave * 3);
                const cx = b.x + b.w / 2 - 10;
                const cy = b.y + b.h - 8;
                const spd = 4.8 + Math.min(wave * 0.25, 2.5);
                botShots.push({ x: cx, y: cy, w: 22, h: 22, vx: -1.8, vy: spd });
                botShots.push({ x: cx, y: cy, w: 22, h: 22, vx: 0, vy: spd + 0.5 });
                botShots.push({ x: cx, y: cy, w: 22, h: 22, vx: 1.8, vy: spd });
            }
            continue;
        }

        b.homeX += marchSpeed * swarmDir;
        if (!b.diving && (b.homeX <= 16 || b.homeX + b.w >= canvas.width - 16)) {
            wallHit = true;
        }

        if (b.diving) {
            b.x += b.diveVx;
            b.y += b.diveVy;
            b.diveVx += (ship.x - b.x) * 0.0022;
            if (b.x < 12) b.x = 12;
            if (b.x + b.w > canvas.width - 12) b.x = canvas.width - 12 - b.w;

            if (b.y > canvas.height + 20) {
                b.diving = false;
                b.x = b.homeX;
                b.y = -30;
            }
        } else {
            b.x = b.homeX;
            b.y += (b.homeY - b.y) * 0.12;
        }
    }

    if (wallHit) {
        swarmDir *= -1;
        for (let i = 0; i < bots.length; i++) {
            const b = bots[i];
            if (!b.isBoss) {
                b.homeY += 16;
                if (!b.diving && b.homeY + b.h >= ship.y) {
                    hull = 0;
                    syncHud();
                    endGame();
                    return;
                }
            }
        }
    }

    diveCooldown--;
    if (diveCooldown <= 0 && bots.length > 0) {
        diveCooldown = Math.max(55, 135 - wave * 9);
        const candidates = bots.filter((b) => !b.isBoss && !b.diving);
        if (candidates.length > 0) {
            const diver = candidates[Math.floor(Math.random() * candidates.length)];
            diver.diving = true;
            diver.diveVx = (ship.x - diver.x) * 0.015;
            diver.diveVy = 3.8 + Math.min(wave * 0.25, 2.4);
            fireBotShot(diver, true);
        }
    }

    if (bots.length > 0 && Math.random() < 0.025 + wave * 0.004) {
        const shooter = bots[Math.floor(Math.random() * bots.length)];
        fireBotShot(shooter, shooter.diving || Math.random() < 0.35);
    }

    for (let i = botShots.length - 1; i >= 0; i--) {
        const s = botShots[i];
        s.x += s.vx;
        s.y += s.vy;
        if (s.y > canvas.height || s.x < -30 || s.x > canvas.width + 30) {
            botShots.splice(i, 1);
        }
    }

    for (let i = shots.length - 1; i >= 0; i--) {
        for (let j = bots.length - 1; j >= 0; j--) {
            if (hits(shots[i], bots[j], 2)) {
                const b = bots[j];
                b.hp--;
                b.flash = 5;
                addSparks(shots[i].x + 12, shots[i].y, "#38bdf8", 5);
                shots.splice(i, 1);

                if (b.hp <= 0) {
                    score += b.points;
                    booms.push({
                        x: b.x,
                        y: b.y,
                        size: b.isBoss ? 112 : 48,
                        timer: 16
                    });
                    addSparks(
                        b.x + b.w / 2,
                        b.y + b.h / 2,
                        "#22c55e",
                        b.isBoss ? 28 : 12
                    );
                    shake = b.isBoss ? 14 : 4;
                    playBoomSound();
                    bots.splice(j, 1);
                    syncHud();
                }
                break;
            }
        }
    }

    for (let i = botShots.length - 1; i >= 0; i--) {
        if (hits(botShots[i], ship, 10)) {
            botShots.splice(i, 1);
            hull -= 20;
            shake = 10;
            booms.push({ x: ship.x + 8, y: ship.y + 4, size: 48, timer: 14 });
            addSparks(ship.x + ship.w / 2, ship.y + ship.h / 2, "#ef4444", 14);
            playBoomSound();
            syncHud();
            if (hull <= 0) {
                endGame();
                return;
            }
        }
    }

    for (let i = bots.length - 1; i >= 0; i--) {
        const b = bots[i];
        if (!b.isBoss && hits(b, ship, 8)) {
            booms.push({ x: b.x, y: b.y, size: 48, timer: 15 });
            addSparks(b.x + b.w / 2, b.y + b.h / 2, "#ef4444", 14);
            bots.splice(i, 1);
            hull -= 25;
            shake = 12;
            playBoomSound();
            syncHud();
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

    for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life--;
        if (p.life <= 0) {
            sparks.splice(i, 1);
        }
    }

    if (bots.length === 0) {
        wave++;
        hull = Math.min(100, hull + 15);
        syncHud();
        buildWave(wave);
    }
}

function drawSpace() {
    ctx.fillStyle = "#03060c";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (spaceImg.complete && spaceImg.naturalWidth > 0) {
        const size = 128;
        for (let x = 0; x < canvas.width; x += size) {
            for (let y = -size; y < canvas.height + size; y += size) {
                ctx.drawImage(spaceImg, 0, 0, 64, 64, x, y + bgY, size, size);
            }
        }
    }
}

function drawSpriteFrame(img, dx, dy, dw, dh, frameSeed) {
    const totalFrames = Math.max(1, Math.floor(img.naturalWidth / 16));
    const frame = Math.floor(tick / 10 + frameSeed) % totalFrames;
    ctx.drawImage(img, frame * 16, 0, 16, 16, dx, dy, dw, dh);
}

function draw() {
    ctx.save();
    if (shake > 0) {
        const sx = (Math.random() - 0.5) * shake;
        const sy = (Math.random() - 0.5) * shake;
        ctx.translate(sx, sy);
    }

    drawSpace();

    if (shipImg.complete && shipImg.naturalWidth > 0) {
        ctx.drawImage(shipImg, ship.x, ship.y, ship.w, ship.h);
    } else {
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(ship.x + 14, ship.y + 8, ship.w - 28, ship.h - 12);
    }

    for (let i = 0; i < shots.length; i++) {
        const s = shots[i];
        if (beamImg.complete && beamImg.naturalWidth > 0) {
            drawSpriteFrame(beamImg, s.x, s.y, s.w, s.h, i);
        } else {
            ctx.fillStyle = "#38bdf8";
            ctx.fillRect(s.x + 8, s.y, 8, s.h);
        }
    }

    for (let i = 0; i < bots.length; i++) {
        const b = bots[i];
        if (b.sprite.complete && b.sprite.naturalWidth > 0) {
            drawSpriteFrame(b.sprite, b.x, b.y, b.w, b.h, b.offset);
            if (b.flash > 0) {
                ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
                ctx.fillRect(b.x + 4, b.y + 4, b.w - 8, b.h - 8);
            }
        } else {
            ctx.fillStyle = b.flash > 0 ? "#ffffff" : "#22c55e";
            ctx.fillRect(b.x, b.y, b.w, b.h);
        }

        if (b.isBoss) {
            const barW = b.w;
            const ratio = Math.max(0, b.hp / b.maxHp);
            ctx.fillStyle = "#1e293b";
            ctx.fillRect(b.x, b.y - 12, barW, 6);
            ctx.fillStyle = "#22c55e";
            ctx.fillRect(b.x, b.y - 12, barW * ratio, 6);
        }
    }

    for (let i = 0; i < botShots.length; i++) {
        const s = botShots[i];
        if (boltImg.complete && boltImg.naturalWidth > 0) {
            drawSpriteFrame(boltImg, s.x, s.y, s.w, s.h, i);
        } else {
            ctx.fillStyle = "#22c55e";
            ctx.fillRect(s.x + 6, s.y, 8, s.h);
        }
    }

    for (let i = 0; i < booms.length; i++) {
        const ex = booms[i];
        if (boomImg.complete && boomImg.naturalWidth > 0) {
            const total = Math.max(1, Math.floor(boomImg.naturalWidth / 16));
            const progress = 1 - ex.timer / 16;
            const frame = Math.min(total - 1, Math.floor(progress * total));
            ctx.drawImage(boomImg, frame * 16, 0, 16, 16, ex.x, ex.y, ex.size, ex.size);
        } else {
            ctx.fillStyle = "#f97316";
            ctx.fillRect(ex.x, ex.y, ex.size, ex.size);
        }
    }

    for (let i = 0; i < sparks.length; i++) {
        const p = sparks[i];
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, 3, 3);
    }

    ctx.restore();
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

startBtn.addEventListener("click", startGame);
loop();