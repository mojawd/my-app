/* 
   Solo Leveling Reality System
   Core Application Logic
*/

// --- 1. STATE MANAGEMENT ---
const DB_USER_KEY = 'sololeveling_user';
const DB_STATS_KEY = 'sololeveling_stats';
const DB_QUESTS_KEY = 'sololeveling_quests';
const DB_LOGS_KEY = 'sololeveling_logs';
const DB_AVATAR_KEY = 'sololeveling_avatar';
const DB_GUILD_KEY = 'sololeveling_guild';

let currentUser = null;
let currentAvatar = null;
let playerGuild = null;

// الربط مع الخادم (Socket.IO)
const socket = (typeof io !== 'undefined') ? io() : null;

let playerStats = {
    level: 1,
    xp: 0,
    xpRequired: 100,
    hp: { current: 1000, max: 1000 },
    mp: { current: 500, max: 500 },
    fatigue: 0, // 0 to 100 (100 means penalty zone)
    gold: 0,
    ap: 0, // Available Stat points
    job: 'مبتدئ',
    title: 'لا يوجد',
    rank: 'E',
    attributes: {
        str: 10,
        agi: 10,
        int: 10,
        vit: 10,
        per: 10
    }
};

let dailyQuests = [];
let systemLogs = [];

// --- 2. INITIALIZATION & AUTHENTICATION ---
document.addEventListener('DOMContentLoaded', () => {
    initParticles();
    initAudio();
    checkAuthStatus();
    initAvatarUpload();
});

function initAvatarUpload() {
    const avatarInput = document.getElementById('avatar-input');
    if(avatarInput) {
        avatarInput.addEventListener('change', function(e) {
            const file = e.target.files[0];
            if(file) {
                const reader = new FileReader();
                reader.onload = function(event) {
                    currentAvatar = event.target.result;
                    document.getElementById('nav-avatar').src = currentAvatar;
                    if(currentUser) {
                        localStorage.setItem(`${DB_AVATAR_KEY}_${currentUser.username}`, currentAvatar);
                        addLog('تم تحديث صورة الملف الشخصي بنجاح 📸.');
                        playSound('click');
                    }
                };
                reader.readAsDataURL(file);
            }
        });
    }
}

function loadAvatar() {
    if(currentUser) {
        const savedAvatar = localStorage.getItem(`${DB_AVATAR_KEY}_${currentUser.username}`);
        if(savedAvatar) {
            currentAvatar = savedAvatar;
            document.getElementById('nav-avatar').src = currentAvatar;
        } else {
            document.getElementById('nav-avatar').src = `https://ui-avatars.com/api/?name=${currentUser.username}&background=2D0A59&color=00E5FF&rounded=true`;
        }
    }
}

function initParticles() {
    // Basic particles init mimicking floating energy
    if(window.particlesJS) {
        particlesJS('particles-js', {
            "particles": {
                "number": { "value": 40 },
                "color": { "value": "#00E5FF" },
                "opacity": { "value": 0.3 },
                "size": { "value": 3 },
                "line_linked": { "enable": true, "distance": 150, "color": "#9D4EDD", "opacity": 0.2, "width": 1 },
                "move": { "enable": true, "speed": 1 }
            },
            "interactivity": {
                "events": { "onhover": { "enable": true, "mode": "grab" }, "onclick": { "enable": true, "mode": "push" } }
            }
        });
    }
}

function initAudio() {
    // Attach hover sound to all buttons/nav items
    document.querySelectorAll('.btn-sfx').forEach(el => {
        el.addEventListener('mouseenter', () => playSound('hover'));
        el.addEventListener('click', () => playSound('click'));
    });
}

function playSound(type) {
    const audio = document.getElementById(`sfx-${type}`);
    if(audio) {
        audio.currentTime = 0;
        audio.volume = 0.3;
        audio.play().catch(e => console.log('Audio blocked by browser auto-play policy until interaction.'));
    }
}

function checkAuthStatus() {
    const savedUser = localStorage.getItem(DB_USER_KEY);
    if(savedUser) {
        currentUser = JSON.parse(savedUser);
        loadPlayerData();
        showScreen('main-dashboard');
        updateUI();
    } else {
        showScreen('auth-screen');
    }
}

function toggleAuthForm() {
    document.getElementById('login-form-container').classList.toggle('active');
    document.getElementById('register-form-container').classList.toggle('active');
    document.getElementById('auth-message').classList.add('hidden');
}

// Authentication Forms
document.getElementById('login-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const user = document.getElementById('login-username').value;
    const pass = document.getElementById('login-password').value;
    
    // Simulate DB check (real app needs backend)
    const storedAuth = localStorage.getItem(`auth_${user}`);
    if(storedAuth === pass) {
        loginSuccess(user);
    } else {
        showAuthMessage('اسم الصياد أو شفرة المرور غير صحيحة!', 'error');
        playSound('warning');
    }
});

document.getElementById('register-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const user = document.getElementById('reg-username').value;
    const pass = document.getElementById('reg-password').value;
    
    if(localStorage.getItem(`auth_${user}`)) {
        showAuthMessage('اسم الصياد محجوز مسبقاً!', 'error');
        return;
    }
    
    // Save credentials (Simulated)
    localStorage.setItem(`auth_${user}`, pass);
    loginSuccess(user, true); // true = isNewUser
});

function loginSuccess(username, isNew = false) {
    currentUser = { username: username };
    localStorage.setItem(DB_USER_KEY, JSON.stringify(currentUser));
    
    if(isNew) {
        savePlayerData(); // Save default stats
        addLog(`تم إيقاظ اللاعب [${username}] كصياد رتبة E.`);
    } else {
        loadPlayerData();
    }
    
    playSound('levelup'); // Welcome sound
    showScreen('main-dashboard');
    updateUI();
    generateDailyQuestsIfRequired();
}

function logout() {
    localStorage.removeItem(DB_USER_KEY);
    currentUser = null;
    showScreen('auth-screen');
}

function showAuthMessage(msg, type) {
    const el = document.getElementById('auth-message');
    el.textContent = msg;
    el.className = `system-message ${type === 'error' ? 'danger-text margin-top-20' : 'highlight margin-top-20'}`;
    el.classList.remove('hidden');
}

// --- 3. UI NAVIGATION ---
function showScreen(screenId) {
    document.querySelectorAll('.screen-container').forEach(el => el.classList.add('hidden'));
    document.getElementById(screenId).classList.remove('hidden');
    document.getElementById(screenId).classList.add('active');
}

function switchTab(tabId) {
    document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active', 'hidden'));
    document.querySelectorAll('.tab-content').forEach(el => {
        if(el.id !== tabId) el.classList.add('hidden');
    });
    document.getElementById(tabId).classList.add('active');
    
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    event.currentTarget.classList.add('active');
}

// --- 4. CORE MECHANICS (STATS & LEVELING) ---

function loadPlayerData() {
    const savedStats = localStorage.getItem(`${DB_STATS_KEY}_${currentUser.username}`);
    const savedQuests = localStorage.getItem(`${DB_QUESTS_KEY}_${currentUser.username}`);
    const savedLogs = localStorage.getItem(`${DB_LOGS_KEY}_${currentUser.username}`);
    const savedGuild = localStorage.getItem(`${DB_GUILD_KEY}_${currentUser.username}`);
    
    if(savedStats) playerStats = JSON.parse(savedStats);
    if(savedQuests) dailyQuests = JSON.parse(savedQuests);
    if(savedLogs) systemLogs = JSON.parse(savedLogs);
    if(savedGuild) playerGuild = JSON.parse(savedGuild);
    
    loadAvatar();
}

function savePlayerData() {
    localStorage.setItem(`${DB_STATS_KEY}_${currentUser.username}`, JSON.stringify(playerStats));
    localStorage.setItem(`${DB_QUESTS_KEY}_${currentUser.username}`, JSON.stringify(dailyQuests));
    localStorage.setItem(`${DB_LOGS_KEY}_${currentUser.username}`, JSON.stringify(systemLogs));
    if(playerGuild) localStorage.setItem(`${DB_GUILD_KEY}_${currentUser.username}`, JSON.stringify(playerGuild));
    else localStorage.removeItem(`${DB_GUILD_KEY}_${currentUser.username}`);

    // تزامن مع السيرفر للحصول على التصنيفات الحقيقية
    if (socket && currentUser) {
        socket.emit('updatePlayerStats', {
            level: playerStats.level,
            xp: playerStats.xp,
            name: currentUser.username
        });
    }
}

function gainXP(amount) {
    playerStats.xp += amount;
    addLog(`اكتسبت ${amount} نقطة خبرة.`);
    
    if(playerStats.xp >= playerStats.xpRequired) {
        levelUp();
    }
    savePlayerData();
    updateUI();
}

function levelUp() {
    playerStats.level++;
    playerStats.xp = playerStats.xp - playerStats.xpRequired;
    // XP Scaling formula
    playerStats.xpRequired = Math.floor(100 * Math.pow(playerStats.level, 1.5));
    
    // Rewards
    playerStats.ap += 5; 
    playerStats.hp.current = playerStats.hp.max; // Full heal
    playerStats.mp.current = playerStats.mp.max; // Full mana
    playerStats.fatigue = 0; // Reset fatigue
    
    calculateRank();
    
    playSound('levelup');
    addLog(`ارتقيت إلى المستوى ${playerStats.level}!`);
    savePlayerData();
    showLevelUpModal();
}

function calculateRank() {
    const lvl = playerStats.level;
    if(lvl >= 80) playerStats.rank = 'S';
    else if(lvl >= 60) playerStats.rank = 'A';
    else if(lvl >= 40) playerStats.rank = 'B';
    else if(lvl >= 20) playerStats.rank = 'C';
    else if(lvl >= 10) playerStats.rank = 'D';
    else playerStats.rank = 'E';
}

function upgradeStat(stat) {
    if(playerStats.ap > 0) {
        playerStats.attributes[stat]++;
        playerStats.ap--;
        
        // Secondary effects of stats
        if(stat === 'vit') {
            playerStats.hp.max += 20;
            playerStats.hp.current += 20;
        }
        if(stat === 'int') {
            playerStats.mp.max += 10;
            playerStats.mp.current += 10;
        }
        
        playSound('click');
        savePlayerData();
        updateUI();
    }
}

// UI Updating logic
function updateUI() {
    // Navigation
    document.getElementById('nav-player-name').textContent = currentUser.username;
    document.getElementById('nav-rank-badge').textContent = playerStats.rank;
    document.getElementById('nav-rank-badge').className = `rank-${playerStats.rank.toLowerCase()}`;
    
    // Top Bar Resources
    updateResourceBar('hp', playerStats.hp.current, playerStats.hp.max);
    updateResourceBar('mp', playerStats.mp.current, playerStats.mp.max);
    updateResourceBar('fatigue', playerStats.fatigue, 100);
    document.getElementById('gold-amount').textContent = playerStats.gold;
    
    // Status Tab
    document.getElementById('player-level').textContent = playerStats.level;
    document.getElementById('xp-current').textContent = playerStats.xp;
    document.getElementById('xp-req').textContent = playerStats.xpRequired;
    document.getElementById('xp-bar').style.width = `${(playerStats.xp / playerStats.xpRequired) * 100}%`;
    
    // Stats
    document.getElementById('stat-str').textContent = playerStats.attributes.str;
    document.getElementById('stat-agi').textContent = playerStats.attributes.agi;
    document.getElementById('stat-int').textContent = playerStats.attributes.int;
    document.getElementById('stat-vit').textContent = playerStats.attributes.vit;
    document.getElementById('stat-per').textContent = playerStats.attributes.per;
    
    // Available Points
    if(playerStats.ap > 0) {
        document.getElementById('ap-box').classList.remove('hidden');
        document.getElementById('available-ap').textContent = playerStats.ap;
        document.querySelectorAll('.stat-up-btn').forEach(btn => btn.classList.remove('hidden'));
    } else {
        document.getElementById('ap-box').classList.add('hidden');
        document.querySelectorAll('.stat-up-btn').forEach(btn => btn.classList.add('hidden'));
    }
    
    document.getElementById('player-job').textContent = playerStats.job;
    document.getElementById('player-title').textContent = playerStats.title;
    
    // Render Quests & Logs
    renderQuests();
    renderLogs();
}

function updateResourceBar(type, current, max) {
    document.getElementById(`${type}-current`).textContent = current;
    if(document.getElementById(`${type}-max`)) document.getElementById(`${type}-max`).textContent = max;
    const percentage = Math.min((current / max) * 100, 100);
    document.getElementById(`${type}-bar`).style.width = `${percentage}%`;
    
    // Visual warning
    if(type === 'hp' && percentage < 30) {
        document.getElementById('hp-bar').style.boxShadow = '0 0 20px red';
    } else if (type === 'hp') {
        document.getElementById('hp-bar').style.boxShadow = 'calc(var(--system-red))';
    }
}

// --- 5. QUEST SYSTEM & ISLAMIC FRAMEWORK ---

const ALL_QUESTS = [
    // Spiritual & Islamic (Daily & Ramadan)
    { title: "التحصين الأول 🌅", desc: "صلاة الفجر في وقتها وأذكار الصباح.", xp: 50, gold: 10, type: 'daily' },
    { title: "نافذة رمضان 🌙", desc: "صيام اليوم، أو قراءة جزء من القرآن الكريم.", xp: 100, gold: 20, type: 'daily' },
    { title: "قيام الليل 🌌", desc: "ركعتين في ثلث الليل الأخير.", xp: 80, gold: 15, type: 'daily' },
    { title: "حفظ الوحي 📖", desc: "حفظ ومراجعة صفحة من القرآن الكريم لتقوية (INT).", xp: 60, gold: 10, type: 'daily' },
    { title: "صدقة السر 🤲", desc: "التصدق بمبلغ بسيط لا يعلمه إلا الله.", xp: 70, gold: 20, type: 'daily' },
    { title: "الكلمة الطيبة 💬", desc: "إدخال السرور وعيادة مريض أو بر الوالدين.", xp: 30, gold: 5, type: 'daily' },
    
    // Palestine / Local Resilience
    { title: "صمود وإرادة 🇵🇸", desc: "الدعاء لأهل فلسطين والتبرع أو نشر الوعي بقضيتهم.", xp: 100, gold: 50, type: 'daily' },
    { title: "رباط عقلي 🧠", desc: "قراءة في تاريخ القضية لتزويد حصيلتك المعرفية.", xp: 60, gold: 15, type: 'daily' },
    { title: "اقتصاد المقاومة 🛒", desc: "الالتزام الكامل بالمقاطعة اليوم وعدم شراء منتجات تدعم الاحتلال.", xp: 80, gold: 20, type: 'daily' },
    
    // Study & School/Work
    { title: "العمل العميق (بوابة الزمن) ⏳", desc: "مذاكرة أو عمل لمدة 90 دقيقة بلا هاتف نهائياً.", xp: 80, gold: 20, type: 'daily' },
    { title: "قاهر الواجبات المدرسة 📚", desc: "إنهاء كافة المهام المدرسية أو الجامعية اليومية.", xp: 70, gold: 15, type: 'daily' },
    { title: "تعلم مهارة المستقبل 💻", desc: "دراسة برمجة، لغة، أو مهارة لمدة ساعة.", xp: 60, gold: 15, type: 'daily' },
    { title: "العصف الذهني 💡", desc: "التخطيط ليومك غداً بكتابة المهام قبل النوم.", xp: 20, gold: 5, type: 'daily' },
    
    // Physical & Stats
    { title: "استيقاظ العضلات 💪", desc: "100 ضغط، 100 بطن، أو رفع الأثقال لمدة 40 دقيقة.", xp: 60, gold: 10, type: 'daily' },
    { title: "الركض مع الظلال 🏃‍♂️", desc: "الجري مسافة 5كم أو مشي 10000 خطوة.", xp: 50, gold: 10, type: 'daily' },
    { title: "تطهير الجسد 💧", desc: "شرب 3 لتر ماء والابتعاد عن السكر ليوم كامل.", xp: 40, gold: 5, type: 'daily' },
    { title: "المحارب البارد 🧊", desc: "الاستحمام بالماء البارد لرفع المناعة (VIT).", xp: 50, gold: 15, type: 'daily' },
    
    // Emojis and willpower (130 feature representation)
    { title: "استخراج الظلال 🗡️", desc: "الامتناع عن عادة التيكتوك/السوشيال ميديا اليوم تماماً.", xp: 100, gold: 30, type: 'daily' },
    { title: "الراحة الاستراتيجية 🛌", desc: "النوم 8 ساعات كاملة لتفادي الـ (Debuff) غداً.", xp: 40, gold: 5, type: 'daily' }
];

function generateDailyQuestsIfRequired() {
    const today = new Date().toDateString();
    
    if(dailyQuests.length === 0 || dailyQuests[0].date !== today) {
        
        if(dailyQuests.length > 0) {
            const incomplete = dailyQuests.filter(q => !q.completed && q.type !== 'penalty');
            if(incomplete.length > 0) {
                applyPenalty();
            }
        }
        
        // Randomly pick 6 quests representing the 130 scenarios
        let shuffled = ALL_QUESTS.sort(() => 0.5 - Math.random());
        let selected = shuffled.slice(0, 6); 
        
        dailyQuests = selected.map(q => ({
            id: 'Q_' + Math.random().toString(36).substr(2, 9),
            title: q.title,
            desc: q.desc,
            xp: q.xp,
            gold: q.gold,
            type: q.type,
            date: today,
            completed: false
        }));
        
        addLog("✨ تم استشعار العالم المحيط... توليد مهام استثنائية 🌍.");
        savePlayerData();
        renderQuests();
    }
}

// --- 8. SHOP & INVENTORY ---
const INVENTORY_ITEMS = [
    { id: 'item_1', name: 'جرعة التعافي', icon: 'fa-flask', desc: 'تستعيد 50% من HP', cost: 100, effect: 'heal' },
    { id: 'item_2', name: 'ساعة الفراغ', icon: 'fa-clock', desc: 'شراء ساعة من اللعب أو الترفيه دون عقاب', cost: 200, effect: 'freetime' },
    { id: 'item_3', name: 'حجر السحر (S)', icon: 'fa-gem', desc: 'يزيد جميع الخصائص مؤقتاً لـ 4 ساعات', cost: 500, effect: 'buff' }
];

let playerInventory = []; // Array of object IDs

function renderShop() {
    const shopContainer = document.getElementById('shop-items');
    if(!shopContainer) return;
    
    shopContainer.innerHTML = INVENTORY_ITEMS.map(item => `
        <div class="stat-card holographic-panel text-center">
            <i class="fa-solid ${item.icon} margin-bottom-10" style="font-size: 2rem; color: var(--primary-blue)"></i>
            <h3>${item.name}</h3>
            <p class="stat-desc margin-bottom-10">${item.desc}</p>
            <button class="cyber-btn primary-btn btn-sfx" onclick="buyItem('${item.id}')">
                شراء (${item.cost} G)
            </button>
        </div>
    `).join('');
}

function renderInventory() {
    const invContainer = document.getElementById('inventory-slots');
    if(!invContainer) return;
    
    if(playerInventory.length === 0) {
        invContainer.innerHTML = '<p class="text-muted holographic-panel" style="padding: 20px;">الحقيبة فارغة. أكمل المهام لشراء الموارد!</p>';
        return;
    }
    
    // Grid rendering logic based on styles
    invContainer.innerHTML = `<div class="stats-grid">` + playerInventory.map(invItemId => {
        const item = INVENTORY_ITEMS.find(i => i.id === invItemId);
        if(!item) return '';
        return `
            <div class="holographic-panel text-center" style="padding: 20px;">
                <i class="fa-solid ${item.icon} margin-bottom-10" style="font-size: 2rem; color: var(--system-gold)"></i>
                <h4>${item.name}</h4>
                <button class="cyber-btn secondary-btn btn-sfx margin-top-20" onclick="useItem('${item.id}')">استخدام</button>
            </div>
        `;
    }).join('') + `</div>`;
}

function buyItem(itemId) {
    const item = INVENTORY_ITEMS.find(i => i.id === itemId);
    if(playerStats.gold >= item.cost) {
        playerStats.gold -= item.cost;
        playerInventory.push(item.id);
        
        playSound('click');
        addLog(`تم شراء [${item.name}] مقابل ${item.cost} G`);
        
        savePlayerData();
        updateUI(); // Updates gold 
        renderInventory();
    } else {
        playSound('warning');
        alert('لا تملك عملات ذهبية كافية!');
    }
}

function useItem(itemId) {
    const itemIndex = playerInventory.indexOf(itemId);
    if(itemIndex > -1) {
        const item = INVENTORY_ITEMS.find(i => i.id === itemId);
        
        // Effects
        if(item.effect === 'heal') {
            playerStats.hp.current = Math.min(playerStats.hp.current + (playerStats.hp.max * 0.5), playerStats.hp.max);
            addLog(`استخدمت جرعة تعافي. تم استعادة HP.`);
        } else if (item.effect === 'freetime') {
             addLog(`استخدمت عنصر تفريغ الوقت. تم تفعيل باف الـ (ترفيه الحر).`);
        } else if (item.effect === 'buff') {
             addLog(`طاقة سحرية هائلة تتدفق! زادت الخصائص مؤقتاً.`);
        }
        
        playerInventory.splice(itemIndex, 1); // Remove from inv
        playSound('levelup');
        savePlayerData();
        updateUI();
        renderInventory();
    }
}

// Ensure these render on UI update load
const _oldUpdateUI = updateUI;
updateUI = function() {
    _oldUpdateUI();
    renderShop();
    renderInventory();
    renderRankings();
    renderGuild();
};

// --- 10. GUILD SYSTEM ---

function renderGuild() {
    const createScreen = document.getElementById('guild-creation-screen');
    const dashboardScreen = document.getElementById('guild-dashboard');
    if(!createScreen || !dashboardScreen) return;
    
    if(!playerGuild) {
        createScreen.classList.remove('hidden');
        dashboardScreen.classList.add('hidden');
    } else {
        createScreen.classList.add('hidden');
        dashboardScreen.classList.remove('hidden');
        
        document.getElementById('guild-display-name').textContent = playerGuild.name;
        document.getElementById('guild-level').textContent = playerGuild.level;
        document.getElementById('guild-members-count').textContent = playerGuild.members.length;
        
        document.getElementById('guild-members-list').innerHTML = playerGuild.memberNames.map(name => 
            `<li style="padding: 5px 0; border-bottom: 1px solid rgba(255,255,255,0.1);"><i class="fa-solid fa-user-shield" style="color: var(--primary-blue)"></i> ${name}</li>`
        ).join('');
        
        const raidContainer = document.getElementById('raid-progress-container');
        const raidBtn = document.getElementById('raid-btn');
        
        if(playerGuild.raidActive) {
            raidBtn.classList.add('hidden');
            raidContainer.classList.remove('hidden');
            document.getElementById('raid-bar').style.width = `${playerGuild.raidProgress}%`;
        } else {
            raidBtn.classList.remove('hidden');
            raidContainer.classList.add('hidden');
        }
    }
}

function createGuild() {
    const nameInput = document.getElementById('guild-name-input').value;
    if(!nameInput) return alert('أدخل اسم النقابة أولاً!');
    if(playerStats.gold < 1000) return alert('تحتاج 1000 عملة ذهبية لتأسيس نقابة!');
    
    if (socket) {
        socket.emit('createGuild', nameInput);
        playerStats.gold -= 1000;
        savePlayerData();
    } else {
        showSystemMessage('النظام غير متصل بالخادم حالياً.', 'error');
    }
}

function handleGuildUpdate(guildData) {
    playerGuild = guildData;
    renderGuild();
}

function leaveGuild() {
    if(confirm('هل أنت متأكد من مغادرة النقابة؟')) {
        if (socket) socket.emit('leaveGuild');
        playerGuild = null;
        savePlayerData();
        renderGuild();
    }
}

function startGuildRaid() {
    if (socket) socket.emit('startRaid');
}

function contributeToRaid() {
    if (socket) socket.emit('contributeRaid', 5);
}

function leaveGuild() {
    if(confirm('هل أنت متأكد من مغادرة أو حل النقابة؟ ستفقد كل التقدم!')) {
        playerGuild = null;
        addLog(`لقد غادرت النقابة. أصبحت صياداً منفرداً من جديد.`);
        playSound('warning');
        savePlayerData();
        updateUI();
    }
}

function inviteGuildMember() {
    const memberName = document.getElementById('invite-member-input').value;
    if(!memberName) return;
    if(playerGuild.members.length >= 5) return alert('النقابة ممتلئة (الحد الأقصى 5)!');
    if(playerGuild.members.includes(memberName)) return alert('هذا الصياد موجود بالفعل!');
    
    playerGuild.members.push(memberName);
    document.getElementById('invite-member-input').value = '';
    playSound('click');
    addLog(`تمت إضافة الحليف [${memberName}] إلى النقابة.`);
    savePlayerData();
    updateUI();
}

function startGuildRaid() {
    if(playerGuild.members.length < 2) return alert('تحتاج عضوين على الأقل لبدء غارة!');
    
    if(confirm('الغارة تتطلب توحيد جهود جميع الأعضاء يومياً لمدة 7 أيام. هل النقابة مستعدة؟')) {
        playerGuild.activeRaid = { day: 1, completedToday: false };
        playSound('warning');
        addLog(`🚨 تم فتح البوابة الحمراء! بدأت غارة النقابة.`);
        savePlayerData();
        updateUI();
    }
}

function contributeToRaid() {
    if(playerGuild.activeRaid && !playerGuild.activeRaid.completedToday) {
        playerGuild.activeRaid.completedToday = true;
        playerGuild.activeRaid.day++;
        
        playSound('quest-complete');
        addLog(`🗡️ ساهمت في غارة النقابة اليوم.`);
        
        if(playerGuild.activeRaid.day > 7) {
            // Raid Success
            gainXP(50000); // Massive XP
            playerStats.gold += 5000;
            playerGuild.activeRaid = null; // reset
            playerGuild.level++;
            addLog(`🏆 انتصار ساحق! تم إغلاق البوابة بنجاح! حصدت النقابة غنائم أسطورية.`);
            playSound('levelup');
            alert('انتصار ساحق! تم إنهاء الغارة بنجاح وحصلت على 50,000 خبرة.');
        }
        
        savePlayerData();
        updateUI();
    } else {
        alert('لقد ساهمت في الغارة اليوم بالفعل. عد غداً!');
    }
}

// --- 9. RANKINGS SYSTEM ---
function renderRankings() {
    const globalContainer = document.getElementById('global-rankings');
    if(!globalContainer) return;
    
    // Palestine 🇵🇸 Rankings (Static for now)
    const localContainer = document.getElementById('local-rankings');
    const localHunters = [
        { name: "صياد غزة (S-Rank)", xp: 125000, rank: 1 },
        { name: "أبو عبيدة (National)", xp: 99999, rank: 2 },
        { name: "مرابط القدس (A-Rank)", xp: 82000, rank: 3 },
        { name: "أسد الخليل (B-Rank)", xp: 45000, rank: 4 },
        { name: currentUser ? currentUser.username : 'أنت', xp: playerStats.xp || 0, rank: 5, highlight: true }
    ];
    localContainer.innerHTML = buildBoard(localHunters);
}

function buildBoard(hunters) {
    let html = '<table class="ranking-table"><tr><th>الرتبة</th><th>الاسم</th><th>الخبرة (XP)</th></tr>';
    hunters.sort((a,b) => b.xp - a.xp).forEach((h, index) => {
        const actualRank = index + 1;
        const rankClass = actualRank <= 3 ? `rank-${actualRank}` : '';
        const rowClass = h.highlight ? 'player-highlight' : '';
        html += `
            <tr class="${rowClass}">
                <td class="${rankClass}">#${actualRank}</td>
                <td>${h.name}</td>
                <td class="cyber-text highlight">${h.xp}</td>
            </tr>
        `;
    });
    html += '</table>';
    return html;
}

function updateGlobalRankings(rankings) {
    const globalContainer = document.getElementById('global-rankings');
    if(!globalContainer) return;

    let html = '<table class="ranking-table"><tr><th>الرتبة</th><th>الاسم</th><th>الخصائص</th></tr>';
    rankings.forEach((p, index) => {
        const rowClass = (currentUser && p.name === currentUser.username) ? 'player-highlight' : '';
        html += `
            <tr class="${rowClass}">
                <td>#${index + 1}</td>
                <td>${p.name}</td>
                <td class="cyber-text highlight">LV. ${p.level}</td>
            </tr>
        `;
    });
    html += '</table>';
    globalContainer.innerHTML = html;
}

// --- SOCKET LISTENERS ---
if (socket) {
    socket.on('guildUpdate', (data) => {
        handleGuildUpdate(data);
    });

    socket.on('rankingsUpdate', (rankings) => {
        updateGlobalRankings(rankings);
    });

    socket.on('systemMessage', (data) => {
        showSystemMessage(data.text, data.type);
    });

    socket.on('raidReward', (reward) => {
        gainXP(reward.xp);
        playerStats.gold += reward.gold;
        showSystemMessage(`مكافأة الغارة: ${reward.xp} XP و ${reward.gold} ذهب!`, 'success');
        savePlayerData();
    });
}

function showSystemMessage(msg, type) {
    // Re-using the logic from showAuthMessage but for general system messages
    const modalOverlay = document.getElementById('modal-overlay');
    const rewardModal = document.getElementById('reward-modal');
    const rewardText = document.getElementById('reward-text');
    
    if(modalOverlay && rewardModal) {
        rewardText.innerHTML = msg;
        modalOverlay.classList.remove('hidden');
        rewardModal.classList.remove('hidden');
        playSound(type === 'error' ? 'warning' : 'quest-complete');
    }
}

function completeQuest(questId) {
    const quest = dailyQuests.find(q => q.id === questId);
    if(quest && !quest.completed) {
        quest.completed = true;
        playerStats.gold += quest.gold;
        gainXP(quest.xp); // Saves data & updates UI inside
        
        playSound('quest-complete');
        showRewardModal(quest.title, quest.xp, quest.gold);
    }
}

function applyPenalty() {
    // If user failed yesterday's quests
    playerStats.fatigue += 30; // Increase fatigue rapidly
    if(playerStats.fatigue >= 100) playerStats.fatigue = 100;
    
    playerStats.hp.current = Math.floor(playerStats.hp.current * 0.7); // 30% HP loss
    
    const penaltyQuest = {
        id: 'PENALTY_' + Math.random().toString(36).substr(2, 9),
        title: "النجاة من منطقة العقاب",
        desc: "[عقاب] بسبب إهمال المهام، مطلوب الجري أو التمرن القاسي لمدة 40 دقيقة متواصلة. النظام لن يرحمك مرتين.",
        xp: 10, gold: 0, type: 'penalty', date: new Date().toDateString(), completed: false
    };
    
    // Add penalty quest to today
    dailyQuests.unshift(penaltyQuest);
    playSound('warning');
    addLog("تحذير! تم إرسال اللاعب إلى منطقة العقاب بسبب الإهمال.");
}

function renderQuests() {
    const dailyContainer = document.getElementById('daily-quests');
    const penaltyContainer = document.getElementById('daily-penalty-quests');
    // emergency logic will go later
    
    dailyContainer.innerHTML = '';
    penaltyContainer.innerHTML = '';
    
    dailyQuests.forEach(quest => {
        const card = document.createElement('div');
        card.className = `quest-card holographic-panel ${quest.completed ? 'completed' : ''}`;
        
        card.innerHTML = `
            <div class="quest-info">
                <h4>${quest.title}</h4>
                <p>${quest.desc}</p>
                <div class="quest-rewards">المكافأة: ${quest.xp} XP | ${quest.gold} G</div>
            </div>
            ${!quest.completed ? `
                <button class="quest-action-btn btn-sfx" onclick="completeQuest('${quest.id}')" title="إكمال المهمة">
                    <i class="fa-solid fa-check"></i>
                </button>
            ` : `
                <div class="quest-action-btn"><i class="fa-solid fa-check-double"></i></div>
            `}
        `;
        
        if(quest.type === 'penalty') {
            card.style.borderColor = 'var(--system-red)';
            penaltyContainer.appendChild(card);
        } else {
            dailyContainer.appendChild(card);
        }
    });
    
    if(penaltyContainer.children.length === 0) {
        penaltyContainer.innerHTML = '<p class="text-muted">أنت آمن اليوم من منطقة العقاب.</p>';
    }
}

// --- 6. LOGS SYSTEM ---

function addLog(message) {
    const time = new Date().toLocaleTimeString('ar-EG', {hour: '2-digit', minute:'2-digit'});
    systemLogs.unshift(`[${time}] ${message}`);
    if(systemLogs.length > 50) systemLogs.pop(); // Keep last 50
    renderLogs();
}

function renderLogs() {
    setTimeout(() => {
        const logContainer = document.getElementById('system-logs');
        if(!logContainer) return;
        
        logContainer.innerHTML = systemLogs.map(log => {
            let colorClass = 'text-muted';
            if(log.includes('تحذير') || log.includes('عقاب')) colorClass = 'danger-text';
            if(log.includes('ارتقيت')) colorClass = 'highlight';
            return `<div class="log-entry ${colorClass} margin-bottom-10 border-bottom-subtle pb-1">${log}</div>`;
        }).join('');
    }, 100);
}

// --- 7. MODALS ---

function showLevelUpModal() {
    document.getElementById('modal-overlay').classList.remove('hidden');
    document.getElementById('level-up-modal').classList.remove('hidden');
    document.getElementById('modal-new-level').textContent = playerStats.level;
}

function showRewardModal(title, xp, gold) {
    document.getElementById('modal-overlay').classList.remove('hidden');
    document.getElementById('reward-modal').classList.remove('hidden');
    document.getElementById('reward-text').innerHTML = `أكملت: <strong>${title}</strong><br>XP: +${xp}<br>الذهب: +${gold}`;
}

function closeModal() {
    document.getElementById('modal-overlay').classList.add('hidden');
    document.querySelectorAll('.system-modal').forEach(m => m.classList.add('hidden'));
}
