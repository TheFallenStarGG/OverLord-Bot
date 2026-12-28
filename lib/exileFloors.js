const ui = require('./exileUi');
const { COLORS, pick, shuffle, clean, sleep, button, rows, card, send, say, whisper, limit, deadline, watch, disarm, vote, answer, ButtonStyle } = ui;

// ---------- Floor 1: memorise a rune lock ----------

async function runeLock(s) {
  const runes = ['💀', '🕷️', '🗝️', '🔥', '🐀', '👁️'];
  const code = Array.from({ length: s.rules.runes }, () => pick(runes));
  const message = await send(s, card('🔐 THE RUNE LOCK', `Memorise this. It vanishes in moments.\n\n# ${code.join(' ')}`, COLORS.gold));
  await sleep(limit(s, 6) * 1000);
  if (s.over || !message) return false;
  const seconds = limit(s, 35);
  const entered = [];
  let failed = false;
  const show = () => card('🔐 THE RUNE LOCK', `Press the runes in order. Locks ${deadline(seconds)}.\n\n# ${[...entered, ...Array(code.length - entered.length).fill('▫️')].join(' ')}`, COLORS.gold);
  await message.edit({ ...show(), components: rows(runes.map((r, n) => button(`r${n}`, r))) }).catch(() => {});
  await watch(s, message, seconds, async (i, id) => {
    if (i.user.id !== s.userId) return void (await whisper(i, 'Hands off the lock. Shout wrong answers instead.'));
    const rune = runes[Number(id.slice(1))];
    if (rune !== code[entered.length]) {
      failed = true;
      await i.deferUpdate().catch(() => {});
      return true;
    }
    entered.push(rune);
    await i.update(show()).catch(() => {});
    return entered.length === code.length;
  });
  disarm(message);
  return !failed && entered.length === code.length;
}

// ---------- Floor 2: rapid-fire interrogation ----------

function question() {
  const kind = pick(['maths', 'count', 'backwards', 'colour', 'order']);
  if (kind === 'maths') {
    const [a, b, c] = [6 + Math.floor(Math.random() * 9), 4 + Math.floor(Math.random() * 8), 3 + Math.floor(Math.random() * 20)];
    return { text: `What is **${a} × ${b} − ${c}**?`, key: String(a * b - c) };
  }
  if (kind === 'count') {
    const word = pick(['mississippi', 'bananarama', 'peppercorn', 'assassination', 'cheesecake']);
    const letter = pick([...new Set(word)]);
    return { text: `How many **${letter}** are in **${word}**? (number)`, key: String([...word].filter((l) => l === letter).length) };
  }
  if (kind === 'backwards') {
    const word = pick(['pungent', 'turnip', 'blister', 'custard', 'weasel', 'gargoyle']);
    return { text: `Spell **${word}** backwards.`, key: [...word].reverse().join('') };
  }
  if (kind === 'colour') {
    const squares = { red: '🟥', blue: '🟦', green: '🟩', yellow: '🟨', purple: '🟪' };
    const [shown, lie] = shuffle(Object.keys(squares));
    return { text: `${squares[shown]} **${lie.toUpperCase()}** ${squares[shown]}\nType the colour of the **squares**, not the word.`, key: shown };
  }
  const numbers = shuffle([13, 31, 17, 71, 37, 73, 19, 91]).slice(0, 5);
  return { text: `Type these from smallest to biggest, spaces between: **${numbers.join(', ')}**`, key: [...numbers].sort((a, b) => a - b).join(' ') };
}

async function interrogation(s) {
  let strikes = s.rules.strikes;
  for (let n = 1; n <= s.rules.questions; n++) {
    const q = question();
    const seconds = limit(s, 18);
    await say(s, `🕯️ INTERROGATION ${n}/${s.rules.questions}`, `${q.text}\n\nOne guess. Answer ${deadline(seconds)}. Mistakes left: **${strikes}**`, COLORS.purple);
    const right = await answer(s, seconds, (t) => clean(t) === q.key, { once: true });
    if (s.over) return false;
    if (!right) {
      if (strikes-- <= 0) return false;
      await say(s, '🔦 The lamp gets brighter', `The answer was **${q.key}**.`, COLORS.blood);
    }
  }
  return true;
}

// ---------- Floor 3: trapped sewer maze ----------

const SIZE = 5;
const START = 20;
const EXIT = 4;
const neighbours = (c) =>
  [c - SIZE, c + SIZE, c % SIZE ? c - 1 : -1, c % SIZE < SIZE - 1 ? c + 1 : -1].filter((n) => n >= 0 && n < SIZE * SIZE);

// Carves a safe route first, so the maze can always be solved
function buildTraps(count) {
  let route;
  do {
    route = [START];
    while (route.at(-1) !== EXIT) {
      const next = shuffle(neighbours(route.at(-1))).find((n) => !route.includes(n));
      if (next === undefined) break;
      route.push(next);
    }
  } while (route.at(-1) !== EXIT || route.length > SIZE * SIZE - count);
  const free = [...Array(SIZE * SIZE).keys()].filter((c) => !route.includes(c));
  return new Set(shuffle(free).slice(0, count));
}

async function sewers(s) {
  const traps = buildTraps(s.rules.traps);
  const seen = new Set([START]);
  const hit = new Set();
  let at = START;
  let lives = s.rules.lives;
  const seconds = limit(s, 120);
  const ends = deadline(seconds);

  const draw = (reveal) =>
    [...Array(SIZE).keys()]
      .map((y) =>
        [...Array(SIZE).keys()]
          .map((x) => {
            const c = y * SIZE + x;
            if (c === at) return '🧎';
            if (c === EXIT) return '🚪';
            if (hit.has(c) || (reveal && traps.has(c))) return '💥';
            return seen.has(c) ? '🟫' : '⬛';
          })
          .join('')
      )
      .join('\n');

  const view = () =>
    card('🐀 THE SEWERS', `${draw(false)}\n\n👃 You smell **${neighbours(at).filter((n) => traps.has(n)).length}** trap(s) right next to you.\n❤️ ${'🩸'.repeat(lives) || 'none'} · Floods ${ends}\n\nSpectators can **Peek** at the traps. Whether they tell the truth is up to them.`, COLORS.dark);

  const message = await send(s, {
    ...view(),
    components: [
      ...rows([button('up', '⬆️'), button('down', '⬇️'), button('left', '⬅️'), button('right', '➡️')], 4),
      ...rows([button('peek', '🔍 Peek (crowd only)', ButtonStyle.Primary)]),
    ],
  });
  await watch(s, message, seconds, async (i, id) => {
    if (id === 'peek') {
      if (i.user.id === s.userId) return void (await whisper(i, 'You wish.'));
      return void (await whisper(i, `${draw(true)}\nGuide them… or don’t.`));
    }
    if (i.user.id !== s.userId) return void (await whisper(i, 'Only the prisoner walks the sewers.'));
    const x = (at % SIZE) + (id === 'right') - (id === 'left');
    const y = Math.floor(at / SIZE) + (id === 'down') - (id === 'up');
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return void (await whisper(i, 'You walk face-first into a slimy wall.'));
    const next = y * SIZE + x;
    if (traps.has(next)) {
      hit.add(next);
      lives--;
      at = START;
    } else {
      at = next;
      seen.add(next);
    }
    await i.update(view()).catch(() => {});
    return at === EXIT || lives <= 0;
  });
  disarm(message);
  return at === EXIT && lives > 0;
}

// ---------- Floor 4: the royal court ----------

async function court(s) {
  const words = shuffle(['moist', 'turnip', 'magnificent', 'sock', 'goblin', 'trembling', 'crumb', 'bucket', 'sniff', 'peasant']).slice(0, s.rules.words);
  const seconds = limit(s, 150);
  await say(s, '🎭 THE ROYAL COURT', `Perform an **ode to the Overlord’s greatness and your own worthlessness**.\nOne message, at least **${s.rules.length}** characters, using: ${words.map((w) => `**${w}**`).join(', ')}\n\nThe court loses patience ${deadline(seconds)}.`, COLORS.gold);
  let ode = '';
  const wrote = await answer(s, seconds, (t) => {
    ode = t;
    return t.length >= s.rules.length && words.every((w) => clean(t).includes(w));
  });
  if (!wrote || s.over) return false;
  const result = await vote(s, '⚖️ THE COURT JUDGES', `>>> ${ode.slice(0, 900)}`, '👏 Delightfully pathetic', '🍅 Boo', 30);
  if (result.no > result.yes) return false;

  const vow = pick([
    'i am a humble dungeon worm and i apologise to every chair i have ever sat on',
    'my brain is a damp biscuit and the overlord is far too good for me',
    'i solemnly swear that i lose arguments to automatic doors',
    'i am the reason the royal goblins have trust issues',
  ]);
  const vowTime = limit(s, 50);
  await say(s, '📜 SIGN YOUR CONFESSION', `Type it exactly. No pasting.\n\n**${[...vow].join('\u200B')}**\n\nSign ${deadline(vowTime)}.`, COLORS.gold);
  return answer(s, vowTime, (t) => clean(t) === vow);
}

// ---------- Floor 5: the Jailer (the crowd controls him) ----------

const ATTACKS = {
  slash: { label: '🔪 Cleaver', tell: 'raises something heavy and rusty', beat: 'dodge' },
  grab: { label: '🤲 Grab', tell: 'cracks his greasy knuckles', beat: 'bite' },
  roar: { label: '📢 Roar', tell: 'takes an enormous breath', beat: 'ears' },
};

async function jailer(s) {
  let boss = s.rules.boss;
  let health = 3;
  await say(s, '👹 THE JAILER', `**Learn this now:**\n🔪 Cleaver → **Dodge**\n🤲 Grab → **Bite**\n📢 Roar → **Cover ears**\n\nThe crowd secretly picks his attacks. You only get to see his body language. Land **${boss}** counters before you lose 3 hearts.`, COLORS.blood);
  await sleep(10000);

  while (boss > 0 && health > 0 && !s.over) {
    const votes = new Map();
    const choose = await send(s, {
      ...card('😈 CROWD: CHOOSE HIS ATTACK', `${s.rules.pick} seconds. Don’t tell the prisoner.`, COLORS.purple),
      components: rows(Object.entries(ATTACKS).map(([id, a]) => button(id, a.label, ButtonStyle.Danger))),
    });
    await watch(s, choose, s.rules.pick, async (i, id) => {
      if (i.user.id === s.userId) return void (await whisper(i, 'You don’t choose your own beating.'));
      votes.set(i.user.id, id);
      await whisper(i, 'Locked in.');
    });
    disarm(choose);
    if (s.over) return false;

    const move = votes.size ? pick([...votes.values()]) : pick(Object.keys(ATTACKS));
    const seconds = limit(s, 7);
    let response = null;
    const tell = s.rules.scramble
      ? ATTACKS[move].tell.split(' ').map((w) => shuffle([...w]).join('')).join(' ')
      : ATTACKS[move].tell;
    const message = await send(s, {
      ...card('⚠️ HE ATTACKS', `The Jailer **${tell}**…\n\nReact ${deadline(seconds)}!\n👹 ${'🟥'.repeat(boss)}　🧎 ${'❤️'.repeat(health)}`, COLORS.blood),
      components: rows(shuffle([button('dodge', '💨 Dodge'), button('bite', '🦷 Bite'), button('ears', '🙉 Cover ears')])),
    });
    await watch(s, message, seconds, async (i, id) => {
      if (i.user.id !== s.userId) return void (await whisper(i, 'This isn’t your fight.'));
      response = id;
      await i.deferUpdate().catch(() => {});
      return true;
    });
    disarm(message);
    if (s.over) return false;
    if (response === ATTACKS[move].beat) {
      boss--;
      await say(s, '💥 Countered!', `It was the ${ATTACKS[move].label}. The Jailer stubs his toe and weeps.`, COLORS.green);
    } else {
      health--;
      await say(s, '🤕 Flattened', `It was the ${ATTACKS[move].label}.`, COLORS.blood);
      await s.hurt(4);
    }
    await sleep(2500);
  }
  return boss <= 0;
}

const FLOORS = [
  { name: 'The Rune Cell', run: runeLock },
  { name: 'The Interrogation', run: interrogation },
  { name: 'The Sewers', run: sewers },
  { name: 'The Royal Court', run: court },
  { name: 'The Jailer', run: jailer },
];

module.exports = { FLOORS, buildTraps, question, neighbours, START, EXIT };
