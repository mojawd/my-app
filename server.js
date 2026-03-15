const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());
// تخديم ملفات المشروع الحالية لتظهر الواجهة
app.use(express.static(__dirname));

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// In-Memory Storage (سيتم حذفه عند إعادة تشغيل الخادم)
// players: { socketId: { id, name, level, xp, guildId } }
const players = {};
// guilds: { guildId: { name, level, xp, raidProgress, members: [socketId] } }
const guilds = {}; 

io.on('connection', (socket) => {
    console.log(`[نظام] لاعب متصل: ${socket.id}`);

    // --- أحداث المصادقة وتحديث بيانات اللاعب ---
    socket.on('playerLogin', (playerData) => {
        players[socket.id] = {
            id: socket.id,
            name: playerData.name || 'مجهول',
            level: playerData.level || 1,
            xp: playerData.xp || 0,
            guildId: null,
            ...playerData
        };
        console.log(`[دخول] ${players[socket.id].name} انضم للنظام.`);
        broadcastRankings();
    });

    socket.on('updatePlayerStats', (stats) => {
        if (players[socket.id]) {
            players[socket.id].level = stats.level;
            players[socket.id].xp = stats.xp;
            broadcastRankings();
        }
    });

    // --- أحداث الغرف (النقابات) ---
    socket.on('createGuild', (guildName) => {
        const player = players[socket.id];
        if (!player) return;
        
        // التحقق من أن النقابة غير موجودة
        const exists = Object.values(guilds).find(g => g.name === guildName);
        if (exists) {
            socket.emit('systemMessage', { type: 'error', text: 'اسم النقابة محجوز مسبقاً.' });
            return;
        }

        const guildId = 'guild_' + Date.now();
        guilds[guildId] = {
            id: guildId,
            name: guildName,
            level: 1,
            xp: 0,
            raidProgress: 0, // من 0 إلى 100
            raidActive: false,
            members: [socket.id]
        };
        player.guildId = guildId;

        socket.join(guildId);
        socket.emit('guildUpdate', guilds[guildId]);
        broadcastRankings();
        console.log(`[نقابة] ${player.name} أسس نقابة ${guildName}`);
    });

    socket.on('joinGuild', (guildName) => {
        const player = players[socket.id];
        if (!player) return;

        const targetGuild = Object.values(guilds).find(g => g.name === guildName);
        if (targetGuild) {
            if (targetGuild.members.length >= 50) {
                 socket.emit('systemMessage', { type: 'error', text: 'النقابة ممتلئة.' });
                 return;
            }
            targetGuild.members.push(socket.id);
            player.guildId = targetGuild.id;
            socket.join(targetGuild.id);
            
            // إرسال تحديث لكل أعضاء النقابة
            io.to(targetGuild.id).emit('guildUpdate', getGuildData(targetGuild.id));
            socket.emit('systemMessage', { type: 'success', text: `انضممت بنجاح لنقابة ${targetGuild.name}` });
        } else {
            socket.emit('systemMessage', { type: 'error', text: 'النقابة غير موجودة.' });
        }
    });

    socket.on('leaveGuild', () => {
        const player = players[socket.id];
        if (player && player.guildId) {
            const gId = player.guildId;
            socket.leave(gId);
            
            const guild = guilds[gId];
            if (guild) {
                guild.members = guild.members.filter(id => id !== socket.id);
                // إذا أصبحت فارغة تحذف
                if (guild.members.length === 0) {
                    delete guilds[gId];
                } else {
                    io.to(gId).emit('guildUpdate', getGuildData(gId));
                }
            }
            player.guildId = null;
            socket.emit('guildUpdate', null);
        }
    });

    // --- أحداث الغارات (Raid) ---
    socket.on('startRaid', () => {
        const player = players[socket.id];
        if (player && player.guildId && guilds[player.guildId]) {
            const guild = guilds[player.guildId];
            if (!guild.raidActive) {
                guild.raidActive = true;
                guild.raidProgress = 0;
                io.to(guild.id).emit('guildUpdate', getGuildData(guild.id));
                io.to(guild.id).emit('systemMessage', { type: 'warning', text: 'تم بدء غارة نقابة جديدة!' });
            }
        }
    });

    socket.on('contributeRaid', (amount) => {
        const player = players[socket.id];
        if (player && player.guildId && guilds[player.guildId]) {
            const guild = guilds[player.guildId];
            if (guild.raidActive) {
                guild.raidProgress += amount;
                guild.xp += amount * 10; // زيادة خبرة النقابة

                // فحص ترقية النقابة
                if (guild.xp >= guild.level * 1000) {
                    guild.level++;
                    guild.xp = 0;
                }

                if (guild.raidProgress >= 100) {
                    guild.raidProgress = 100;
                    guild.raidActive = false;
                    io.to(guild.id).emit('systemMessage', { type: 'success', text: 'اكتملت غارة النقابة بنجاح!' });
                    // توزيع مكافآت للمتصلين
                    io.to(guild.id).emit('raidReward', { xp: 500, gold: 1000 });
                }
                io.to(guild.id).emit('guildUpdate', getGuildData(guild.id));
            }
        }
    });


    // --- الانقطاع (Disconnect) ---
    socket.on('disconnect', () => {
        const player = players[socket.id];
        if (player) {
            if (player.guildId) {
                const gId = player.guildId;
                const guild = guilds[gId];
                if (guild) {
                    guild.members = guild.members.filter(id => id !== socket.id);
                    if (guild.members.length === 0) {
                        delete guilds[gId];
                    } else {
                        io.to(gId).emit('guildUpdate', getGuildData(gId));
                    }
                }
            }
            delete players[socket.id];
            broadcastRankings();
            console.log(`[خروج] ${player.name} غادر النظام.`);
        }
    });
});

// دوال مساعدة
function getGuildData(guildId) {
    const g = guilds[guildId];
    if (!g) return null;
    // إعادة بناء بيانات النقابة مع أسماء اللاعبين وليس فقط الآيديهات
    const memberNames = g.members.map(mId => players[mId] ? players[mId].name : 'مجهول');
    return { ...g, memberNames };
}

function broadcastRankings() {
    // ترتيب اللاعبين المتصلين حسب أعلى خبرة / مستوى
    const rankedPlayers = Object.values(players)
        .sort((a, b) => (b.level * 10000 + b.xp) - (a.level * 10000 + a.xp))
        .map(p => ({ name: p.name, level: p.level, xp: p.xp }));
    
    // إرسال لأفضل 50
    io.emit('rankingsUpdate', rankedPlayers.slice(0, 50));
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`[بوابة النظام] الخادم يعمل على المنفذ ${PORT}`);
    console.log(`[مدخل] يمكنك الوصول من: http://localhost:${PORT}`);
});
