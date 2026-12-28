const coup = require('../lib/coupEngine');
const { parseTime, showTime, TARGET } = require('../lib/trollStore');

const USAGE =
  'Usage: `!!coup @user [time] | [leader title] | [peasant name]`\n' +
  'Example: `!!coup @user 15m | Supreme Idiot | Peasant`\n' +
  'Time is 1m to 24h (default 10m). `!!coup end` stops it.';

module.exports = {
  name: '!!coup',
  usage: '!!coup <@user> [time] | [leader title] | [peasant name] · !!coup end',
  description: 'Owner only. Crown someone and rename everyone else for a while.',
  access: 'owner',

  async run(message, arg, ctx) {
    if (!ctx.isOwner) return;
    if (!message.guild) return message.reply('This only works in a server.');
    const raw = ctx.rawArg.trim();

    if (/^end$/i.test(raw)) {
      await message.reply('Restoring names…');
      const ok = await coup.end(message.guild);
      return ok ? null : message.reply('There’s no coup to end.');
    }

    const match = raw.match(TARGET);
    if (!match) return message.reply(USAGE);
    const [timeText, leader, peasant] = raw.slice(match[0].length).split('|').map((p) => p.trim());
    const ms = timeText ? parseTime(timeText) : parseTime('10m');
    if (!ms || ms < 60 * 1000 || ms > 24 * 60 * 60 * 1000) return message.reply(USAGE);

    const result = await coup.start(message.guild, message.channel, {
      leaderId: match[1] || match[2],
      ms,
      leader: leader || 'Supreme Idiot',
      peasant: peasant || 'Peasant',
    });
    if (result.error) return message.reply(result.error);
    return message.reply(`👑 The coup begins. Renaming ${result.count} people, then the ${showTime(ms)} clock starts.`);
  },
};
