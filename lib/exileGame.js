const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits: P } = require('discord.js');
const store = require('./trollStore');
const { runIn } = require('./storage');
const { logging } = require('./logging');

const sessions = new Map(); // guild id -> live session

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const shuffle = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((v) => v[1]);
const clean = (text) => text.trim().toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const button = (id, label, style = ButtonStyle.Secondary) =>
  new ButtonBuilder().setCustomId(`exile:${id}`).setLabel(label).setStyle(style);

const say = (s, content, extra = {}) =>
  s.over ? Promise.resolve(null) : s.channel.send({ content, ...extra }).catch(() => null);

// Waits for the exiled person to type something that passes check()
async function answer(s, seconds, check) {
  const deadline = Date.now() + seconds * 1000;
  while (!s.over && Date.now() < deadline) {
    const got = await s.channel
      .awaitMessages({ filter: (m) => m.author.id === s.userId, max: 1, time: deadline - Date.now() })
      .catch(() => null);
    const message = got?.first();
    if (!message) return false;
    if (check(message.content)) return true;
    await message.react('❌').catch(() => {});
  }
  return false;
}

// Posts buttons and collects presses until time runs out or onPress returns true
function buttons(s, content, list, seconds, onPress) {
  return new Promise(async (resolve) => {
    const message = await say(s, content, { components: [new ActionRowBuilder().addComponents(list)] });
    if (!message) return resolve();
    const collector = message.createMessageComponentCollector({ time: seconds * 1000 });
    s.collectors.add(collector);
    collector.on('collect', async (i) => {
      try {
        if (await onPress(i, i.customId.slice(6))) collector.stop();
      } catch (err) {
        logging('warn', 'Exile button failed', err.message);
      }
    });
    collector.on('end', () => {
      s.collectors.delete(collector);
      message.edit({ components: [] }).catch(() => {});
      resolve();
    });
  });
}

const whisper = (i, content) => i.reply({ content, flags: 64 }).catch(() => {});

async function vote(s, question, yes, no, seconds = 25) {
  const votes = new Map();
  await buttons(s, question, [button('yes', yes, ButtonStyle.Success), button('no', no, ButtonStyle.Danger)], seconds, async (i, id) => {
    if (i.user.id === s.userId) return void (await whisper(i, 'Prisoners don’t get a vote.'));
    votes.set(i.user.id, id);
    await whisper(i, 'Vote counted.');
  });
  const all = [...votes.values()];
  return all.filter((v) => v === 'yes').length >= all.filter((v) => v === 'no').length;
}

const CHALLENGES = [
  async function grovel(s) {
    const word = pick(['magnificent', 'unworthy', 'potato', 'soggy', 'majestic', 'crumb']);
    await say(s, `🙇 **GROVEL.** Apologise to the Overlord in one message using the word **${word}**. 60 seconds.`);
    let apology = '';
    const wrote = await answer(s, 60, (t) => {
      apology = t;
      return clean(t).includes(word) && t.length >= 25;
    });
    if (!wrote) return false;
    return vote(s, `⚖️ The court heard:\n> ${apology.slice(0, 300).replace(/\n/g, ' ')}\nWas that pathetic enough?`, 'Accept', 'Reject');
  },

  async function riddle(s) {
    const [question, key] = pick([
      ['What has keys but can’t open a single lock?', 'piano'],
      ['What gets wetter the more it dries?', 'towel'],
      ['What has a neck but no head?', 'bottle'],
      ['The more you take, the more you leave behind. What are they?', 'footsteps'],
      ['What can you catch but not throw?', 'cold'],
      ['What has hands but cannot clap?', 'clock'],
    ]);
    await say(s, `🗿 **THE STONE FACE SPEAKS.** ${question} (45 seconds)`);
    return answer(s, 45, (t) => clean(t).includes(key));
  },

  async function reverse(s) {
    const phrase = pick(['i am a soggy biscuit', 'the overlord is great', 'i smell like old cheese', 'please free this goblin']);
    await say(s, `🔁 **CURSED TONGUE.** Type this completely backwards: **${phrase}** (60 seconds)`);
    const target = [...phrase].reverse().join('');
    return answer(s, 60, (t) => clean(t) === target);
  },

  async function scramble(s) {
    const word = pick(['dungeon', 'peasant', 'banishment', 'overlord', 'goblin', 'torture', 'freedom']);
    let mixed = word;
    while (mixed === word) mixed = shuffle([...word]).join('');
    await say(s, `🧩 **SCRAWLED ON THE WALL:** \`${mixed}\`. Unscramble it. (30 seconds)`);
    return answer(s, 30, (t) => clean(t) === word);
  },

  async function doors(s) {
    const safe = pick(['a', 'b', 'c']);
    let chosen = null;
    await buttons(s, `🚪 **THREE DOORS.** One leads onward. The crowd can shout advice, truthful or not.`,
      [button('a', 'Damp door'), button('b', 'Hairy door'), button('c', 'Door that giggles')], 30, async (i, id) => {
        if (i.user.id !== s.userId) return void (await whisper(i, 'Not your door, spectator.'));
        chosen = id;
        await i.deferUpdate().catch(() => {});
        return true;
      });
    if (chosen !== safe) await say(s, pick(['🐊 Behind it: one very offended crocodile.', '🥣 Behind it: a lake of cold porridge.', '🐝 Bees. So many bees.']));
    return chosen === safe;
  },

  async function dance(s) {
    const count = 4 + Math.floor(Math.random() * 6);
    const emoji = pick(['💃', '🕺', '🐔', '🦆']);
    await say(s, `🎶 **DANCE FOR THE COURT.** Send exactly **${count}** × ${emoji} in one message. (20 seconds)`);
    return answer(s, 20, (t) => t.replace(/\s/g, '') === emoji.repeat(count));
  },

  async function rat(s) {
    await say(s, '🐀 A rat is eyeing your lunch. Wait for it to lunge, **then** type `whack`. Early hits don’t count.');
    await sleep(3000 + Math.random() * 7000);
    if (s.over) return false;
    await say(s, '🐀💨 **IT LUNGES!**');
    return answer(s, 6, (t) => clean(t) === 'whack');
  },
];

const HECKLES = {
  tomato: ['🍅 {who} splats {them} with a tomato.', '🍅 {who} throws a whole tin of tomatoes. Still in the tin.', '🥬 {who} hurls a suspicious cabbage at {them}.'],
  key: '🗝️ {who} slips {them} a bent key.',
  trap: '⛓️ {who} rats {them} out to the guards.',
};

// The spectator panel that stays up for the whole game
function crowdPanel(s) {
  const wait = new Map();
  const keys = new Set();
  const traps = new Set();
  return buttons(
    s,
    `👀 **SPECTATORS:** meddle as you like.\n🍅 lowers their dignity · 🗝️ 3 people = one fewer trial · ⛓️ 3 people = one more trial`,
    [button('tomato', '🍅 Tomato'), button('key', '🗝️ Help', ButtonStyle.Success), button('trap', '⛓️ Sabotage', ButtonStyle.Danger)],
    Math.ceil(s.ms / 1000),
    async (i, id) => {
      if (i.user.id === s.userId) return void (await whisper(i, 'Nice try, prisoner.'));
      if (Date.now() < (wait.get(i.user.id) || 0)) return void (await whisper(i, 'Slow down, you menace.'));
      wait.set(i.user.id, Date.now() + 15000);
      await i.deferUpdate().catch(() => {});
      const line = id === 'tomato' ? pick(HECKLES.tomato) : HECKLES[id];
      await say(s, line.replace('{who}', `**${i.user.username}**`).replace('{them}', `<@${s.userId}>`));
      if (id === 'tomato') await hurt(s, 5);
      if (id === 'key' && s.helps < 2) {
        keys.add(i.user.id);
        if (keys.size >= 3) {
          keys.clear();
          s.helps++;
          s.needed = Math.max(s.passed + 1, s.needed - 1);
          await say(s, `🗝️ The crowd’s keys worked: ${s.needed} trials needed now.`);
        }
      }
      if (id === 'trap' && s.traps < 3) {
        traps.add(i.user.id);
        if (traps.size >= 3) {
          traps.clear();
          s.traps++;
          s.needed++;
          await say(s, `⛓️ Betrayal! ${s.needed} trials needed now.`);
        }
      }
    }
  );
}

async function hurt(s, amount) {
  if (s.over) return;
  s.dignity = Math.max(0, s.dignity - amount);
  if (s.dignity === 0 && !s.shamed) {
    s.shamed = true;
    const ok = await s.member.setNickname('Dungeon Goblin', 'Exile').then(() => true, () => false);
    if (ok) await say(s, `🪤 <@${s.userId}> has no dignity left and is now known as **Dungeon Goblin**.`);
  }
}

async function play(s) {
  await say(
    s,
    `⛓️ <@${s.userId}> **HAS BEEN EXILED.**\nPass **${s.needed} trials** to earn a hearing, or rot here for ${store.showTime(s.ms)}. Messages sent anywhere else get devoured.`,
    { allowedMentions: { users: [s.userId] } }
  );
  crowdPanel(s);
  let bag = [];
  let retried = false;
  while (!s.over) {
    while (!s.over && s.passed < s.needed) {
      await sleep(4000);
      if (s.over) return;
      if (!bag.length) bag = shuffle(CHALLENGES);
      const won = await bag.pop()(s);
      if (s.over) return;
      if (won) {
        s.passed++;
        await say(s, `✅ Trial passed. **${s.passed}/${s.needed}** · dignity ${s.dignity}%`);
      } else {
        await say(s, `❌ Pathetic. **${s.passed}/${s.needed}** · dignity ${Math.max(0, s.dignity - 20)}%`);
        await hurt(s, 20);
      }
    }
    if (s.over) return;
    const free = await vote(s, `🏛️ **FINAL HEARING.** Does <@${s.userId}> go free?`, 'Free them', 'Let them rot', 30);
    if (s.over) return;
    if (free || retried) break;
    retried = true;
    s.needed++;
    await say(s, '🔨 The crowd has spoken: **one more trial.**');
  }
  await end(s.guild, '🕊️ Released. Try not to be so exileable next time.');
}

async function start(guild, origin, { userId, ms, trials }) {
  if (sessions.has(guild.id) || store.get('exile')) return { error: 'Someone is already in the dungeon. Use `!!exile end` first.' };
  const me = guild.members.me;
  if (!me.permissions.has([P.ManageChannels, P.ManageMessages])) return { error: 'I need **Manage Channels** and **Manage Messages**.' };
  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member) return { error: 'That person isn’t in this server.' };
  if (member.user.bot) return { error: 'Bots can’t be exiled.' };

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
    guild, channel, member, userId, ms, needed: trials, passed: 0, dignity: 100,
    helps: 0, traps: 0, shamed: false, over: false, collectors: new Set(), originId: origin.id,
  };
  sessions.set(guild.id, s);
  store.set('exile', { userId, channelId: channel.id, nick: member.nickname, originId: origin.id });

  s.timer = setTimeout(() => {
    runIn(guild.id, () => end(guild, '⌛ Time served. Crawl back to society.')).catch(() => {});
  }, ms);
  play(s).catch(async (err) => {
    logging('error', 'Exile game failed', err.message);
    await end(guild, 'The dungeon collapsed. You’re free.').catch(() => {});
  });
  return { channel };
}

async function end(guild, farewell) {
  const state = store.get('exile');
  const s = sessions.get(guild.id);
  if (!state && !s) return false;
  sessions.delete(guild.id);

  if (s) {
    await say(s, farewell);
    s.over = true;
    clearTimeout(s.timer);
    for (const collector of s.collectors) collector.stop();
  }
  if (!state) return true;
  store.set('exile', null);

  const member = await guild.members.fetch(state.userId).catch(() => null);
  if (member && member.nickname !== state.nick) await member.setNickname(state.nick, 'Exile over').catch(() => {});

  const origin = await guild.channels.fetch(state.originId).catch(() => null);
  await origin?.send(`${farewell} (<@${state.userId}>)`).catch(() => {});

  const channel = await guild.channels.fetch(state.channelId).catch(() => null);
  if (channel) setTimeout(() => channel.delete('Exile over').catch(() => {}), 15000);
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
  await say(s, `🚨 <@${s.userId}> tried to escape by talking in <#${message.channel.id}>. The guards ate the message.`);
}

// A restart loses the game, so release whoever was in it
const resume = (guild) => (sessions.has(guild.id) ? null : end(guild, '🔌 The dungeon lost power. You’re free.'));

module.exports = { start, end, guardMessage, resume, CHALLENGES };
