const exile = require('../lib/exileGame');
const { parseTime, TARGET } = require('../lib/trollStore');

const USAGE =
  'Usage: `!!exile @user [time] [trials]`\n' +
  'Example: `!!exile @user 15m 5`\n' +
  'Time is 2m to 1h (default 10m), trials 1 to 10 (default 4). `!!exile end` frees them.';

module.exports = {
  name: '!!exile',
  usage: '!!exile <@user> [time] [trials] · !!exile end',
  description: 'Owner only. Throw someone in a dungeon they must play their way out of.',
  access: 'owner',

  async run(message, arg, ctx) {
    if (!ctx.isOwner) return;
    if (!message.guild) return message.reply('This only works in a server.');
    const raw = ctx.rawArg.trim();

    if (/^end$/i.test(raw)) {
      const ok = await exile.end(message.guild, '👑 The Overlord grants a pardon.');
      return ok ? null : message.reply('The dungeon is empty.').catch(() => {});
    }

    const match = raw.match(TARGET);
    if (!match) return message.reply(USAGE);
    const parts = raw.slice(match[0].length).trim().split(/\s+/).filter(Boolean);

    let ms = parseTime('10m');
    let trials = 4;
    for (const part of parts) {
      if (parseTime(part)) ms = parseTime(part);
      else if (/^\d+$/.test(part)) trials = Number(part);
      else return message.reply(USAGE);
    }
    if (ms < 2 * 60 * 1000 || ms > 60 * 60 * 1000 || trials < 1 || trials > 10) return message.reply(USAGE);

    const result = await exile.start(message.guild, message.channel, { userId: match[1] || match[2], ms, trials });
    if (result.error) return message.reply(result.error);
    return message.reply(`⛓️ Dragged off to <#${result.channel.id}>.`);
  },
};
