const { ChannelType, PermissionFlagsBits: P } = require('discord.js');
const store = require('./trollStore');
const { runIn } = require('./storage');
const { logging } = require('./logging');
const { isOptedOut } = require('./optOut');
const ui = require('./exileUi');
const { FLOORS } = require('./exileFloors');
const { COLORS, pick, sleep, button, rows, send, say, whisper, watch, disarm, vote, ButtonStyle } = ui;

const sessions = new Map(); // guild id -> live session

const MODES = {
  normal: { speed: 1.2, runes: 5, questions: 4, strikes: 2, traps: 6, lives: 3, words: 3, length: 100, boss: 3, pick: 8, scramble: false, drop: 2 },
  hard: { speed: 1, runes: 6, questions: 5, strikes: 1, traps: 8, lives: 2, words: 4, length: 150, boss: 4, pick: 7, scramble: false, drop: 2 },
  nightmare: { speed: 0.8, runes: 8, questions: 7, strikes: 0, traps: 9, lives: 1, words: 5, length: 220, boss: 5, pick: 6, scramble: true, drop: 1 },
};

const RANKS = [
  { below: 76, nick: 'Lowly Prisoner' },
  { below: 51, nick: 'Dungeon Goblin' },
  { below: 26, nick: 'Soggy Worm' },
  { below: 1, nick: 'Overlord’s Footstool' },
];

async function hurt(s, amount) {
  if (s.over) return;
  s.dignity = Math.max(0, s.dignity - amount);
  const rank = RANKS.filter((r) => s.dignity < r.below).length;
  if (rank <= s.rank) return;
  s.rank = rank;
  const nick = RANKS[rank - 1].nick;
  const ok = await s.member.setNickname(nick, 'Exile').then(() => true, () => false);
  await say(s, '🪤 DEMOTED', `<@${s.userId}> is now officially ${ok ? `**${nick}**` : `a **${nick}** in spirit`}.`, COLORS.blood);
}

function boardPayload(s) {
  const bar = '█'.repeat(Math.round(s.dignity / 10)).padEnd(10, '░');
  const floors = FLOORS.map((f, n) => `${n < s.floor ? '✅' : n === s.floor ? '▶️' : '🔒'} Floor ${n + 1} · ${f.name}`).join('\n');
  return {
    embeds: [{
      title: `⛓️ THE DUNGEON · ${s.mode.toUpperCase()}`,
      description: `**Prisoner:** <@${s.userId}>\n**Dignity:** \`${bar}\` ${s.dignity}%\n**Sentence ends:** <t:${s.until}:R>\n\n${floors}${s.manners ? '\n\n👑 **Curse:** end every message with **your majesty**' : ''}${s.shield ? '\n🛡️ Next failure is forgiven' : ''}${s.rushed ? '\n⏱️ Next floor is rushed' : ''}`,
      color: COLORS.blood,
      footer: { text: 'Crowd: 🗝️ 3 people forgive a failure · ⛓️ 3 people speed up the next floor' },
    }],
    components: rows([button('tomato', '🍅 Tomato'), button('key', '🗝️ Bribe guard', ButtonStyle.Success), button('trap', '⛓️ Sabotage', ButtonStyle.Danger)]),
  };
}

// Re-posts the status board at the bottom of the chat, with fresh crowd buttons
async function board(s) {
  s.boardCollector?.stop();
  await s.boardMessage?.delete().catch(() => {});
  s.boardMessage = await send(s, boardPayload(s));
  if (!s.boardMessage) return;
  s.boardCollector = s.boardMessage.createMessageComponentCollector({ time: s.ms });
  s.collectors.add(s.boardCollector);
  s.boardCollector.on('collect', (i) => crowd(s, i).catch((err) => logging('warn', 'Exile crowd button failed', err.message)));
}

async function crowd(s, i) {
  const id = i.customId.slice(6);
  if (i.user.id === s.userId) return whisper(i, 'Nice try, prisoner.');
  if (Date.now() < (s.cooldowns.get(i.user.id) || 0)) return whisper(i, 'Slow down, you menace.');
  s.cooldowns.set(i.user.id, Date.now() + 8000);
  await i.deferUpdate().catch(() => {});

  if (id === 'tomato') {
    s.tomatoes++;
    await hurt(s, 2);
    if (s.tomatoes % 5 === 0) {
      await say(s, '🍅🍅🍅 TOMATO STORM', `<@${s.userId}> is now more sauce than person.`, COLORS.blood);
      await hurt(s, 8);
    }
  } else {
    const group = id === 'key' ? s.helpers : s.saboteurs;
    group.add(i.user.id);
    if (group.size < 3) await send(s, { content: `${id === 'key' ? '🗝️' : '⛓️'} **${i.user.username}** is plotting (${group.size}/3)` });
    else {
      group.clear();
      if (id === 'key') s.shield = true;
      else s.rushed = true;
    }
  }
  await s.boardMessage?.edit(boardPayload(s)).catch(() => {});
}

async function play(s) {
  await send(s, {
    content: `<@${s.userId}>`,
    allowedMentions: { users: [s.userId] },
    embeds: [{
      title: '⛓️ YOU HAVE BEEN EXILED',
      description: 'Climb **five floors** to earn a hearing.\nFail and you lose dignity. Keep failing and you fall back down.\nMessages sent outside this channel get eaten.\n\nThe first trial begins in 15 seconds.',
      color: COLORS.blood,
    }],
  });
  await sleep(15000);
  let streak = 0;

  while (!s.over) {
    while (!s.over && s.floor < FLOORS.length) {
      await board(s);
      await sleep(5000);
      if (s.over) return;
      const rushed = s.rushed;
      const won = await FLOORS[s.floor].run(s);
      if (s.over) return;
      if (rushed) s.rushed = false;

      if (won) {
        streak = 0;
        await say(s, `✅ Floor ${s.floor + 1} cleared`, pick(['The guards are mildly annoyed.', 'Somehow. Nobody can explain it.', 'Even a worm climbs eventually.']), COLORS.green);
        s.floor++;
      } else if (s.shield) {
        s.shield = false;
        await say(s, '🛡️ The bribe pays off', 'That failure never happened. Try the floor again.', COLORS.gold);
      } else {
        s.fails++;
        streak++;
        await say(s, '❌ FAILURE', pick(['A rat watched that and left.', 'The torches dimmed out of embarrassment.', 'Your ancestors have muted the channel.']), COLORS.blood);
        await hurt(s, 15);
        if (!s.manners) {
          s.manners = true;
          await say(s, '👑 CURSED WITH MANNERS', 'From now on every message must end with **your majesty**.', COLORS.gold);
        }
        if (streak >= s.rules.drop && s.floor > 0) {
          streak = 0;
          s.floor--;
          await say(s, '🕳️ THE FLOOR GIVES WAY', `Down you go, back to **${FLOORS[s.floor].name}**.`, COLORS.blood);
        }
      }
      await sleep(3000);
    }
    if (s.over) return;

    const result = await vote(s, '🏛️ THE FINAL HEARING', `<@${s.userId}> climbed all five floors. Freedom?`, '🕊️ Free them', '🔒 Throw them back', 30);
    if (s.over) return;
    if (result.no <= result.yes || s.appealed) break;
    s.appealed = true;
    s.floor = FLOORS.length - 2;
    await say(s, '🔨 REJECTED', 'The crowd sends you back down two floors. This only happens once.', COLORS.blood);
  }
  await end(s.guild, '🕊️ Escaped');
}

async function start(guild, origin, { userId, ms, mode }) {
  if (sessions.has(guild.id) || store.get('exile')) return { error: 'Someone is already in the dungeon. Use `!!exile end` first.' };
  const me = guild.members.me;
  if (!me.permissions.has([P.ManageChannels, P.ManageMessages])) return { error: 'I need **Manage Channels** and **Manage Messages**.' };
  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member) return { error: 'That person isn’t in this server.' };
  if (member.user.bot) return { error: 'Bots can’t be exiled.' };
  if (isOptedOut(userId)) return { error: 'They opted out of the bot, so they can’t be exiled.' };

  const talk = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory];
  const channel = await guild.channels.create({
    name: `dungeon-${member.user.username}`.slice(0, 90),
    type: ChannelType.GuildText,
    parent: origin.parentId ?? null,
    permissionOverwrites: [
      { id: guild.roles.everyone.id, allow: talk },
      { id: me.id, allow: talk },
      { id: userId, allow: talk },
    ],
  });

  const s = {
    guild, channel, member, userId, ms, mode, rules: MODES[mode], floor: 0, dignity: 100, rank: 0, fails: 0, tomatoes: 0,
    until: Math.floor((Date.now() + ms) / 1000), over: false, manners: false, shield: false, rushed: false, appealed: false,
    collectors: new Set(), helpers: new Set(), saboteurs: new Set(), cooldowns: new Map(),
  };
  s.hurt = (amount) => hurt(s, amount);
  sessions.set(guild.id, s);
  store.set('exile', { userId, channelId: channel.id, nick: member.nickname, originId: origin.id });

  s.timer = setTimeout(() => {
    runIn(guild.id, () => end(guild, '⌛ Time served')).catch(() => {});
  }, ms);
  play(s).catch(async (err) => {
    logging('error', 'Exile game failed', err.message);
    await end(guild, '💥 The dungeon collapsed').catch(() => {});
  });
  return { channel };
}

async function end(guild, title) {
  const state = store.get('exile');
  const s = sessions.get(guild.id);
  if (!state && !s) return false;
  sessions.delete(guild.id);

  let report = '';
  if (s) {
    report = `\nFloors cleared: **${s.floor}/${FLOORS.length}** · Failures: **${s.fails}** · Tomatoes eaten: **${s.tomatoes}** · Dignity left: **${s.dignity}%**`;
    await say(s, title, report, COLORS.gold);
    s.over = true;
    clearTimeout(s.timer);
    for (const collector of s.collectors) collector.stop();
    disarm(s.boardMessage);
  }
  if (!state) return true;
  store.set('exile', null);

  const member = await guild.members.fetch(state.userId).catch(() => null);
  if (member && member.nickname !== state.nick) await member.setNickname(state.nick, 'Exile over').catch(() => {});

  const origin = await guild.channels.fetch(state.originId).catch(() => null);
  await origin?.send({ embeds: [{ title, description: `<@${state.userId}> has left the dungeon.${report}`, color: COLORS.gold }] }).catch(() => {});

  const channel = await guild.channels.fetch(state.channelId).catch(() => null);
  if (channel) setTimeout(() => channel.delete('Exile over').catch(() => {}), 20000);
  return true;
}

// Eats anything the prisoner says outside the dungeon
async function guardMessage(message) {
  const s = sessions.get(message.guild.id);
  if (!s || s.over || message.author.id !== s.userId) return;
  if (message.channel.id === s.channel.id) return;
  await message.delete().catch(() => {});
  if (Date.now() < (s.escapeNotice || 0)) return;
  s.escapeNotice = Date.now() + 10000;
  await say(s, '🚨 ESCAPE ATTEMPT', `<@${s.userId}> tried talking in <#${message.channel.id}>. The guards ate it.`, COLORS.blood);
  await hurt(s, 5);
}

// A restart loses the game, so release whoever was in it
const resume = (guild) => (sessions.has(guild.id) ? null : end(guild, '🔌 The dungeon lost power'));

module.exports = { start, end, guardMessage, resume, MODES };
