const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;
const scoreEl = document.getElementById("score");
const waveEl = document.getElementById("wave");
const healthEl = document.getElementById("health");
const overlay = document.getElementById("overlay");
const titleEl = document.getElementById("title");
const subtitleEl = document.getElementById("subtitle");
const startBtn = document.getElementById("startBtn");

function loadImg(src) {
    const img = new Image();
    img.src = src;
    return img;
}

const f4ShipImg = loadImg("assets/4d.png.png");
const spaceBgImg = loadImg("assets/Mini Pixel Pack 3/Space_BG (2 frames) (64 x 64).png");
const playerLaserImg = loadImg("assets/Mini Pixel Pack 3/Projectiles/Player_beam (16 x 16).png");
const enemyLaserImg = loadImg("assets/Mini Pixel Pack 3/Projectiles/Enemy_projectile (16 x 16).png");
const explosionImg = loadImg("assets/Mini Pixel Pack 3/Effects/Explosion (16 x 16).png");

const doombotSprites = [
    loadImg("assets/Mini Pixel Pack 3/Enemies/Alan (16 x 16).png"),
    loadImg("assets/Mini Pixel Pack 3/Enemies/Bon_Bon (16 x 16).png"),
    loadImg("assets/Mini Pixel Pack 3/Enemies/Lips (16 x 16).png")
];

let gameRunning = false;
let score = 0;
let wave = 1;
let bgY = 0;
let keys = {};

const player = {
    x: canvas.width / 2 - 28,
    y: canvas.height - 85,
    w: 56,
    h: 56,
    speed: 6,
    health: 100,
    cooldown: 0
};
let playerBullets = [];
let enemyBullets = [];
let enemies = [];
let explosions = [];
let spawnTimer = 0;

window.addEventListener("Keydown", (e) => {
    keys[e.code] = true;
    if (e.com === "Space") e.preventDefault();
});

windows.addEvnetListener("keyup", (e) => {
    keys[e.code] = false;
})

startBtn.addEventListener("click", () => {

    score = 0;
    wave = 1;
    player.health = 100;
    player.x = canvas.width / 2 - 28;
    playerBullets = [];
    enemyBullets = [];
    enemies = [];
    explosions = [];
    spawnTimer = 0;
    updateHud();
    overlay.classList.add("hidden");
    gameRunning = true;
    requestAnimationFrame(gameLoop);
});

function updateHud() {
    scoreEl.textContent = score;
    waveEl.textContent = wave;
    healthEl.textContent = Math.max(0, player.health) + "%";
}
function spawnDoombot() {
    const sprite = doombotSprite[Math.floor(Math.random() * doombotSprites.length)];
    enemies.push({
        x: Math.random() * (canvas.width - 56) + 8,
        y: -50,
        w: 44,
        h: 44,
        speed: 1.5 + wave * 0.35,
        hp: wave >= 3 ? 2 : 1,
        sprite: sprite,
        shootTimer: Math.floor(Math.random() * 90) + 60
    });
}

function isColliding(a, b) {
    return (
        a.x < b.x + b.w &&
        a.x + a.w > b.x &&
        a.y < b.y + b.h &&
        a.y + a.h > b.y
    );
}

function drawScrollingSpace() {
    bgY = (bgY + 1.5) % 128;
    for (let x = 0; x < canvas.width; x += 128) {
        for (let y = -128; y < canvas.height + 128; y += 128) {
            if (spaceBgImg.complete && spaceBgImg.naturalWidth > 0) {
                ctx.drawImage(spaceBgImg, 0, 0, 64, 64, x, y + bgY, 128, 128);
            } else {
                ctx.fillStyle = "#05080f";
                ctx.fillRect(x, y + bgY, 128, 128);
            }
        }
    }
}

function update() {
    if ((keys["ArrowLeft"] || keys["KeyA"]) && player.x > 10) {
        player.x -= player.speed;
    }
    if ((keys["ArrowRight"] || keys["KeyD"]) && player.x < canvas.width - player.w - 10) {
        player.x += player.speed;
    }

    if (player.cooldown > 0) player.cooldown--;
    if (keys["Space"] && player.cooldown === 0) {
        playerBullets.push({
            x: player.x + player.w / 2 - 12,
            y: player.y - 10,
            w: 24,
            h: 24,
            speed: 9
        });
        player.cooldown = 14;
    }

    playerBullets.forEach((b) => (b.y -= b.speed));
    playerBullets = playerBullets.filter((b) => b.y > -30);

    spawnTimer++;
    const spawnRate = Math.max(28, 85 - wave * 8);
    if (spawnTimer >= spawnRate) {
        spawnDoombot();
        spawnTimer = 0;
    }

    enemies.forEach((enemy) => {
        enemy.y += enemy.speed;
        enemy.shootTimer--;
        if (enemy.shootTimer <= 0) {
            enemyBullets.push({
                x: enemy.x + enemy.w / 2 - 10,
                y: enemy.y + enemy.h,
                w: 20,
                h: 20,
                speed: 4.2 + wave * 0.25
            });
            enemy.shootTimer = Math.max(55, 130 - wave * 8);
        }
    });

    enemyBullets.forEach((eb) => (eb.y += eb.speed));
    enemyBullets = enemyBullets.filter((eb) => eb.y < canvas.height + 30);

    for (let i = enemies.length - 1; i >= 0; i--) {
        for (let j = playerBullets.length - 1; j >= 0; j--) {
            if (isColliding(enemies[i], playerBullets[j])) {
                playerBullets.splice(j, 1);
                enemies[i].hp--;
                if (enemies[i].hp <= 0) {
                    explosions.push({ x: enemies[i].x, y: enemies[i].y, timer: 16 });
                    enemies.splice(i, 1);
                    score += 100;
                    wave = Math.floor(score / 1000) + 1;
                    updateHud();
                }
                break;
            }
        }
    }

    for (let i = enemyBullets.length - 1; i >= 0; i--) {
        if (isColliding(player, enemyBullets[i])) {
            enemyBullets.splice(i, 1);
            player.health -= 20;
            explosions.push({ x: player.x + 8, y: player.y + 8, timer: 12 });
            updateHud();
        }
    }

    for (let i = enemies.length - 1; i >= 0; i--) {
        if (isColliding(player, enemies[i])) {
            explosions.push({ x: enemies[i].x, y: enemies[i].y, timer: 16 });
            enemies.splice(i, 1);
            player.health -= 25;
            updateHud();
        }
    }

    enemies = enemies.filter((e) => e.y < canvas.height + 50);
    explosions.forEach((ex) => ex.timer--);
    explosions = explosions.filter((ex) => ex.timer > 0);

    if (player.health <= 0) {
        gameRunning = false;
        titleEl.textContent = "TIMELINE COLLAPSED // GAME OVER";
        subtitleEl.textContent = `FINAL SCORE: ${score}  |  WAVE REACHED: ${wave}`;
        startBtn.textContent = "RELAUNCH FANTASTICAR";
        overlay.classList.remove("hidden");
    }
}

function draw() {
    drawScrollingSpace();

    if (f4ShipImg.complete && f4ShipImg.naturalWidth > 0) {
        ctx.drawImage(f4ShipImg, player.x, player.y, player.w, player.h);
    }

    playerBullets.forEach((b) => {
        ctx.drawImage(playerLaserImg, b.x, b.y, b.w, b.h);
    });

    enemies.forEach((enemy) => {
        ctx.save();
        ctx.shadowColor = "#22c55e";
        ctx.shadowBlur = 10;
        ctx.drawImage(enemy.sprite, enemy.x, enemy.y, enemy.w, enemy.h);
        ctx.restore();
    });

    enemyBullets.forEach((eb) => {
        ctx.drawImage(enemyLaserImg, eb.x, eb.y, eb.w, eb.h);
    });

    explosions.forEach((ex) => {
        ctx.drawImage(explosionImg, 0, 0, 16, 16, ex.x, ex.y, 44, 44);
    });
}

function gameLoop() {
    if (!gameRunning) return;
    update();
    draw();
    requestAnimationFrame(gameLoop);
}
