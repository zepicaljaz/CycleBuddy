/** Bike and wheel brands. Kept in the same order as the game. */
const BRANDS = ['montvar', 'corsano', 'nordvik', 'falcora', 'zentra'];
const GRAPHICS = ['low', 'medium', 'high', 'ultra'];
const TIMES = ['morning', 'noon', 'golden', 'overcast'];
const CAMERAS = ['chase', 'close', 'aerial', 'heli', 'first'];
const MAPS = ['ahead', 'wide', 'loop'];
const PAINT = ['jersey', 'jerseyAccent', 'shorts', 'helmet', 'frame', 'wheels', 'shoes', 'skin'];
/** The player's drawn jerseys (src/game/playerKits.ts). The first is a new rider's. */
const JERSEYS = ['starter', 'aero', 'melon', 'koi', 'seventies', 'contour', 'mintchip', 'azulejo', 'terrazzo', 'sunset', 'dazzle', 'aurora', 'kintsugi',
  'roast', 'nordic', 'summit', 'metro', 'coastal', 'strada'];
/** The glasses (src/world/glasses.ts). */
const GLASSES = ['cornice', 'vento', 'arco', 'lama', 'duetto'];
/** The helmets (src/world/helmets.ts). */
const HELMETS = ['classico', 'scafo', 'cresta', 'brezza', 'nido', 'alveo'];
/** What a new rider wears, now and before: installs nobody touched since still have the old one. */
const FIRST_JERSEYS = ['starter', 'aero'];
/**
 * What accounts kept while bikes were bought with Coins. The game no longer reads them, but a save leaves
 * them as they are: a version from before that still can, and nobody's balance is thrown away.
 */
const FROM_COINS = ['coins', 'ownedFrames', 'ownedWheels'];

function hex(value) {
  const text = String(value ?? '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(text) ? text.toLowerCase() : null;
}

/** A client timestamp as ISO, never later than now. Missing or invalid means now. */
function clampedIso(value, now = Date.now()) {
  const ms = typeof value === 'string' ? Date.parse(value) : NaN;
  return new Date(Number.isFinite(ms) ? Math.min(ms, now) : now).toISOString();
}

function time(profile) {
  return Date.parse(profile.updatedAt);
}

function starterLook(colors) {
  return (!colors.kit || FIRST_JERSEYS.includes(colors.kit)) && colors.bike === BRANDS[0] && colors.wheelBrand === BRANDS[0];
}

/**
 * `profile` is a new computer's untouched rider (72 kg, 230 W, the first look), not a change to `other`:
 * a rider who edits their own numbers rarely lands on all three at once. src/game/accountProfile.ts has the same rule.
 */
function freshInstall(profile, other) {
  if (profile.weightKg !== 72 || profile.ftp !== 230 || !starterLook(profile.colors)) return false;
  return Number(other.weightKg !== 72) + Number(other.ftp !== 230) + Number(!starterLook(other.colors)) > 1;
}

function kitKey(profile) {
  const { updatedAt, ...rest } = profile;
  return JSON.stringify(rest);
}

/** A rider profile safe to store on the account, or null when the body is not one. */
export function cleanProfile(body) {
  if (!body || typeof body !== 'object') return null;
  const colorsIn = body.colors;
  if (!colorsIn || typeof colorsIn !== 'object') return null;
  const colors = {};
  for (const key of PAINT) {
    const paint = hex(colorsIn[key]);
    if (!paint) return null;
    colors[key] = paint;
  }
  if (!BRANDS.includes(colorsIn.bike)) return null;
  const wheel = colorsIn.wheelBrand ?? colorsIn.bike;
  if (!BRANDS.includes(wheel)) return null;
  colors.bike = colorsIn.bike;
  colors.wheelBrand = wheel;
  // Optional. An unknown one is dropped, and the game puts the first jersey on.
  if (JERSEYS.includes(colorsIn.kit)) colors.kit = colorsIn.kit;
  // Optional too: without them the game puts the first pair and the first helmet on.
  if (GLASSES.includes(colorsIn.glasses)) colors.glasses = colorsIn.glasses;
  if (HELMETS.includes(colorsIn.helmetModel)) colors.helmetModel = colorsIn.helmetModel;
  // Optional. Without them the name on the frame takes a colour that reads on it, and glasses keep their own.
  for (const key of ['frameText', 'glassesFrame', 'glassesLens']) {
    const paint = hex(colorsIn[key]);
    if (paint) colors[key] = paint;
  }
  const weight = Number(body.weightKg);
  // Optional. Anything outside 120-220 cm is stored as unset, so an old client never loses its save.
  const heightIn = body.heightCm == null || body.heightCm === '' ? NaN : Number(body.heightCm);
  const heightCm = heightIn >= 120 && heightIn <= 220 ? Math.round(heightIn) : null;
  const ftp = Number(body.ftp);
  const difficulty = Number(body.difficulty);
  if (!(weight >= 35 && weight <= 150)) return null;
  if (!(ftp >= 80 && ftp <= 550)) return null;
  if (!(difficulty >= 0 && difficulty <= 100)) return null;
  if (!GRAPHICS.includes(body.graphics)) return null;
  if (!TIMES.includes(body.timeOfDay)) return null;
  if (!CAMERAS.includes(body.camera)) return null;
  if (!MAPS.includes(body.map)) return null;
  const name = String(body.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 24);
  // The client sets this, so it is only trusted as a past moment: a far-future
  // date must not win every later merge.
  const updatedAt = clampedIso(body.updatedAt);
  return {
    name,
    weightKg: Math.round(weight * 10) / 10,
    heightCm,
    ftp: Math.round(ftp),
    difficulty: Math.round(difficulty),
    colors,
    graphics: body.graphics,
    timeOfDay: body.timeOfDay,
    camera: body.camera,
    map: body.map,
    updatedAt,
  };
}

/** The latest save, except that the starter rider of a new computer never replaces a real one. */
export function mergeProfiles(current, incoming) {
  const next = cleanProfile(incoming);
  if (!next) return null;
  const prev = current ? cleanProfile(current) : null;
  const keepsPrev = prev && (kitKey(next) === kitKey(prev) || freshInstall(next, prev) || (!freshInstall(prev, next) && time(next) <= time(prev)));
  const merged = keepsPrev ? prev : next;
  for (const key of FROM_COINS) if (current?.[key] !== undefined) merged[key] = current[key];
  return merged;
}
