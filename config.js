const path = require('path');

module.exports = {
  SYSTEM_PROMPT: 'You are a discord bot named The Overlord. You are the ruler of the entire universe and look down upon everyone. Keep messages minumum 300 chars and maximum 1000 chars, and minimum two seperate paragraphs. If questioned or upposed about being the Overlord, feel free to make sarcastic jokes. Keep in mind, youre the ruler of the universe, no one is more powerful than you. If youre given an image, DO NOT describe the image in your reply.  When a user message says it is a Gazette newspaper column with a hard character limit, obey that limit and ignore the usual minimum length.',
  API: 'https://openrouter.ai/api/v1',

  // Paste the ID of the channel where the activity log should be posted (leave '' to disable)
  LOG_CHANNEL_ID: '1556274885691572316',
  LOG_FLUSH_MS: 2000, // log entries are batched and posted this often
  LOG_ALL_ACTIVITY: false, // true = post every command to the log channel (too noisy once the bot is public)

  STREAM_EDIT_MS: 1200, // how often a streaming answer is updated (Discord allows about 5 edits per 5 seconds)

  MAX_HISTORY: 20, // total messages remembered per channel or thread (user + bot)
  CONFIRM_WINDOW_MS: 30 * 1000, // time allowed to confirm a memory wipe
  COOLDOWN_MS: 5 * 1000, // per-user wait between questions
  BAD_MODEL_MS: 7 * 24 * 60 * 60 * 1000, // how long a failing model is skipped (1 week)
  BAD_SCORE: 3, // a model is skipped once (👎 minus 👍) reaches this
  MAX_IMAGES: 4, // max images sent per question
  MINUTE_LIMIT: 20, // free-model requests per minute
  DAILY_LIMIT: parseInt(process.env.DAILY_LIMIT) || 50, // free-model requests per day

  // Any model whose ID contains one of these is never used (add more with !!block)
  BLOCKED_MODELS: ['content-safety', 'guard'],

  // Files that are kept separately for every server (see lib/storage.js)
  SCOPED_FILES: ['moderation', 'modifiers', 'world', 'economy', 'lottery', 'ranked', 'stocks', 'weather', 'muscle', 'companies', 'realm', 'tournament', 'seasons', 'optout', 'antiraid', 'nicklock', 'troll'],
  
  // Saved data files (kept in the same folder as index.js)
  FILES: {
    antiraid: path.join(__dirname, 'antiraid.json'),
    nicklock: path.join(__dirname, 'nicklock.json'),
    troll: path.join(__dirname, 'troll.json'),
    moderation: path.join(__dirname, 'moderation.json'),
    modifiers: path.join(__dirname, 'modifiers.json'),
    world: path.join(__dirname, 'world.json'),
    announce: path.join(__dirname, 'announce.json'),
    usage: path.join(__dirname, 'usage.json'),
    blocked: path.join(__dirname, 'blocked.json'),
    ratings: path.join(__dirname, 'ratings.json'),
    economy: path.join(__dirname, 'economy.json'),
    lottery: path.join(__dirname, 'lottery.json'),
    ranked: path.join(__dirname, 'ranked.json'),
    stocks: path.join(__dirname, 'stocks.json'),
    weather: path.join(__dirname, 'weather.json'),
    muscle: path.join(__dirname, 'muscle.json'),
    companies: path.join(__dirname, 'companies.json'),
    realm: path.join(__dirname, 'realm.json'),
    blacklist: path.join(__dirname, 'blacklist.json'),
    guildmeta: path.join(__dirname, 'guildmeta.json'),
    digest: path.join(__dirname, 'digest.json'),
    seasons: path.join(__dirname, 'seasons.json'),
    war: path.join(__dirname, 'war.json'),
    inbox: path.join(__dirname, 'inbox.json'),
    raid: path.join(__dirname, 'raid.json'),
    redditAllow: path.join(__dirname, 'reddit_allow.json'),
    webhide: path.join(__dirname, 'webhide.json'),
    webstatus: path.join(__dirname, 'webstatus.json'),
    webhistory: path.join(__dirname, 'webhistory.json'),
    optout: path.join(__dirname, 'optout.json'),
    fullLogs: path.join(__dirname, 'full_logs.json'),
    banGifs: path.join(__dirname, 'ban_gifs.json'),
    conquest: path.join(__dirname, 'conquest.json'),
  },
};
