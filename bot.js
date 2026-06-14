const { Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder, REST, Routes } = require('discord.js');
const Database = require('better-sqlite3');
const db = new Database('predictions.db');

// ─── DB SETUP ───────────────────────────────────────────────────────────────

db.exec(`
  CREATE TABLE IF NOT EXISTS matches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    team_a TEXT NOT NULL,
    team_b TEXT NOT NULL,
    stage TEXT DEFAULT 'Group Stage',
    match_time TEXT DEFAULT NULL,
    venue TEXT DEFAULT NULL,
    locked INTEGER DEFAULT 0,
    winner TEXT DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS predictions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    match_id INTEGER NOT NULL,
    user_id TEXT NOT NULL,
    username TEXT NOT NULL,
    pick TEXT NOT NULL,
    correct INTEGER DEFAULT NULL,
    UNIQUE(match_id, user_id),
    FOREIGN KEY (match_id) REFERENCES matches(id)
  );

  CREATE TABLE IF NOT EXISTS leaderboard (
    user_id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    points INTEGER DEFAULT 0,
    total_picks INTEGER DEFAULT 0,
    correct_picks INTEGER DEFAULT 0,
    streak INTEGER DEFAULT 0,
    best_streak INTEGER DEFAULT 0
  );
`);

// ─── WORLD CUP FLAGS ─────────────────────────────────────────────────────────

const FLAGS = {
  'Argentina': '🇦🇷', 'Australia': '🇦🇺', 'Austria': '🇦🇹', 'Belgium': '🇧🇪',
  'Bosnia & Herzegovina': '🇧🇦', 'Brazil': '🇧🇷', 'Canada': '🇨🇦', 'Cape Verde': '🇨🇻',
  'Colombia': '🇨🇴', 'Croatia': '🇭🇷', 'Czechia': '🇨🇿', 'DR Congo': '🇨🇩',
  'Ecuador': '🇪🇨', 'Egypt': '🇪🇬', 'England': '🏴󠁧󠁢󠁥󠁮󠁧󠁿', 'France': '🇫🇷',
  'Germany': '🇩🇪', 'Ghana': '🇬🇭', 'Haiti': '🇭🇹', 'Iran': '🇮🇷',
  'Iraq': '🇮🇶', 'Ivory Coast': '🇨🇮', 'Japan': '🇯🇵', 'Jordan': '🇯🇴',
  'Mexico': '🇲🇽', 'Morocco': '🇲🇦', 'Netherlands': '🇳🇱', 'New Zealand': '🇳🇿',
  'Norway': '🇳🇴', 'Panama': '🇵🇦', 'Paraguay': '🇵🇾', 'Portugal': '🇵🇹',
  'Qatar': '🇶🇦', 'Saudi Arabia': '🇸🇦', 'Scotland': '🏴󠁧󠁢󠁳󠁣󠁴󠁿', 'Senegal': '🇸🇳',
  'South Africa': '🇿🇦', 'South Korea': '🇰🇷', 'Spain': '🇪🇸', 'Sweden': '🇸🇪',
  'Switzerland': '🇨🇭', 'Tunisia': '🇹🇳', 'Turkey': '🇹🇷', 'Uruguay': '🇺🇾',
  'USA': '🇺🇸', 'Uzbekistan': '🇺🇿', 'Algeria': '🇩🇿', 'Curacao': '🇨🇼',
  'Jordan': '🇯🇴', 'Serbia': '🇷🇸', 'Senegal': '🇸🇳',
};

const STAGE_COLORS = {
  'Group Stage': 0x5865F2,
  'Round of 32': 0xFEE75C,
  'Round of 16': 0xEB459E,
  'Quarter-final': 0xED4245,
  'Semi-final': 0xE67E22,
  'Final': 0xF1C40F,
};

function flag(team) {
  return FLAGS[team] ?? '🏳️';
}

// ─── POINTS PER STAGE ────────────────────────────────────────────────────────

const STAGE_POINTS = {
  'Group Stage': 10,
  'Round of 32': 15,
  'Round of 16': 20,
  'Quarter-final': 25,
  'Semi-final': 30,
  'Final': 50,
};

// ─── SLASH COMMANDS ──────────────────────────────────────────────────────────

const commands = [
  new SlashCommandBuilder()
    .setName('addmatch')
    .setDescription('Add a World Cup match for prediction (admin only)')
    .addStringOption(o => o.setName('team_a').setDescription('First team (e.g. Brazil)').setRequired(true))
    .addStringOption(o => o.setName('team_b').setDescription('Second team (e.g. France)').setRequired(true))
    .addStringOption(o => o.setName('stage').setDescription('Tournament stage').setRequired(false)
      .addChoices(
        { name: 'Group Stage', value: 'Group Stage' },
        { name: 'Round of 32', value: 'Round of 32' },
        { name: 'Round of 16', value: 'Round of 16' },
        { name: 'Quarter-final', value: 'Quarter-final' },
        { name: 'Semi-final', value: 'Semi-final' },
        { name: 'Final', value: 'Final' },
      ))
    .addStringOption(o => o.setName('time').setDescription('Match time (e.g. Sun 15 Jun 10:00 AM AEST)').setRequired(false))
    .addStringOption(o => o.setName('venue').setDescription('Stadium / city').setRequired(false)),

  new SlashCommandBuilder()
    .setName('result')
    .setDescription('Set the result of a match and award points (admin only)')
    .addIntegerOption(o => o.setName('match_id').setDescription('Match ID').setRequired(true))
    .addStringOption(o => o.setName('winner').setDescription('Who won?').setRequired(true)
      .addChoices({ name: 'Team A', value: 'a' }, { name: 'Team B', value: 'b' })),

  new SlashCommandBuilder()
    .setName('lock')
    .setDescription('Lock predictions for a match (admin only)')
    .addIntegerOption(o => o.setName('match_id').setDescription('Match ID').setRequired(true)),

  new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('Show the World Cup prediction leaderboard'),

  new SlashCommandBuilder()
    .setName('mypicks')
    .setDescription('Show your World Cup prediction history'),

  new SlashCommandBuilder()
    .setName('openpicks')
    .setDescription('List all open matches you can still predict'),

  new SlashCommandBuilder()
    .setName('standings')
    .setDescription('Show everyone\'s stats in detail'),

].map(c => c.toJSON());

// ─── CLIENT ──────────────────────────────────────────────────────────────────

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once('ready', async () => {
  console.log(`✅ Logged in as ${client.user.tag}`);
  const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
  await rest.put(Routes.applicationCommands(client.user.id), { body: commands });
  console.log('✅ Slash commands registered');
});

// ─── INTERACTIONS ─────────────────────────────────────────────────────────────

client.on('interactionCreate', async interaction => {

  // ── Button picks ──
  if (interaction.isButton()) {
    const [action, matchId, pick] = interaction.customId.split(':');
    if (action !== 'pick') return;

    const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
    if (!match) return interaction.reply({ content: 'Match not found.', ephemeral: true });
    if (match.locked) return interaction.reply({ content: '🔒 Predictions for this match are locked.', ephemeral: true });

    const existing = db.prepare('SELECT * FROM predictions WHERE match_id = ? AND user_id = ?').get(matchId, interaction.user.id);

    db.prepare(`
      INSERT INTO predictions (match_id, user_id, username, pick)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(match_id, user_id) DO UPDATE SET pick = excluded.pick, username = excluded.username
    `).run(matchId, interaction.user.id, interaction.user.username, pick);

    const teamName = pick === 'a' ? match.team_a : match.team_b;
    const teamFlag = flag(teamName);
    const verb = existing ? 'switched your pick to' : 'locked in';
    const prevTeam = existing ? (existing.pick === 'a' ? match.team_a : match.team_b) : null;

    return interaction.reply({
      content: `${teamFlag} You ${verb} **${teamName}**${prevTeam ? ` (changed from ${flag(prevTeam)} ${prevTeam})` : ''}. Good luck! 🤞`,
      ephemeral: true
    });
  }

  if (!interaction.isChatInputCommand()) return;
  const { commandName } = interaction;

  // ── /addmatch ──
  if (commandName === 'addmatch') {
    if (!interaction.member.permissions.has('ManageGuild')) {
      return interaction.reply({ content: '❌ You need Manage Server permission.', ephemeral: true });
    }

    const teamA = interaction.options.getString('team_a');
    const teamB = interaction.options.getString('team_b');
    const stage = interaction.options.getString('stage') ?? 'Group Stage';
    const time = interaction.options.getString('time') ?? null;
    const venue = interaction.options.getString('venue') ?? null;
    const pts = STAGE_POINTS[stage];

    const result = db.prepare('INSERT INTO matches (team_a, team_b, stage, match_time, venue) VALUES (?, ?, ?, ?, ?)').run(teamA, teamB, stage, time, venue);
    const matchId = result.lastInsertRowid;

    const embed = new EmbedBuilder()
      .setTitle(`🌍 FIFA World Cup 2026 — ${stage}`)
      .setDescription(`**Match #${matchId}** — Who's going through?\n\u200b`)
      .addFields(
        { name: `${flag(teamA)} ${teamA}`, value: 'Click below to pick', inline: true },
        { name: 'vs', value: '\u200b', inline: true },
        { name: `${flag(teamB)} ${teamB}`, value: 'Click below to pick', inline: true },
      )
      .setColor(STAGE_COLORS[stage] ?? 0x5865F2)
      .setFooter({ text: `✅ Correct pick = +${pts} pts • Predictions lock at kickoff` })
      .setTimestamp();

    if (time) embed.addFields({ name: '🕐 Kickoff', value: time, inline: true });
    if (venue) embed.addFields({ name: '📍 Venue', value: venue, inline: true });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`pick:${matchId}:a`).setLabel(`${flag(teamA)} ${teamA}`).setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId(`pick:${matchId}:b`).setLabel(`${flag(teamB)} ${teamB}`).setStyle(ButtonStyle.Secondary),
    );

    return interaction.reply({ embeds: [embed], components: [row] });
  }

  // ── /lock ──
  if (commandName === 'lock') {
    if (!interaction.member.permissions.has('ManageGuild')) {
      return interaction.reply({ content: '❌ You need Manage Server permission.', ephemeral: true });
    }
    const matchId = interaction.options.getInteger('match_id');
    const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
    if (!match) return interaction.reply({ content: '❌ Match not found.', ephemeral: true });

    db.prepare('UPDATE matches SET locked = 1 WHERE id = ?').run(matchId);
    const count = db.prepare('SELECT COUNT(*) as c FROM predictions WHERE match_id = ?').get(matchId).c;

    return interaction.reply({
      embeds: [new EmbedBuilder()
        .setTitle('🔒 Predictions Locked')
        .setDescription(`Match #${matchId}: **${flag(match.team_a)} ${match.team_a}** vs **${flag(match.team_b)} ${match.team_b}**\n\n${count} predictions locked in. Use \`/result\` when the match ends.`)
        .setColor(0xED4245)]
    });
  }

  // ── /result ──
  if (commandName === 'result') {
    if (!interaction.member.permissions.has('ManageGuild')) {
      return interaction.reply({ content: '❌ You need Manage Server permission.', ephemeral: true });
    }

    const matchId = interaction.options.getInteger('match_id');
    const winner = interaction.options.getString('winner');
    const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);

    if (!match) return interaction.reply({ content: '❌ Match not found.', ephemeral: true });
    if (match.winner) return interaction.reply({ content: '❌ Result already set.', ephemeral: true });

    db.prepare('UPDATE matches SET winner = ?, locked = 1 WHERE id = ?').run(winner, matchId);

    const preds = db.prepare('SELECT * FROM predictions WHERE match_id = ?').all(matchId);
    const pts = STAGE_POINTS[match.stage] ?? 10;
    let correctCount = 0;
    const correctUsers = [];

    for (const pred of preds) {
      const correct = pred.pick === winner ? 1 : 0;
      db.prepare('UPDATE predictions SET correct = ? WHERE id = ?').run(correct, pred.id);

      const existing = db.prepare('SELECT * FROM leaderboard WHERE user_id = ?').get(pred.user_id);
      if (existing) {
        const newStreak = correct ? existing.streak + 1 : 0;
        db.prepare(`
          UPDATE leaderboard SET username = ?, points = points + ?, total_picks = total_picks + 1,
          correct_picks = correct_picks + ?, streak = ?, best_streak = MAX(best_streak, ?) WHERE user_id = ?
        `).run(pred.username, correct ? pts : 0, correct, newStreak, newStreak, pred.user_id);
      } else {
        db.prepare(`INSERT INTO leaderboard (user_id, username, points, total_picks, correct_picks, streak, best_streak)
          VALUES (?, ?, ?, 1, ?, ?, ?)`).run(pred.user_id, pred.username, correct ? pts : 0, correct, correct ? 1 : 0, correct ? 1 : 0);
      }

      if (correct) { correctCount++; correctUsers.push(pred.username); }
    }

    const winnerTeam = winner === 'a' ? match.team_a : match.team_b;
    const loserTeam = winner === 'a' ? match.team_b : match.team_a;

    const embed = new EmbedBuilder()
      .setTitle(`⚽ Result — Match #${matchId}`)
      .setDescription(`${flag(winnerTeam)} **${winnerTeam}** wins!\n${flag(loserTeam)} ~~${loserTeam}~~ eliminated`)
      .addFields(
        { name: '✅ Correct picks', value: `${correctCount}/${preds.length} got it right`, inline: true },
        { name: '🏆 Points awarded', value: `+${pts} pts each`, inline: true },
      )
      .setColor(0x57F287)
      .setTimestamp();

    if (correctUsers.length > 0 && correctUsers.length <= 10) {
      embed.addFields({ name: '🎉 Winners', value: correctUsers.map(u => `• ${u}`).join('\n') });
    }

    return interaction.reply({ embeds: [embed] });
  }

  // ── /leaderboard ──
  if (commandName === 'leaderboard') {
    const rows = db.prepare('SELECT * FROM leaderboard ORDER BY points DESC, correct_picks DESC LIMIT 10').all();
    if (!rows.length) return interaction.reply({ content: 'No predictions yet — be the first! 🌍', ephemeral: true });

    const medals = ['🥇', '🥈', '🥉'];
    const desc = rows.map((r, i) => {
      const medal = medals[i] ?? `**${i + 1}.**`;
      const acc = r.total_picks > 0 ? Math.round((r.correct_picks / r.total_picks) * 100) : 0;
      const streakStr = r.streak >= 3 ? ` 🔥${r.streak}` : r.streak <= -3 ? ` 🥶` : '';
      return `${medal} **${r.username}**${streakStr} — **${r.points} pts** (${r.correct_picks}/${r.total_picks} · ${acc}%)`;
    }).join('\n');

    const embed = new EmbedBuilder()
      .setTitle('🌍 World Cup 2026 — Prediction Leaderboard')
      .setDescription(desc)
      .setColor(0xF1C40F)
      .setFooter({ text: 'Group Stage: 10pts • R32: 15pts • R16: 20pts • QF: 25pts • SF: 30pts • Final: 50pts' })
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  }

  // ── /standings ──
  if (commandName === 'standings') {
    const rows = db.prepare('SELECT * FROM leaderboard ORDER BY points DESC').all();
    if (!rows.length) return interaction.reply({ content: 'No predictions yet!', ephemeral: true });

    const lines = rows.map((r, i) => {
      const acc = r.total_picks > 0 ? Math.round((r.correct_picks / r.total_picks) * 100) : 0;
      return `**${i + 1}. ${r.username}** — ${r.points}pts | ${r.correct_picks}/${r.total_picks} correct (${acc}%) | Best streak: ${r.best_streak}`;
    }).join('\n');

    const embed = new EmbedBuilder()
      .setTitle('📊 Full Standings — World Cup 2026')
      .setDescription(lines)
      .setColor(0x5865F2)
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  }

  // ── /mypicks ──
  if (commandName === 'mypicks') {
    const stats = db.prepare('SELECT * FROM leaderboard WHERE user_id = ?').get(interaction.user.id);
    const picks = db.prepare(`
      SELECT p.*, m.team_a, m.team_b, m.stage, m.winner FROM predictions p
      JOIN matches m ON p.match_id = m.id WHERE p.user_id = ? ORDER BY p.id DESC LIMIT 15
    `).all(interaction.user.id);

    if (!picks.length) return interaction.reply({ content: 'No picks yet! Find an open match and click your prediction.', ephemeral: true });

    const lines = picks.map(p => {
      const picked = p.pick === 'a' ? p.team_a : p.team_b;
      const pts = STAGE_POINTS[p.stage] ?? 10;
      if (p.correct === null) return `⏳ ${flag(p.team_a)} ${p.team_a} vs ${flag(p.team_b)} ${p.team_b} — picked ${flag(picked)} ${picked}`;
      return p.correct
        ? `✅ ${flag(p.team_a)} ${p.team_a} vs ${flag(p.team_b)} ${p.team_b} — ${flag(picked)} ${picked} **+${pts}pts**`
        : `❌ ${flag(p.team_a)} ${p.team_a} vs ${flag(p.team_b)} ${p.team_b} — ${flag(picked)} ${picked}`;
    }).join('\n');

    const acc = stats && stats.total_picks > 0 ? Math.round((stats.correct_picks / stats.total_picks) * 100) : 0;

    const embed = new EmbedBuilder()
      .setTitle(`⚽ ${interaction.user.username}'s World Cup Picks`)
      .setDescription(lines)
      .addFields(
        { name: '🏆 Points', value: `${stats?.points ?? 0}`, inline: true },
        { name: '🎯 Accuracy', value: `${acc}%`, inline: true },
        { name: '🔥 Streak', value: `${stats?.streak ?? 0}`, inline: true },
      )
      .setColor(0x5865F2)
      .setTimestamp();

    return interaction.reply({ embeds: [embed], ephemeral: true });
  }

  // ── /openpicks ──
  if (commandName === 'openpicks') {
    const open = db.prepare('SELECT * FROM matches WHERE locked = 0 AND winner IS NULL ORDER BY id DESC LIMIT 8').all();
    if (!open.length) return interaction.reply({ content: 'No open matches right now. Check back soon! ⏳', ephemeral: true });

    const lines = open.map(m => {
      const pts = STAGE_POINTS[m.stage] ?? 10;
      const time = m.match_time ? ` · ${m.match_time}` : '';
      return `**#${m.id}** ${flag(m.team_a)} ${m.team_a} vs ${flag(m.team_b)} ${m.team_b} *(${m.stage} · +${pts}pts)*${time}`;
    }).join('\n');

    const embed = new EmbedBuilder()
      .setTitle('📋 Open Predictions — World Cup 2026')
      .setDescription(lines + '\n\nScroll up to find the match and click your pick!')
      .setColor(0x57F287);

    return interaction.reply({ embeds: [embed], ephemeral: true });
  }
});

client.login(process.env.DISCORD_TOKEN);
