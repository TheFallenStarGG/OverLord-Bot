const nickLock = require('../lib/nickLock');

const USAGE = 'Usage: `!!nicklock @user <nickname>` · `!!nicklock remove @user` · `!!nicklock list`';
const TARGET = /^(?:<@!?(\d{17,20})>|(\d{17,20}))/;

module.exports = {
  name: '!!nicklock',
  usage: '!!nicklock <@user|id> <nickname> | remove <@user|id> | list',
  description: 'Owner only. Set a nickname that comes back whenever they rejoin.',
  access: 'owner',

  async run(message, arg, ctx) {
    if (!ctx.isOwner) return;
    if (!message.guild) return message.reply('This only works in a server.');

    let raw = ctx.rawArg.trim();

    if (!raw || raw.toLowerCase() === 'list') {
      const entries = nickLock.list();
      if (!entries.length) return message.reply(`No locked nicknames yet.\n${USAGE}`);
      const lines = entries.map(([id, e]) => `• <@${id}> → **${e.nick}**`);
      return message.reply(lines.join('\n').slice(0, 1900));
    }

    const removing = /^remove\s+/i.test(raw);
    if (removing) raw = raw.replace(/^remove\s+/i, '');

    const match = raw.match(TARGET);
    if (!match) return message.reply(USAGE);
    const userId = match[1] || match[2];

    if (removing) {
      const ok = nickLock.remove(userId);
      return message.reply(ok ? `Unlocked <@${userId}>. Their current nickname stays until someone changes it.` : 'They don’t have a locked nickname.');
    }

    const nick = raw.slice(match[0].length).trim();
    if (!nick || nick.length > 32) return message.reply(`The nickname has to be 1 to 32 characters.\n${USAGE}`);
    if (userId === message.guild.ownerId) return message.reply('Discord doesn’t let bots rename the server owner.');

    nickLock.set(userId, nick);

    const member = await message.guild.members.fetch(userId).catch(() => null);
    if (!member) return message.reply(`Saved. <@${userId}> isn’t here, so **${nick}** gets applied when they join.`);

    if (await nickLock.apply(member)) return message.reply(`🔒 <@${userId}> is now **${nick}**, and it’ll come back if they rejoin.`);
    return message.reply('Saved, but I couldn’t change it right now. I need **Manage Nicknames**, and my role has to be above theirs.');
  },
};
