// Independently assembled sports-trivia bank. Everything here ships with the MIT
// code license — there is no live reference service this build syncs against.
//
// Content is hand-researched and verified rather than generated live by an AI model.
// A "name any player who was ever on this roster" prompt can have 30-50 correct
// answers, and getting even one of those wrong (accepting a player who was never on
// the team, or missing one who was) is a real, visible bug in a trivia game — so this
// file stays static and checked-in rather than asking a model to invent rosters and
// rarity tiers at request time.
const a = (answer, tier, aliases = []) => ({ answer, tier, aliases });

// A single flat pool of prompts. Each day's puzzle is a seeded-random draw of 7 of
// them, so the set shown is effectively random and avoids an obvious short repeat
// cycle, while staying identical for every player on a given calendar day (so the
// daily leaderboard/"better than X% of players" comparison still means something).
export const POOL = [
  { text: 'Name a quarterback who has won the Super Bowl', sport: 'football', answers: [a('Tom Brady', 'plankton', ['brady']), a('Patrick Mahomes', 'plankton', ['mahomes']), a('Eli Manning', 'schooler'), a('Trent Dilfer', 'rare'), a('Jim McMahon', 'deepcut'), a('Len Dawson', 'krillion')] },
  { text: 'Name a country that has won the FIFA World Cup', sport: 'soccer', answers: [a('Brazil', 'plankton'), a('Germany', 'plankton'), a('Argentina', 'schooler'), a('France', 'rare'), a('Uruguay', 'deepcut'), a('England', 'krillion')] },
  { text: 'Name an NBA team', sport: 'basketball', answers: [a('Lakers', 'plankton', ['los angeles lakers']), a('Warriors', 'plankton', ['golden state warriors']), a('Spurs', 'schooler', ['san antonio spurs']), a('Jazz', 'rare', ['utah jazz']), a('Grizzlies', 'deepcut', ['memphis grizzlies']), a('Pelicans', 'krillion', ['new orleans pelicans'])] },
  { text: 'Name a tennis player who has won a Grand Slam singles title', sport: 'tennis', answers: [a('Roger Federer', 'plankton', ['federer']), a('Serena Williams', 'plankton', ['serena']), a('Rafael Nadal', 'schooler', ['nadal']), a('Pete Sampras', 'rare', ['sampras']), a('Margaret Court', 'deepcut'), a('Fred Perry', 'krillion')] },
  { text: 'Name a city that has hosted the Summer Olympics', sport: 'olympics', answers: [a('Los Angeles', 'plankton'), a('Paris', 'plankton'), a('Beijing', 'schooler'), a('Atlanta', 'rare'), a('Munich', 'deepcut'), a('Helsinki', 'krillion')] },
  { text: 'Name a sport played with a racket', sport: 'tennis', answers: [a('Tennis', 'plankton'), a('Badminton', 'plankton'), a('Squash', 'schooler'), a('Table tennis', 'rare', ['ping pong']), a('Padel', 'deepcut'), a('Real tennis', 'krillion')] },
  { text: 'Name a sport on the Summer Olympic program', sport: 'olympics', answers: [a('Swimming', 'plankton'), a('Athletics', 'plankton', ['track and field']), a('Fencing', 'schooler'), a('Team handball', 'rare', ['handball']), a('Modern pentathlon', 'deepcut'), a('Dressage', 'krillion')] },
  { text: 'Name a Major League Baseball team', sport: 'baseball', answers: [a('Yankees', 'plankton', ['new york yankees']), a('Red Sox', 'plankton', ['boston red sox']), a('Cubs', 'schooler', ['chicago cubs']), a('Rays', 'rare', ['tampa bay rays']), a('Marlins', 'deepcut', ['miami marlins']), a('Guardians', 'krillion', ['cleveland guardians'])] },
  { text: 'Name a boxer who has held a heavyweight title', sport: 'boxing', answers: [a('Muhammad Ali', 'plankton', ['ali']), a('Mike Tyson', 'plankton', ['tyson']), a('George Foreman', 'schooler', ['foreman']), a('Lennox Lewis', 'rare'), a('Riddick Bowe', 'deepcut'), a('Ingemar Johansson', 'krillion')] },
  { text: 'Name a position in American football', sport: 'football', answers: [a('Quarterback', 'plankton', ['qb']), a('Running back', 'plankton'), a('Linebacker', 'schooler'), a('Long snapper', 'rare'), a('Nickelback', 'deepcut'), a('Upback', 'krillion')] },
  { text: 'Name a European soccer club', sport: 'soccer', answers: [a('Real Madrid', 'plankton'), a('Manchester United', 'plankton', ['man united', 'man utd']), a('Juventus', 'schooler'), a('Ajax', 'rare'), a('Sporting CP', 'deepcut', ['sporting lisbon']), a('Rosenborg', 'krillion', ['rosenborg bk'])] },
  { text: 'Name a sport on the Winter Olympic program', sport: 'olympics', answers: [a('Ice hockey', 'plankton', ['hockey']), a('Figure skating', 'plankton'), a('Snowboarding', 'schooler'), a('Biathlon', 'rare'), a('Bobsled', 'deepcut', ['bobsleigh']), a('Skeleton', 'krillion')] },
  { text: 'Name a golfer who has won the Masters', sport: 'golf', answers: [a('Tiger Woods', 'plankton', ['tiger']), a('Jack Nicklaus', 'plankton', ['nicklaus']), a('Phil Mickelson', 'schooler', ['mickelson']), a('Fred Couples', 'rare'), a('Larry Mize', 'deepcut'), a('Gay Brewer', 'krillion')] },
  { text: 'Name a track and field event', sport: 'track', answers: [a('100 metres', 'plankton', ['100m']), a('Long jump', 'plankton'), a('Javelin', 'schooler'), a('Triple jump', 'rare'), a('Steeplechase', 'deepcut'), a('Race walk', 'krillion', ['racewalking'])] },
  { text: 'Name a country that plays international cricket', sport: 'cricket', answers: [a('India', 'plankton'), a('Australia', 'plankton'), a('Pakistan', 'schooler'), a('South Africa', 'rare'), a('Zimbabwe', 'deepcut'), a('Netherlands', 'krillion')] },
  { text: 'Name a UFC weight class', sport: 'mma', answers: [a('Heavyweight', 'plankton'), a('Lightweight', 'plankton'), a('Welterweight', 'schooler'), a('Featherweight', 'rare'), a('Flyweight', 'deepcut'), a('Strawweight', 'krillion')] },
  { text: 'Name a type of pitch in baseball', sport: 'baseball', answers: [a('Fastball', 'plankton'), a('Curveball', 'plankton'), a('Slider', 'schooler'), a('Knuckleball', 'rare'), a('Screwball', 'deepcut'), a('Eephus', 'krillion')] },
  { text: 'Name a driver who has won the Formula 1 World Championship', sport: 'motorsport', answers: [a('Lewis Hamilton', 'plankton', ['hamilton']), a('Michael Schumacher', 'plankton', ['schumacher']), a('Sebastian Vettel', 'schooler', ['vettel']), a('Niki Lauda', 'rare', ['lauda']), a('Jim Clark', 'deepcut'), a('Mike Hawthorn', 'krillion')] },
  { text: 'Name an Olympic swimming event', sport: 'olympics', answers: [a('100m freestyle', 'plankton'), a('4x100m relay', 'plankton', ['4x100 relay']), a('200m butterfly', 'schooler'), a('1500m freestyle', 'rare'), a('200m individual medley', 'deepcut', ['200 im']), a('Marathon swimming', 'krillion', ['10km open water'])] },
  { text: 'Name a fielding position in cricket', sport: 'cricket', answers: [a('Wicketkeeper', 'plankton'), a('Bowler', 'plankton'), a('Slip', 'schooler'), a('Cover', 'rare'), a('Gully', 'deepcut'), a('Silly point', 'krillion')] },

  // "Name anyone who was ever on the roster" prompts: much larger answer pools,
  // tiered by how obvious vs. obscure the player is as a member of that team.
  { text: 'Name any player who suited up for the Pittsburgh Penguins at any point in the 2010s (2010-11 through 2018-19)', sport: 'hockey', answers: [
    a('Sidney Crosby', 'plankton', ['crosby', 'sid']), a('Evgeni Malkin', 'plankton', ['malkin', 'geno']), a('Marc-Andre Fleury', 'plankton', ['fleury', 'flower']),
    a('Kris Letang', 'tooclever', ['letang']), a('Phil Kessel', 'tooclever', ['kessel']), a('Jake Guentzel', 'tooclever', ['guentzel']),
    a('Jordan Staal', 'schooler', ['staal']), a('James Neal', 'schooler', ['neal']), a('Chris Kunitz', 'schooler', ['kunitz']), a('Pascal Dupuis', 'schooler', ['dupuis']), a('Patric Hornqvist', 'schooler', ['hornqvist']), a('Nick Bonino', 'schooler', ['bonino']), a('Carl Hagelin', 'schooler', ['hagelin']), a('Matt Murray', 'schooler', ['murray']), a('Bryan Rust', 'schooler', ['rust']), a('Conor Sheary', 'schooler', ['sheary']), a('Olli Maatta', 'schooler', ['maatta']), a('Brian Dumoulin', 'schooler', ['dumoulin']), a('Justin Schultz', 'schooler', ['schultz']),
    a('Matt Cullen', 'rare', ['cullen']), a('Ben Lovejoy', 'rare', ['lovejoy']), a('Brooks Orpik', 'rare', ['orpik']), a('Paul Martin', 'rare', ['paul martin']), a('Matt Niskanen', 'rare', ['niskanen']), a('Rob Scuderi', 'rare', ['scuderi']), a('Deryk Engelland', 'rare', ['engelland']), a('Eric Fehr', 'rare', ['fehr']), a('Beau Bennett', 'rare', ['beau bennett']), a('Mark Letestu', 'rare', ['letestu']), a('Tom Kuhnhackl', 'rare', ['kuhnhackl']), a('Scott Wilson', 'rare', ['scott wilson']), a('Riley Sheahan', 'rare', ['sheahan']), a('Derick Brassard', 'rare', ['brassard']),
    a('Tyler Kennedy', 'deepcut', ['tyler kennedy']), a('Craig Adams', 'deepcut', ['craig adams']), a('Simon Despres', 'deepcut', ['despres']), a('Robert Bortuzzo', 'deepcut', ['bortuzzo']), a('Daniel Sprong', 'deepcut', ['sprong']), a('Oskar Sundqvist', 'deepcut', ['sundqvist']), a('Dominik Simon', 'deepcut', ['dominik simon']), a('Teddy Blueger', 'deepcut', ['blueger']), a('Chad Ruhwedel', 'deepcut', ['ruhwedel']), a('Eric Tangradi', 'deepcut', ['tangradi']), a('Dustin Jeffrey', 'deepcut', ['dustin jeffrey']), a('Jayson Megna', 'deepcut', ['megna']), a('Zach Sill', 'deepcut', ['zach sill']), a('Harry Zolnierczyk', 'deepcut', ['zolnierczyk']),
    a('Jarome Iginla', 'krillion', ['iginla']),
  ] },
  { text: 'Name any player who suited up for the Los Angeles Lakers at any point in the 2000s (2000-01 through 2009-10)', sport: 'basketball', answers: [
    a('Kobe Bryant', 'plankton', ['kobe']), a('Shaquille O\u2019Neal', 'plankton', ['shaq']),
    a('Pau Gasol', 'tooclever', ['gasol']), a('Derek Fisher', 'tooclever', ['fisher']),
    a('Lamar Odom', 'schooler', ['odom']), a('Robert Horry', 'schooler', ['horry']), a('Andrew Bynum', 'schooler', ['bynum']), a('Trevor Ariza', 'schooler', ['ariza']), a('Luke Walton', 'schooler', ['walton']), a('Sasha Vujacic', 'schooler', ['vujacic']), a('Rick Fox', 'schooler', ['rick fox']),
    a('Devean George', 'rare', ['devean george']), a('Vladimir Radmanovic', 'rare', ['radmanovic']), a('Kwame Brown', 'rare', ['kwame brown']), a('Smush Parker', 'rare', ['smush parker']), a('Jordan Farmar', 'rare', ['farmar']), a('Stanislav Medvedenko', 'rare', ['medvedenko', 'slava medvedenko']), a('Brian Shaw', 'rare', ['brian shaw']), a('Horace Grant', 'rare', ['horace grant']),
    a('Samaki Walker', 'deepcut', ['samaki walker']), a('Mark Madsen', 'deepcut', ['mark madsen']), a('Chris Mihm', 'deepcut', ['mihm']), a('Kareem Rush', 'deepcut', ['kareem rush']), a('Ronny Turiaf', 'deepcut', ['turiaf']), a('Josh Powell', 'deepcut', ['josh powell']), a('DJ Mbenga', 'deepcut', ['mbenga', 'didier ilunga-mbenga']), a('Sun Yue', 'deepcut', ['sun yue']), a('Von Wafer', 'deepcut', ['von wafer']),
    a('Adam Morrison', 'krillion', ['morrison', 'adam morrison']),
  ] },
  { text: 'Name any player who suited up for the New England Patriots at any point in the 2000s (2000-01 through 2009-10)', sport: 'football', answers: [
    a('Tom Brady', 'plankton', ['brady']), a('Randy Moss', 'plankton', ['moss']),
    a('Wes Welker', 'tooclever', ['welker']), a('Rodney Harrison', 'tooclever', ['rodney harrison']), a('Corey Dillon', 'tooclever', ['dillon']),
    a('Troy Brown', 'schooler', ['troy brown']), a('Richard Seymour', 'schooler', ['seymour']), a('Tedy Bruschi', 'schooler', ['bruschi']), a('Willie McGinest', 'schooler', ['mcginest']), a('Ty Law', 'schooler', ['ty law']), a('Mike Vrabel', 'schooler', ['vrabel']), a('Adam Vinatieri', 'schooler', ['vinatieri']), a('Deion Branch', 'schooler', ['deion branch']), a('Asante Samuel', 'schooler', ['asante samuel']), a('Vince Wilfork', 'schooler', ['wilfork']), a('Kevin Faulk', 'schooler', ['kevin faulk']),
    a('Lawyer Milloy', 'rare', ['lawyer milloy']), a('Antowain Smith', 'rare', ['antowain smith']), a('David Patten', 'rare', ['david patten']), a('David Givens', 'rare', ['david givens']), a('Larry Izzo', 'rare', ['larry izzo']), a('Roman Phifer', 'rare', ['roman phifer']), a('Christian Fauria', 'rare', ['christian fauria']), a('Daniel Graham', 'rare', ['daniel graham']), a('Matt Light', 'rare', ['matt light']), a('Dan Koppen', 'rare', ['koppen']), a('Logan Mankins', 'rare', ['mankins']), a('Jabar Gaffney', 'rare', ['jabar gaffney']), a('Donte\u2019 Stallworth', 'rare', ['stallworth']),
    a('Damien Woody', 'deepcut', ['damien woody']), a('Joe Andruzzi', 'deepcut', ['andruzzi']), a('Terrell Buckley', 'deepcut', ['terrell buckley']), a('Otis Smith', 'deepcut', ['otis smith']), a('Je\u2019Rod Cherry', 'deepcut', ['jerod cherry']), a('Antwan Harris', 'deepcut', ['antwan harris']), a('Bethel Johnson', 'deepcut', ['bethel johnson']), a('Ben Watson', 'deepcut', ['ben watson']), a('Kyle Eckel', 'deepcut', ['kyle eckel']), a('BenJarvus Green-Ellis', 'deepcut', ['benjarvus green-ellis', 'law firm']), a('Chad Jackson', 'deepcut', ['chad jackson']), a('Fred Taylor', 'deepcut', ['fred taylor']),
    a('Doug Flutie', 'krillion', ['flutie']),
  ] },
];

// Deterministic PRNG (mulberry32) seeded by an integer, so the same day number
// always draws the same 7 prompts for every player — "random" in the sense of
// having no short, obvious repeat cycle, not random per visitor.
function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
function seededPick(pool, count, seed) {
  const rng = mulberry32(seed), items = pool.slice();
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items.slice(0, count);
}

export function sampleForDay(dayNumber) {
  const prompts = seededPick(POOL, 7, dayNumber).map((p, i) => ({ id: 'p' + (i + 1), text: p.text, sport: p.sport, answers: p.answers }));
  return { dayNumber, source: 'Puckit sample bank', prompts };
}
export const DEMO = sampleForDay(1);
