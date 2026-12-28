const store = require('./trollStore');
const { runIn } = require('./storage');
const { logging } = require('./logging');
const { isOptedOut } = require('./optOut');

const MAX_MEMBERS = 150;
const timers = new Map();
const running = new Map(); // guild id -> { cancelled, work }

const rename = (member, nick) => member.setNickname(nick, 'Overlord coup').then(() => true, () => false);

async function start(guild, channel, { leaderId, ms, leader, peasant }) {
  if (store.get('coup')) return { error: 'A coup is already running. Use `!!coup end` first.' };

  const all = await guild.members.fetch();
  const target = all.get(leaderId);
  if (!target) return { error: 'That person isn’t in this server.' };

  const people = [...all.values()]
    .filter((m) => !m.user.bot && m.manageable && !isOptedOut(m.id) && m.id !== leaderId)
    .slice(0, MAX_MEMBERS);
  if (target.manageable) people.unshift(target);
  if (!people.length) return { error: 'I can’t rename anyone. I need **Manage Nicknames** and a higher role.' };

  const originals = {};
  for (const m of people) originals[m.id] = m.nickname;
  const state = { originals, channelId: channel.id, endsAt: null, ms };
  store.set('coup', state);

  const job = { cancelled: false, work: null };
  running.set(guild.id, job);

  job.work = (async () => {
    let number = 1;
    for (const member of people) {
      if (job.cancelled) return;
      const nick = member.id === leaderId ? leader : `${peasant} #${number++}`;
      await rename(member, nick.slice(0, 32));
    }
    if (job.cancelled) return;
    state.endsAt = Date.now() + ms;
    store.set('coup', state);
    schedule(guild, ms);
    await channel
      .send(`👑 **THE COUP IS COMPLETE.** All kneel before <@${leaderId}> for ${store.showTime(ms)}.`)
      .catch(() => {});
  })().catch((err) => logging('error', 'Coup failed', err.message));

  return { count: people.length };
}

function schedule(guild, ms) {
  clearTimeout(timers.get(guild.id));
  const timer = setTimeout(() => {
    runIn(guild.id, () => end(guild)).catch((err) => logging('error', 'Coup restore failed', err.message));
  }, Math.max(ms, 1000));
  timers.set(guild.id, timer);
}

async function end(guild) {
  const state = store.get('coup');
  if (!state) return false;
  const job = running.get(guild.id);
  if (job) {
    job.cancelled = true;
    await job.work;
    running.delete(guild.id);
  }
  clearTimeout(timers.get(guild.id));
  timers.delete(guild.id);

  for (const [userId, nick] of Object.entries(state.originals)) {
    const member = await guild.members.fetch(userId).catch(() => null);
    if (member && member.nickname !== nick) await rename(member, nick);
  }
  store.set('coup', null);

  const channel = await guild.channels.fetch(state.channelId).catch(() => null);
  await channel?.send('⚔️ The coup has collapsed. Order (and names) restored.').catch(() => {});
  return true;
}

// After a restart: finish or re-time a coup that was still running
async function resume(guild) {
  const state = store.get('coup');
  if (!state) return;
  if (!state.endsAt || state.endsAt <= Date.now()) await end(guild);
  else schedule(guild, state.endsAt - Date.now());
}

module.exports = { start, end, resume };
