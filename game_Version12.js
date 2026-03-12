const config = {
    type: Phaser.AUTO,
    parent: 'game',
    width: 800,
    height: 600,
    physics: {
        default: 'arcade',
        arcade: {
            gravity: { y: 0 },
            debug: false
        }
    },
    scene: {
        preload: preload,
        create: create,
        update: update
    }
};

const game = new Phaser.Game(config);

let player;
let enemies;
let projectiles;
let cursors;
let keys = {};
let isPaused = false;
let gameStarted = false;

// Game state
let gameState = {
    wave: 1,
    health: 100,
    maxHealth: 100,
    gold: 0,
    kills: 0,
    waveActive: true,
    waveEnemiesDefeated: 0,
    waveEnemiesTotal: 0,
    weapons: [],
    items: [],
    scene: null,
    currentShopItems: []
};

// Item definitions
const ITEMS_CATALOG = [
    // Weapons
    { id: 'pistol', name: 'Pistol', type: 'weapon', baseCost: 15, color: 0xffff00, damage: 10, firerate: 500, projectileSpeed: 300, description: 'Standard firearm' },
    { id: 'rifle', name: 'Rifle', type: 'weapon', baseCost: 35, color: 0xff0000, damage: 20, firerate: 300, projectileSpeed: 400, description: 'Fast and powerful' },
    { id: 'shotgun', name: 'Shotgun', type: 'weapon', baseCost: 55, color: 0xff6600, damage: 30, firerate: 800, projectileSpeed: 250, description: 'High damage, slow fire' },
    { id: 'laser', name: 'Laser', type: 'weapon', baseCost: 75, color: 0xff00ff, damage: 35, firerate: 400, projectileSpeed: 500, description: 'Piercing beam weapon' },

    // Health items
    { id: 'health_small', name: 'Small Health Kit', type: 'health', baseCost: 10, value: 15, description: '+15 Max HP' },
    { id: 'health_med', name: 'Med Kit', type: 'health', baseCost: 25, value: 30, description: '+30 Max HP' },
    { id: 'health_large', name: 'Large Health Kit', type: 'health', baseCost: 45, value: 50, description: '+50 Max HP' },

    // Stat boosters
    { id: 'attack_speed', name: 'Attack Speed Boost', type: 'attackSpeed', baseCost: 20, value: 0.15, description: '15% faster firing' },
    { id: 'damage_boost', name: 'Damage Boost', type: 'damage', baseCost: 30, value: 5, description: '+5 Weapon Damage' },
    { id: 'speed_boost', name: 'Speed Boost', type: 'speed', baseCost: 25, value: 50, description: '+50 Movement Speed' },
    { id: 'regen', name: 'Health Regen', type: 'regen', baseCost: 35, value: 0.5, description: 'Regain 0.5 HP/frame' },

    // Special items
    { id: 'crit_chance', name: 'Critical Hit Chance', type: 'crit', baseCost: 40, value: 0.2, description: '20% chance to deal 2x damage' },
    { id: 'projectile_size', name: 'Projectile Size+', type: 'projectileSize', baseCost: 20, value: 1.5, description: '1.5x larger projectiles' },
    { id: 'fire_rate_up', name: 'Fire Rate+', type: 'fireRate', baseCost: 30, value: 0.8, description: '20% faster reload' },
];

function preload() {}

function create() {
    player = this.add.rectangle(400, 300, 30, 30, 0xff6b00);
    player.health = gameState.maxHealth;
    player.setDepth(10);
    player.movementSpeed = 300;
    
    this.physics.add.existing(player);
    player.body.setCollideWorldBounds(true);
    player.body.setBounce(0.2, 0.2);
    player.body.setDrag(0.99);

    enemies = this.add.group();
    projectiles = this.add.group();

    cursors = this.input.keyboard.createCursorKeys();
    this.input.keyboard.on('keydown', (event) => {
        keys[event.key.toLowerCase()] = true;
        
        if (event.key === 'Escape' && gameState.waveActive && gameStarted && !document.getElementById('shop-overlay').classList.contains('active')) {
            togglePause();
        }
    });
    this.input.keyboard.on('keyup', (event) => {
        keys[event.key.toLowerCase()] = false;
    });

    gameState.weapons.push({
        name: 'Pistol',
        damage: 10,
        firerate: 500,
        projectileSpeed: 300,
        color: 0xffff00,
        cooldown: 0,
        attackSpeedMult: 1
    });

    gameState.scene = this;
    updateUI();
}

function update() {
    if (!gameStarted || !gameState.waveActive || isPaused) {
        if (isPaused && player) {
            player.body.setVelocity(0, 0);
            
            let enemyList = enemies.getChildren();
            for (let i = 0; i < enemyList.length; i++) {
                enemyList[i].body.setVelocity(0, 0);
            }
        }
        return;
    }

    let velocityX = 0;
    let velocityY = 0;

    if (cursors.left.isDown || keys['a']) velocityX = -player.movementSpeed;
    if (cursors.right.isDown || keys['d']) velocityX = player.movementSpeed;
    if (cursors.up.isDown || keys['w']) velocityY = -player.movementSpeed;
    if (cursors.down.isDown || keys['s']) velocityY = player.movementSpeed;

    player.body.setVelocity(velocityX, velocityY);

    gameState.items.forEach(item => {
        if (item.type === 'regen' && gameState.health < gameState.maxHealth) {
            gameState.health += item.value;
            if (gameState.health > gameState.maxHealth) gameState.health = gameState.maxHealth;
        }
    });

    gameState.weapons.forEach(weapon => {
        weapon.cooldown -= 16 * weapon.attackSpeedMult;
        if (weapon.cooldown <= 0 && enemies.getChildren().length > 0) {
            fireWeapon(gameState.scene, weapon);
            weapon.cooldown = weapon.firerate;
        }
    });

    let projectileList = projectiles.getChildren();
    for (let i = projectileList.length - 1; i >= 0; i--) {
        let projectile = projectileList[i];
        
        projectile.x += projectile.vx * 0.016;
        projectile.y += projectile.vy * 0.016;

        if (projectile.x < -10 || projectile.x > 810 || projectile.y < -10 || projectile.y > 610) {
            projectile.destroy();
            continue;
        }

        let enemyList = enemies.getChildren();
        for (let j = 0; j < enemyList.length; j++) {
            let enemy = enemyList[j];
            let dist = Phaser.Math.Distance.Between(projectile.x, projectile.y, enemy.x, enemy.y);
            
            if (dist < projectile.radius + enemy.radius) {
                let damage = projectile.damage;
                
                gameState.items.forEach(item => {
                    if (item.type === 'crit' && Math.random() < item.value) {
                        damage *= 2;
                    }
                });

                projectile.destroy();
                damageEnemy(gameState.scene, enemy, damage);
                break;
            }
        }
    }

    let enemyList = enemies.getChildren();
    for (let i = 0; i < enemyList.length; i++) {
        let enemy = enemyList[i];
        let angle = Phaser.Math.Angle.Between(enemy.x, enemy.y, player.x, player.y);
        enemy.body.setVelocity(
            Math.cos(angle) * enemy.speed,
            Math.sin(angle) * enemy.speed
        );

        let distToPlayer = Phaser.Math.Distance.Between(enemy.x, enemy.y, player.x, player.y);
        if (distToPlayer < enemy.radius + 15) {
            gameState.health -= 1;
            updateUI();
            
            if (gameState.health <= 0) {
                endGame();
            }
        }
    }

    if (enemyList.length === 0 && gameState.waveEnemiesDefeated === gameState.waveEnemiesTotal) {
        endWave(gameState.scene);
    }
}

function startWave(scene) {
    gameState.waveActive = true;
    gameState.waveEnemiesDefeated = 0;
    gameState.waveEnemiesTotal = Math.min(5 + gameState.wave * 2, 20);

    for (let i = 0; i < gameState.waveEnemiesTotal; i++) {
        let angle = (i / gameState.waveEnemiesTotal) * Math.PI * 2;
        let distance = 250;
        let x = 400 + Math.cos(angle) * distance;
        let y = 300 + Math.sin(angle) * distance;

        spawnEnemy(scene, x, y);
    }
}

function spawnEnemy(scene, x, y) {
    let enemy = scene.add.rectangle(x, y, 20, 20, 0x00ff00);
    enemy.radius = 10;
    enemy.health = 20 + gameState.wave * 5;
    enemy.maxHealth = enemy.health;
    enemy.speed = 100 + gameState.wave * 10;
    
    scene.physics.add.existing(enemy);
    enemy.body.setCollideWorldBounds(true);
    enemy.body.setBounce(0.5, 0.5);
    
    enemies.add(enemy);
}

function fireWeapon(scene, weapon) {
    let target = null;
    let minDist = 500;

    let enemyList = enemies.getChildren();
    for (let i = 0; i < enemyList.length; i++) {
        let enemy = enemyList[i];
        let dist = Phaser.Math.Distance.Between(player.x, player.y, enemy.x, enemy.y);
        if (dist < minDist) {
            minDist = dist;
            target = enemy;
        }
    }

    if (!target) return;

    let projectile = scene.add.circle(player.x, player.y, 5, weapon.color);
    projectile.damage = weapon.damage;
    projectile.radius = 5;

    gameState.items.forEach(item => {
        if (item.type === 'projectileSize') {
            projectile.radius *= item.value;
            projectile.setScale(item.value);
        }
    });

    let angle = Phaser.Math.Angle.Between(player.x, player.y, target.x, target.y);
    projectile.vx = Math.cos(angle) * weapon.projectileSpeed;
    projectile.vy = Math.sin(angle) * weapon.projectileSpeed;

    projectiles.add(projectile);
}

function damageEnemy(scene, enemy, damage) {
    enemy.health -= damage;

    if (enemy.health <= 0) {
        enemy.destroy();
        gameState.waveEnemiesDefeated++;
        gameState.kills++;
        gameState.gold += 3 + Math.floor(gameState.wave * 0.5);
        updateUI();
    }
}

function endWave(scene) {
    gameState.waveActive = false;
    gameState.wave++;
    showShop();
}

function endGame() {
    gameState.waveActive = false;
    showGameOver();
}

function getScaledPrice(basePrice, wave) {
    let scaledPrice = Math.ceil(basePrice * Math.pow(1.1, wave - 1));
    if (wave <= 5) {
        scaledPrice = Math.max(basePrice - 5, Math.ceil(scaledPrice - 5));
    }
    return scaledPrice;
}

function getRestockCost(wave) {
    return Math.ceil(15 * Math.pow(1.15, wave - 1));
}

function showShop() {
    const shopOverlay = document.getElementById('shop-overlay');
    const shopItemsGrid = document.getElementById('shop-items-grid');
    
    document.getElementById('shop-wave').textContent = gameState.wave - 1;
    document.getElementById('shop-gold').textContent = gameState.gold;
    document.getElementById('next-wave').textContent = gameState.wave;

    if (gameState.currentShopItems.length === 0) {
        generateShopItems();
    }

    let restockCost = getRestockCost(gameState.wave - 1);

    shopItemsGrid.innerHTML = gameState.currentShopItems
        .map((item, index) => {
            if (!item.available) return '';
            return `
                <div class="shop-item ${gameState.gold < item.cost ? 'disabled' : ''}" data-item-index="${index}">
                    <div class="item-name">${item.name}</div>
                    <div class="item-type">${item.type.toUpperCase()}</div>
                    <div class="item-description">${item.description}</div>
                    <div class="item-cost">💰 ${item.cost} Gold</div>
                </div>
            `;
        })
        .join('') + `
        <div class="shop-item ${gameState.gold < restockCost ? 'disabled' : ''}" id="restock-btn" style="border-color: #ffff00; border-width: 3px;">
            <div class="item-name">🔄 Restock Shop</div>
            <div class="item-type">REFRESH</div>
            <div class="item-description">Replace all items with new ones</div>
            <div class="item-cost">💰 ${restockCost} Gold</div>
        </div>
    `;

    document.querySelectorAll('.shop-item:not(.disabled):not(#restock-btn)').forEach(element => {
        element.addEventListener('click', () => {
            let index = parseInt(element.dataset.itemIndex);
            buyItem(gameState.currentShopItems[index], index);
        });
    });

    let restockBtn = document.getElementById('restock-btn');
    if (restockBtn && !restockBtn.classList.contains('disabled')) {
        restockBtn.addEventListener('click', () => {
            restockShop(restockCost);
        });
    }

    shopOverlay.classList.add('active');

    document.getElementById('shop-continue-btn').onclick = () => {
        shopOverlay.classList.remove('active');
        gameState.currentShopItems = [];
        startWave(gameState.scene);
    };
}

function generateShopItems() {
    let availableItems = ITEMS_CATALOG.filter(item => {
        if (item.type === 'weapon') {
            return !gameState.weapons.some(w => w.name === item.name);
        }
        return true;
    });

    gameState.currentShopItems = [];
    for (let i = 0; i < 5 && availableItems.length > 0; i++) {
        let randomIndex = Math.floor(Math.random() * availableItems.length);
        let item = { ...availableItems[randomIndex] };
        item.cost = getScaledPrice(item.baseCost, gameState.wave - 1);
        item.available = true;
        gameState.currentShopItems.push(item);
        availableItems.splice(randomIndex, 1);
    }
}

function restockShop(cost) {
    if (gameState.gold >= cost) {
        gameState.gold -= cost;
        gameState.currentShopItems = [];
        generateShopItems();
        updateUI();
        showShop();
    }
}

function buyItem(item, index) {
    if (gameState.gold >= item.cost) {
        gameState.gold -= item.cost;

        if (item.type === 'weapon') {
            gameState.weapons.push({
                name: item.name,
                damage: item.damage,
                firerate: item.firerate,
                projectileSpeed: item.projectileSpeed,
                color: item.color,
                cooldown: 0,
                attackSpeedMult: 1
            });
        } else if (item.type === 'health') {
            gameState.maxHealth += item.value;
            gameState.health = gameState.maxHealth;
        } else if (item.type === 'speed') {
            player.movementSpeed += item.value;
        } else if (item.type === 'damage') {
            gameState.weapons.forEach(weapon => {
                weapon.damage += item.value;
            });
        } else if (item.type === 'attackSpeed') {
            gameState.weapons.forEach(weapon => {
                weapon.attackSpeedMult *= (1 + item.value);
            });
        } else if (item.type === 'fireRate') {
            gameState.weapons.forEach(weapon => {
                weapon.firerate *= item.value;
            });
        }

        if (['regen', 'crit', 'projectileSize'].includes(item.type)) {
            gameState.items.push(item);
        }

        gameState.currentShopItems[index].available = false;

        updateUI();
        showShop();
    }
}

function updateUI() {
    document.getElementById('wave').textContent = gameState.wave;
    document.getElementById('health').textContent = Math.floor(gameState.health);
    document.getElementById('gold').textContent = gameState.gold;
    document.getElementById('kills').textContent = gameState.kills;

    let weaponsList = document.getElementById('weapons-list');
    if (gameState.weapons.length > 0) {
        weaponsList.innerHTML = gameState.weapons.map(w => `<div class="stat">${w.name}</div>`).join('');
    } else {
        weaponsList.innerHTML = '<p>None</p>';
    }

    let itemsList = document.getElementById('items-list');
    if (gameState.items.length > 0) {
        itemsList.innerHTML = gameState.items.map(i => `<div class="stat">${i.name}</div>`).join('');
    } else {
        itemsList.innerHTML = '<p>None</p>';
    }
}

function togglePause() {
    isPaused = !isPaused;
    let pauseOverlay = document.getElementById('pause-overlay');
    
    if (isPaused) {
        pauseOverlay.classList.add('active');
    } else {
        pauseOverlay.classList.remove('active');
    }
}

function showGameOver() {
    document.getElementById('go-wave').textContent = gameState.wave;
    document.getElementById('go-kills').textContent = gameState.kills;
    document.getElementById('go-gold').textContent = gameState.gold;
    document.getElementById('go-items').textContent = gameState.weapons.length + gameState.items.length;
    
    document.getElementById('gameover-overlay').classList.add('active');
}

function resetGame() {
    gameState = {
        wave: 1,
        health: 100,
        maxHealth: 100,
        gold: 0,
        kills: 0,
        waveActive: true,
        waveEnemiesDefeated: 0,
        waveEnemiesTotal: 0,
        weapons: [],
        items: [],
        scene: gameState.scene,
        currentShopItems: []
    };
    
    isPaused = false;
    gameStarted = true;
    
    enemies.clear(true);
    projectiles.clear(true);
    
    player.x = 400;
    player.y = 300;
    player.health = gameState.maxHealth;
    player.movementSpeed = 300;
    player.body.setVelocity(0, 0);
    
    gameState.weapons.push({
        name: 'Pistol',
        damage: 10,
        firerate: 500,
        projectileSpeed: 300,
        color: 0xffff00,
        cooldown: 0,
        attackSpeedMult: 1
    });
    
    document.getElementById('gameover-overlay').classList.remove('active');
    document.getElementById('pause-overlay').classList.remove('active');
    document.getElementById('shop-overlay').classList.remove('active');
    
    updateUI();
    startWave(gameState.scene);
}

// UI Event Listeners
document.getElementById('start-button').addEventListener('click', () => {
    document.getElementById('start-overlay').classList.remove('active');
    document.getElementById('game-container').style.display = 'flex';
    
    resetGame();
});

document.getElementById('resume-btn').addEventListener('click', () => {
    togglePause();
});

document.getElementById('end-btn').addEventListener('click', () => {
    isPaused = false;
    document.getElementById('pause-overlay').classList.remove('active');
    showGameOver();
});

document.getElementById('restart-btn').addEventListener('click', () => {
    resetGame();
});

document.getElementById('menu-btn').addEventListener('click', () => {
    document.getElementById('gameover-overlay').classList.remove('active');
    document.getElementById('game-container').style.display = 'none';
    document.getElementById('start-overlay').classList.add('active');
    gameStarted = false;
});

// Fullscreen functionality
let isFullscreen = false;

document.getElementById('fullscreen-btn').addEventListener('click', () => {
    const gameContainer = document.getElementById('game-container');
    const fullscreenBtn = document.getElementById('fullscreen-btn');
    
    if (!isFullscreen) {
        gameContainer.classList.add('fullscreen');
        fullscreenBtn.textContent = '🖥️ Exit Fullscreen';
        fullscreenBtn.classList.add('exit');
        isFullscreen = true;
    } else {
        gameContainer.classList.remove('fullscreen');
        fullscreenBtn.textContent = '🖥️ Fullscreen';
        fullscreenBtn.classList.remove('exit');
        isFullscreen = false;
    }
});