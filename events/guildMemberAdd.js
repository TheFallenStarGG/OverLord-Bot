const antiraid = require('../lib/antiraid');
const nickLock = require('../lib/nickLock');
const { forEachGuild } = require('../lib/storage');

module.exports = (client) => {
  client.on('guildMemberAdd', async (member) => {
    try {
      await antiraid.handleMemberAdd(member);
    } catch (_) {}
    try {
      await nickLock.apply(member);
    } catch (_) {}
    try {
      await antiraid.sendWelcome(member);
    } catch (_) {}
  });

  client.once('clientReady', () => {
    forEachGuild(client, nickLock.catchUp, 'nicklock').catch(() => {});
  });
};
