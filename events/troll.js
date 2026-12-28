const coup = require('../lib/coupEngine');
const exile = require('../lib/exileGame');
const { forEachGuild } = require('../lib/storage');

module.exports = (client) => {
  client.on('messageCreate', (message) => {
    if (message.guild && !message.author.bot) exile.guardMessage(message).catch(() => {});
  });

  client.once('clientReady', () => {
    forEachGuild(client, async (guild) => {
      await exile.resume(guild);
      await coup.resume(guild);
    }, 'troll').catch(() => {});
  });
};
