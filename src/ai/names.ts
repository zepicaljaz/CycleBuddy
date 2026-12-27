import type { BikeBrand } from '../world/bikes';

export const NATIONS: { code: string; first: string[]; last: string[] }[] = [
  { code: 'SLO', first: ['Luka', 'Matej', 'Jan', 'Tadej', 'Primoz', 'Anze', 'Domen', 'Ziga'], last: ['Novak', 'Kranjc', 'Horvat', 'Zupan', 'Mohoric', 'Bizjak', 'Kos', 'Golob'] },
  { code: 'ITA', first: ['Marco', 'Luca', 'Davide', 'Filippo', 'Giulio', 'Matteo'], last: ['Bianchi', 'Rossi', 'Ciccone', 'Moretti', 'Ferrari', 'Conti'] },
  { code: 'FRA', first: ['Julien', 'Romain', 'Thibaut', 'Lenny', 'Pierre', 'Hugo'], last: ['Moreau', 'Martin', 'Bernard', 'Durand', 'Lefevre', 'Roux'] },
  { code: 'ESP', first: ['Carlos', 'Juan', 'Enric', 'Pello', 'Mikel', 'Alejandro'], last: ['Garcia', 'Rodriguez', 'Soler', 'Landa', 'Ruiz', 'Navarro'] },
  { code: 'BEL', first: ['Remco', 'Wout', 'Jasper', 'Tim', 'Arnaud', 'Maxim'], last: ['Peeters', 'Janssens', 'Maes', 'Claes', 'Wouters', 'Goossens'] },
  { code: 'NED', first: ['Dylan', 'Bauke', 'Thymen', 'Wilco', 'Sam', 'Lars'], last: ['de Vries', 'Bakker', 'Visser', 'Smit', 'Mulder', 'Dekker'] },
  { code: 'GBR', first: ['Tom', 'Adam', 'Oscar', 'Simon', 'Ethan', 'James'], last: ['Pidcock', 'Hayter', 'Walker', 'Clarke', 'Hughes', 'Turner'] },
  { code: 'DEN', first: ['Jonas', 'Mads', 'Mattias', 'Magnus', 'Kasper'], last: ['Pedersen', 'Hansen', 'Skjelmose', 'Cort', 'Nielsen'] },
  { code: 'COL', first: ['Egan', 'Nairo', 'Santiago', 'Daniel', 'Sergio'], last: ['Quintana', 'Lopez', 'Buitrago', 'Martinez', 'Higuita'] },
  { code: 'AUT', first: ['Felix', 'Patrick', 'Lukas', 'Michael', 'Marco'], last: ['Gall', 'Konrad', 'Mayrhofer', 'Haller', 'Brandle'] },
  { code: 'SUI', first: ['Marc', 'Stefan', 'Mauro', 'Gino', 'Silvan'], last: ['Hirschi', 'Kung', 'Schmid', 'Mader', 'Dillier'] },
  { code: 'NOR', first: ['Tobias', 'Andreas', 'Søren', 'Markus', 'Even'], last: ['Johannessen', 'Leknessund', 'Hoelgaard', 'Halvorsen', 'Kristoff'] },
  { code: 'GER', first: ['Florian', 'Max', 'Emanuel', 'Nils', 'Jonas'], last: ['Lipowitz', 'Schachmann', 'Buchmann', 'Politt', 'Koch'] },
  { code: 'USA', first: ['Sepp', 'Neilson', 'Matteo', 'Brandon', 'Quinn'], last: ['Kuss', 'Powless', 'Jorgenson', 'McNulty', 'Simmons'] },
  { code: 'AUS', first: ['Jai', 'Ben', 'Michael', 'Luke', 'Lucas'], last: ['Hindley', "O'Connor", 'Storer', 'Plapp', 'Matthews'] },
  { code: 'CRO', first: ['Matija', 'Josip', 'Fran', 'Ivan'], last: ['Kovac', 'Babic', 'Juric', 'Peric'] },
];

export interface TeamKit {
  name: string;
  jersey: string;
  accent: string;
  shorts: string;
  helmet: string;
  frame: string;
  bike?: BikeBrand;
}

export const SKINS = ['#f1c7a5', '#e0b48f', '#c99470', '#a8724f', '#7d5236', '#f5d5bd'];
