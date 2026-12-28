const { FILES } = require('../config');
const { scoped, writeJson } = require('./storage');
const { logging } = require('./logging');

// Per server: userId -> { nick, joined }
const data = scoped(FILES.nicklock);
const save = () => writeJson(FILES.nicklock, data);

function set(userId, nick) {
  data[userId] = { nick, joined: null };
  save();
}

function remove(userId) {
  if (!data[userId]) return false;
  delete data[userId];
  save();
  return true;
}

const list = () => Object.entries(data);

// Puts the saved nickname on a member. Returns true if it is now applied.
async function apply(member) {
  const entry = data[member.id];
  if (!entry) return false;
  try {
    if (member.nickname !== entry.nick) await member.setNickname(entry.nick, 'Locked nickname');
  } catch (err) {
    logging('warn', 'Could not apply locked nickname', `${member.user.tag} in ${member.guild.name}: ${err.message}`);
    return false;
  }
  data[member.id] = { nick: entry.nick, joined: member.joinedTimestamp };
  save();
  return true;
}

// Catches people who rejoined while the bot was offline
async function catchUp(guild) {
  for (const [userId, entry] of list()) {
    const member = await guild.members.fetch(userId).catch(() => null);
    if (member && member.joinedTimestamp !== entry.joined) await apply(member);
  }
}

module.exports = { set, remove, list, apply, catchUp };
