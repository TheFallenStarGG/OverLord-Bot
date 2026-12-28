const coup = require('../lib/coupEngine');
const exile = require('../lib/exileGame');

module.exports = {
  name: '!!undo',
  usage: '!!undo',
  description: 'Owner only. Panic button: ends any coup and exile.',
  access: 'owner',

  async run(message, arg, ctx) {
    if (!ctx.isOwner) return;
    if (!message.guild) return message.reply('This only works in a server.');
    await message.reply('Undoing the chaos…').catch(() => {});
    const freed = await exile.end(message.guild, '👑 The Overlord grants a pardon.');
    const restored = await coup.end(message.guild);
    if (!freed && !restored) return message.reply('Nothing to undo.').catch(() => {});
  },
};
