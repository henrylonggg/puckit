// Independently assembled sports-trivia bank. Everything here ships with the MIT
// code license — there is no live reference service this build syncs against.
const a = (answer, tier, aliases = []) => ({ answer, tier, aliases });

// Three independent daily sets (7 prompts each) that rotate by day number, so the
// included sample content doesn't repeat every single day out of the box.
const DAYS = [
  {
    prompts: [
      { id: 'p1', text: 'Name a quarterback who has won the Super Bowl', answers: [a('Tom Brady', 'plankton', ['brady']), a('Patrick Mahomes', 'plankton', ['mahomes']), a('Eli Manning', 'schooler'), a('Trent Dilfer', 'rare'), a('Jim McMahon', 'deepcut'), a('Len Dawson', 'krillion')] },
      { id: 'p2', text: 'Name a country that has won the FIFA World Cup', answers: [a('Brazil', 'plankton'), a('Germany', 'plankton'), a('Argentina', 'schooler'), a('France', 'rare'), a('Uruguay', 'deepcut'), a('England', 'krillion')] },
      { id: 'p3', text: 'Name an NBA team', answers: [a('Lakers', 'plankton', ['los angeles lakers']), a('Warriors', 'plankton', ['golden state warriors']), a('Spurs', 'schooler', ['san antonio spurs']), a('Jazz', 'rare', ['utah jazz']), a('Grizzlies', 'deepcut', ['memphis grizzlies']), a('Pelicans', 'krillion', ['new orleans pelicans'])] },
      { id: 'p4', text: 'Name a tennis player who has won a Grand Slam singles title', answers: [a('Roger Federer', 'plankton', ['federer']), a('Serena Williams', 'plankton', ['serena']), a('Rafael Nadal', 'schooler', ['nadal']), a('Pete Sampras', 'rare', ['sampras']), a('Margaret Court', 'deepcut'), a('Fred Perry', 'krillion')] },
      { id: 'p5', text: 'Name a city that has hosted the Summer Olympics', answers: [a('Los Angeles', 'plankton'), a('Paris', 'plankton'), a('Beijing', 'schooler'), a('Atlanta', 'rare'), a('Munich', 'deepcut'), a('Helsinki', 'krillion')] },
      { id: 'p6', text: 'Name a sport played with a racket', answers: [a('Tennis', 'plankton'), a('Badminton', 'plankton'), a('Squash', 'schooler'), a('Table tennis', 'rare', ['ping pong']), a('Padel', 'deepcut'), a('Real tennis', 'krillion')] },
      { id: 'p7', text: 'Name a sport on the Summer Olympic program', answers: [a('Swimming', 'plankton'), a('Athletics', 'plankton', ['track and field']), a('Fencing', 'schooler'), a('Team handball', 'rare', ['handball']), a('Modern pentathlon', 'deepcut'), a('Dressage', 'krillion')] },
    ],
  },
  {
    prompts: [
      { id: 'p1', text: 'Name a Major League Baseball team', answers: [a('Yankees', 'plankton', ['new york yankees']), a('Red Sox', 'plankton', ['boston red sox']), a('Cubs', 'schooler', ['chicago cubs']), a('Rays', 'rare', ['tampa bay rays']), a('Marlins', 'deepcut', ['miami marlins']), a('Guardians', 'krillion', ['cleveland guardians'])] },
      { id: 'p2', text: 'Name a boxer who has held a heavyweight title', answers: [a('Muhammad Ali', 'plankton', ['ali']), a('Mike Tyson', 'plankton', ['tyson']), a('George Foreman', 'schooler', ['foreman']), a('Lennox Lewis', 'rare'), a('Riddick Bowe', 'deepcut'), a('Ingemar Johansson', 'krillion')] },
      { id: 'p3', text: 'Name a position in American football', answers: [a('Quarterback', 'plankton', ['qb']), a('Running back', 'plankton'), a('Linebacker', 'schooler'), a('Long snapper', 'rare'), a('Nickelback', 'deepcut'), a('Upback', 'krillion')] },
      { id: 'p4', text: 'Name a European soccer club', answers: [a('Real Madrid', 'plankton'), a('Manchester United', 'plankton', ['man united', 'man utd']), a('Juventus', 'schooler'), a('Ajax', 'rare'), a('Sporting CP', 'deepcut', ['sporting lisbon']), a('Rosenborg', 'krillion', ['rosenborg bk'])] },
      { id: 'p5', text: 'Name a sport on the Winter Olympic program', answers: [a('Ice hockey', 'plankton', ['hockey']), a('Figure skating', 'plankton'), a('Snowboarding', 'schooler'), a('Biathlon', 'rare'), a('Bobsled', 'deepcut', ['bobsleigh']), a('Skeleton', 'krillion')] },
      { id: 'p6', text: 'Name a golfer who has won the Masters', answers: [a('Tiger Woods', 'plankton', ['tiger']), a('Jack Nicklaus', 'plankton', ['nicklaus']), a('Phil Mickelson', 'schooler', ['mickelson']), a('Fred Couples', 'rare'), a('Larry Mize', 'deepcut'), a('Gay Brewer', 'krillion')] },
      { id: 'p7', text: 'Name a track and field event', answers: [a('100 metres', 'plankton', ['100m']), a('Long jump', 'plankton'), a('Javelin', 'schooler'), a('Triple jump', 'rare'), a('Steeplechase', 'deepcut'), a('Race walk', 'krillion', ['racewalking'])] },
    ],
  },
  {
    prompts: [
      { id: 'p1', text: 'Name an NHL team', answers: [a('Maple Leafs', 'plankton', ['toronto maple leafs']), a('Canadiens', 'plankton', ['montreal canadiens']), a('Bruins', 'schooler', ['boston bruins']), a('Predators', 'rare', ['nashville predators']), a('Blue Jackets', 'deepcut', ['columbus blue jackets']), a('Kraken', 'krillion', ['seattle kraken'])] },
      { id: 'p2', text: 'Name a country that plays international cricket', answers: [a('India', 'plankton'), a('Australia', 'plankton'), a('Pakistan', 'schooler'), a('South Africa', 'rare'), a('Zimbabwe', 'deepcut'), a('Netherlands', 'krillion')] },
      { id: 'p3', text: 'Name a UFC weight class', answers: [a('Heavyweight', 'plankton'), a('Lightweight', 'plankton'), a('Welterweight', 'schooler'), a('Featherweight', 'rare'), a('Flyweight', 'deepcut'), a('Strawweight', 'krillion')] },
      { id: 'p4', text: 'Name a type of pitch in baseball', answers: [a('Fastball', 'plankton'), a('Curveball', 'plankton'), a('Slider', 'schooler'), a('Knuckleball', 'rare'), a('Screwball', 'deepcut'), a('Eephus', 'krillion')] },
      { id: 'p5', text: 'Name a driver who has won the Formula 1 World Championship', answers: [a('Lewis Hamilton', 'plankton', ['hamilton']), a('Michael Schumacher', 'plankton', ['schumacher']), a('Sebastian Vettel', 'schooler', ['vettel']), a('Niki Lauda', 'rare', ['lauda']), a('Jim Clark', 'deepcut'), a('Mike Hawthorn', 'krillion')] },
      { id: 'p6', text: 'Name an Olympic swimming event', answers: [a('100m freestyle', 'plankton'), a('4x100m relay', 'plankton', ['4x100 relay']), a('200m butterfly', 'schooler'), a('1500m freestyle', 'rare'), a('200m individual medley', 'deepcut', ['200 im']), a('Marathon swimming', 'krillion', ['10km open water'])] },
      { id: 'p7', text: 'Name a fielding position in cricket', answers: [a('Wicketkeeper', 'plankton'), a('Bowler', 'plankton'), a('Slip', 'schooler'), a('Cover', 'rare'), a('Gully', 'deepcut'), a('Silly point', 'krillion')] },
    ],
  },
];

export const DEMO = { dayNumber: 1, source: 'Puckit sample bank', prompts: DAYS[0].prompts };
export function sampleForDay(dayNumber) {
  const set = DAYS[((dayNumber - 1) % DAYS.length + DAYS.length) % DAYS.length];
  return { dayNumber, source: 'Puckit sample bank', prompts: set.prompts };
}
