// Samo ustaljeni hrvatski nazivi; ostali ostaju onakvi kakvi su u bazi. Engleski naziv i dalje služi kao ključ.
const families: Record<string, string> = {
  'Alekhine Defense': 'Aljehinova obrana', 'Benoni Defense': 'Obrana Benoni', 'Bird Opening': 'Birdovo otvaranje', 'Caro-Kann Defense': 'Obrana Caro-Kann',
  'Catalan Opening': 'Katalonsko otvaranje', 'Center Game': 'Središnja igra', 'Danish Gambit': 'Danski gambit', 'Dutch Defense': 'Nizozemska obrana',
  'English Opening': 'Englesko otvaranje', 'Evans Gambit': 'Evansov gambit', 'Four Knights Game': 'Igra četiriju skakača', 'French Defense': 'Francuska obrana',
  'Grünfeld Defense': 'Grünfeldova obrana', 'Hungarian Opening': 'Mađarsko otvaranje', 'Indian Defense': 'Indijska obrana', 'Italian Game': 'Talijanska igra',
  "King's Gambit": 'Kraljev gambit', "King's Gambit Accepted": 'Primljeni kraljev gambit', "King's Gambit Declined": 'Odbijeni kraljev gambit',
  "King's Indian Defense": 'Kraljeva indijska obrana', "King's Indian Attack": 'Kraljev indijski napad', "King's Knight Opening": 'Otvaranje kraljevim skakačem', "King's Pawn Game": 'Otvaranje kraljevim pješakom',
  'Latvian Gambit': 'Latvijski gambit', 'London System': 'Londonski sustav', 'Modern Defense': 'Moderna obrana', 'Nimzo-Indian Defense': 'Nimcovićeva indijska obrana',
  "Petrov's Defense": 'Petrovljeva obrana', 'Philidor Defense': 'Philidorova obrana', 'Pirc Defense': 'Pircova obrana', 'Polish Opening': 'Poljsko otvaranje',
  "Queen's Gambit": 'Damin gambit', "Queen's Gambit Accepted": 'Primljeni damin gambit', "Queen's Gambit Declined": 'Odbijeni damin gambit',
  "Queen's Indian Defense": 'Damina indijska obrana', "Queen's Pawn Game": 'Otvaranje daminim pješakom', 'Réti Opening': 'Rétijevo otvaranje', 'Ruy Lopez': 'Španjolska partija',
  'Scandinavian Defense': 'Skandinavska obrana', 'Scotch Game': 'Škotska igra', 'Semi-Slav Defense': 'Poluslavenska obrana', 'Sicilian Defense': 'Sicilijanska obrana',
  'Slav Defense': 'Slavenska obrana', 'Three Knights Opening': 'Igra triju skakača', 'Vienna Game': 'Bečka igra', 'Zukertort Opening': 'Zukertortovo otvaranje',
}
export const knownFamilies = Object.keys(families)

const parts: Record<string, string> = {
  'Accelerated Dragon': 'ubrzani zmaj', 'Advance Variation': 'varijanta napredovanja', 'Berlin Defense': 'berlinska obrana', 'Classical Variation': 'klasična varijanta', Closed: 'zatvorena varijanta',
  'Dragon Variation': 'zmajeva varijanta', 'Evans Gambit': 'Evansov gambit', 'Exchange Variation': 'varijanta izmjene', 'Leningrad Variation': 'lenjingradska varijanta', 'Main Line': 'glavna varijanta',
  'Najdorf Variation': 'varijanta Najdorf', 'Normal Variation': 'uobičajena varijanta', Open: 'otvorena varijanta', 'Scheveningen Variation': 'varijanta Scheveningen', 'Scotch Gambit': 'Škotski gambit',
  'Tarrasch Variation': 'varijanta Tarrasch', 'Two Knights Defense': 'obrana dvaju skakača', 'Winawer Variation': 'varijanta Winawer',
}

export function croatian(name: string): string {
  const [family, ...rest] = name.split(': ')
  const detail = rest.join(': ').split(', ').filter(Boolean).map((part) => parts[part] ?? part).join(', ')
  return (families[family] ?? family) + (detail && `: ${detail}`)
}

/** Broj s imenicom: 1 pozicija, 2 pozicije, 5 pozicija. */
export function plural(n: number, one: string, few: string, many: string) {
  const last = n % 10
  const teen = n % 100 > 10 && n % 100 < 15
  return `${n} ${!teen && last === 1 ? one : !teen && last >= 2 && last <= 4 ? few : many}`
}
