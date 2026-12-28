const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { logging } = require('./logging');

const COLORS = { dark: 0x2b2d31, blood: 0xa4161a, gold: 0xd4af37, green: 0x2ecc71, purple: 0x6a0dad };

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const shuffle = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((v) => v[1]);
const clean = (text) => text.trim().toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const button = (id, label, style = ButtonStyle.Secondary) =>
  new ButtonBuilder().setCustomId(`exile:${id}`).setLabel(label).setStyle(style);

const rows = (buttons, size = 3) => {
  const out = [];
  for (let i = 0; i < buttons.length; i += size) out.push(new ActionRowBuilder().addComponents(buttons.slice(i, i + size)));
  return out;
};

const card = (title, description, color = COLORS.dark) => ({ embeds: [{ title, description, color }] });

const send = (s, payload) => (s.over ? Promise.resolve(null) : s.channel.send(payload).catch(() => null));
const say = (s, title, description, color) => send(s, card(title, description, color));
const whisper = (i, content) => i.reply({ content, flags: 64 }).catch(() => {});

// Seconds allowed, after difficulty and sabotage
const limit = (s, seconds) => Math.max(4, Math.round(seconds * s.rules.speed * (s.rushed ? 0.7 : 1)));
const deadline = (seconds) => `<t:${Math.floor(Date.now() / 1000) + seconds}:R>`;

function watch(s, message, seconds, onPress) {
  return new Promise((resolve) => {
    if (!message || s.over) return resolve();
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
      resolve();
    });
  });
}

const disarm = (message) => message?.edit({ components: [] }).catch(() => {});

async function vote(s, title, description, yes, no, seconds = 25) {
  const votes = new Map();
  const message = await send(s, {
    ...card(title, `${description}\n\nVoting closes ${deadline(seconds)}.`, COLORS.purple),
    components: rows([button('yes', yes, ButtonStyle.Success), button('no', no, ButtonStyle.Danger)]),
  });
  await watch(s, message, seconds, async (i, id) => {
    if (i.user.id === s.userId) return void (await whisper(i, 'Prisoners don’t get a vote.'));
    votes.set(i.user.id, id);
    await whisper(i, 'Vote counted.');
  });
  disarm(message);
  const all = [...votes.values()];
  return { yes: all.filter((v) => v === 'yes').length, no: all.filter((v) => v === 'no').length };
}

// Waits for the prisoner to type something that passes check(). Enforces the manners curse.
async function answer(s, seconds, check, { once = false } = {}) {
  const until = Date.now() + seconds * 1000;
  while (!s.over && Date.now() < until) {
    const got = await s.channel
      .awaitMessages({ filter: (m) => m.author.id === s.userId, max: 1, time: until - Date.now() })
      .catch(() => null);
    const message = got?.first();
    if (!message) return false;
    let text = message.content;
    if (/[\u200B-\u200D\u2060]/.test(text)) {
      await say(s, '🚨 COPY-PASTE DETECTED', 'Type it with your own grubby fingers.', COLORS.blood);
      await s.hurt(10);
      continue;
    }
    if (s.manners) {
      const polite = /[\s,]*your majesty[\s.!]*$/i;
      if (!polite.test(text)) {
        await message.delete().catch(() => {});
        await say(s, '👑 MANNERS', 'That didn’t end with **your majesty**, so it never happened.', COLORS.blood);
        await s.hurt(3);
        continue;
      }
      text = text.replace(polite, '');
    }
    if (check(text)) return true;
    await message.react('❌').catch(() => {});
    if (once) return false;
  }
  return false;
}

module.exports = { COLORS, pick, shuffle, clean, sleep, button, rows, card, send, say, whisper, limit, deadline, watch, disarm, vote, answer, ButtonStyle };
