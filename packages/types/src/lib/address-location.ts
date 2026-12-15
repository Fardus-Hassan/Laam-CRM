/** Place names used to read a district and Pathao city/zone out of a free-text address. */

type PlaceKind = 'district' | 'zone' | 'area';

type Place = {
  kind: PlaceKind;
  district: string;
  city: string;
  zone: string | null;
  area: string | null;
  aliases: string[];
};

export type AddressLocation = {
  district: string;
  city: string;
  zone: string | null;
  area: string | null;
};

const DISTRICTS: Array<[string, string[]]> = [
  ['Dhaka', ['dhaka', 'ঢাকা']],
  ['Faridpur', ['faridpur', 'ফরিদপুর']],
  ['Gazipur', ['gazipur', 'গাজীপুর', 'গাজিপুর']],
  ['Gopalganj', ['gopalganj', 'গোপালগঞ্জ']],
  ['Kishoreganj', ['kishoreganj', 'কিশোরগঞ্জ']],
  ['Madaripur', ['madaripur', 'মাদারীপুর']],
  ['Manikganj', ['manikganj', 'মানিকগঞ্জ']],
  ['Munshiganj', ['munshiganj', 'মুন্সিগঞ্জ']],
  ['Narayanganj', ['narayanganj', 'নারায়ণগঞ্জ', 'নারায়ণগঞ্জ']],
  ['Narsingdi', ['narsingdi', 'নরসিংদী']],
  ['Rajbari', ['rajbari', 'রাজবাড়ী', 'রাজবাড়ী']],
  ['Shariatpur', ['shariatpur', 'শরীয়তপুর']],
  ['Tangail', ['tangail', 'টাঙ্গাইল']],
  ['Bagerhat', ['bagerhat', 'বাগেরহাট']],
  ['Chuadanga', ['chuadanga', 'চুয়াডাঙ্গা']],
  ['Jashore', ['jashore', 'jessore', 'যশোর']],
  ['Jhenaidah', ['jhenaidah', 'ঝিনাইদহ']],
  ['Khulna', ['khulna', 'খুলনা']],
  ['Kushtia', ['kushtia', 'কুষ্টিয়া', 'কুষ্টিয়া']],
  ['Magura', ['magura', 'মাগুরা']],
  ['Meherpur', ['meherpur', 'মেহেরপুর']],
  ['Narail', ['narail', 'নড়াইল', 'নড়াইল']],
  ['Satkhira', ['satkhira', 'সাতক্ষীরা']],
  ['Bandarban', ['bandarban', 'বান্দরবান']],
  ['Brahmanbaria', ['brahmanbaria', 'ব্রাহ্মণবাড়িয়া', 'ব্রাহ্মণবাড়িয়া']],
  ['Chandpur', ['chandpur', 'চাঁদপুর']],
  ['Chittagong', ['chittagong', 'chittgong', 'chattogram', 'chottogram', 'chatgaon', 'চট্টগ্রাম']],
  ["Cox's Bazar", ['coxs bazar', 'cox bazar', 'কক্সবাজার']],
  ['Feni', ['feni', 'ফেনী']],
  ['Khagrachhari', ['khagrachhari', 'khagrachari', 'খাগড়াছড়ি']],
  ['Lakshmipur', ['lakshmipur', 'লক্ষ্মীপুর']],
  ['Noakhali', ['noakhali', 'নোয়াখালী', 'নোয়াখালী']],
  ['Rangamati', ['rangamati', 'রাঙ্গামাটি']],
  ['Cumilla', ['cumilla', 'comilla', 'কুমিল্লা']],
  ['Habiganj', ['habiganj', 'হবিগঞ্জ']],
  ['Moulvibazar', ['moulvibazar', 'moulvibazar', 'মৌলভীবাজার']],
  ['Sunamganj', ['sunamganj', 'সুনামগঞ্জ']],
  ['Sylhet', ['sylhet', 'সিলেট']],
  ['Jamalpur', ['jamalpur', 'জামালপুর']],
  ['Mymensingh', ['mymensingh', 'ময়মনসিংহ', 'ময়মনসিংহ']],
  ['Netrokona', ['netrokona', 'নেত্রকোনা']],
  ['Sherpur', ['sherpur', 'শেরপুর']],
  ['Bogura', ['bogura', 'bogra', 'বগুড়া', 'বগুড়া']],
  ['Joypurhat', ['joypurhat', 'জয়পুরহাট']],
  ['Naogaon', ['naogaon', 'নওগাঁ']],
  ['Natore', ['natore', 'নাটোর']],
  ['Chapainawabganj', ['chapainawabganj', 'nawabganj', 'চাঁপাইনবাবগঞ্জ']],
  ['Pabna', ['pabna', 'পাবনা']],
  ['Rajshahi', ['rajshahi', 'রাজশাহী']],
  ['Sirajganj', ['sirajganj', 'সিরাজগঞ্জ']],
  ['Dinajpur', ['dinajpur', 'দিনাজপুর']],
  ['Gaibandha', ['gaibandha', 'গাইবান্ধা']],
  ['Kurigram', ['kurigram', 'কুড়িগ্রাম', 'কুড়িগ্রাম']],
  ['Lalmonirhat', ['lalmonirhat', 'লালমনিরহাট']],
  ['Nilphamari', ['nilphamari', 'নীলফামারী']],
  ['Panchagarh', ['panchagarh', 'পঞ্চগড়']],
  ['Rangpur', ['rangpur', 'রংপুর']],
  ['Thakurgaon', ['thakurgaon', 'ঠাকুরগাঁও']],
  ['Barguna', ['barguna', 'বরগুনা']],
  ['Barishal', ['barishal', 'barisal', 'বরিশাল']],
  ['Bhola', ['bhola', 'ভোলা']],
  ['Jhalokati', ['jhalokati', 'ঝালকাঠি']],
  ['Patuakhali', ['patuakhali', 'পটুয়াখালী']],
  ['Pirojpur', ['pirojpur', 'পিরোজপুর']],
];

/** Zone or area under a district. City on Pathao is the district name. */
const LOCALITIES: Array<[string, string, string, PlaceKind, string[]]> = [
  ['Kushtia', 'Kumarkhali', 'Kumarkhali', 'zone', ['kumarkhali', 'kumarkhali', 'কুমারখালী', 'কুমারখালি']],
  ['Kushtia', 'Khoksa', 'Khoksa', 'zone', ['khoksa', 'খোকসা']],
  ['Kushtia', 'Mirpur', 'Mirpur', 'zone', ['mirpur kushtia']],
  ['Kushtia', 'Bheramara', 'Bheramara', 'zone', ['bheramara', 'ভেড়ামারা']],
  ['Kushtia', 'Daulatpur', 'Daulatpur', 'zone', ['daulatpur']],
  ['Chittagong', 'Chandgaon', 'Chandgaon', 'zone', ['chandgaon', 'চান্দগাঁও', 'চন্দ্রগাঁও']],
  ['Chittagong', 'Chandgaon', 'Kalurghat', 'area', ['kalurghat', 'kalur ghat', 'kalurghat', 'কালুরঘাট', 'কালুর ঘাট']],
  ['Chittagong', 'Halishahar', 'Halishahar', 'zone', ['halishahar', 'হালিশহর']],
  ['Chittagong', 'Pahartali', 'Pahartali', 'zone', ['pahartali', 'পাহাড়তলী']],
  ['Chittagong', 'Panchlaish', 'Panchlaish', 'zone', ['panchlaish', 'পাঁচলাইশ']],
  ['Chittagong', 'Bakalia', 'Bakalia', 'zone', ['bakalia', 'বাকলিয়া']],
  ['Chittagong', 'Patenga', 'Patenga', 'zone', ['patenga', 'পতেঙ্গা']],
  ['Chittagong', 'Sitakunda', 'Sitakunda', 'zone', ['sitakunda', 'সীতাকুণ্ড']],
  ['Chittagong', 'Hathazari', 'Hathazari', 'zone', ['hathazari', 'হাটহাজারী']],
  ['Chittagong', 'Fatikchhari', 'Fatikchhari', 'zone', ['fatikchhari', 'fatikchari', 'ফটিকছড়ি']],
  ['Dhaka', 'Dhanmondi', 'Dhanmondi', 'zone', ['dhanmondi', 'ধানমন্ডি']],
  ['Dhaka', 'Mirpur', 'Mirpur', 'zone', ['mirpur', 'মিরপুর']],
  ['Dhaka', 'Uttara', 'Uttara', 'zone', ['uttara', 'উত্তরা']],
  ['Dhaka', 'Gulshan', 'Gulshan', 'zone', ['gulshan', 'গুলশান']],
  ['Dhaka', 'Mohammadpur', 'Mohammadpur', 'zone', ['mohammadpur', 'মোহাম্মদপুর']],
  ['Dhaka', 'Banani', 'Banani', 'zone', ['banani', 'বনানী']],
  ['Dhaka', 'Tejgaon', 'Tejgaon', 'zone', ['tejgaon', 'তেজগাঁও']],
  ['Dhaka', 'Motijheel', 'Motijheel', 'zone', ['motijheel', 'মতিঝিল']],
  ['Dhaka', 'Keraniganj', 'Keraniganj', 'zone', ['keraniganj', 'কেরানীগঞ্জ']],
  ['Dhaka', 'Savar', 'Savar', 'zone', ['savar', 'sabhar', 'সাভার']],
  ['Gazipur', 'Tongi', 'Tongi', 'zone', ['tongi', 'টঙ্গী']],
  ['Narayanganj', 'Narayanganj Sadar', 'Narayanganj Sadar', 'zone', ['narayanganj sadar']],
  ['Sylhet', 'Sylhet Sadar', 'Sylhet Sadar', 'zone', ['sylhet sadar']],
  ['Rajshahi', 'Rajshahi Sadar', 'Rajshahi Sadar', 'zone', ['rajshahi sadar']],
  ['Khulna', 'Khulna Sadar', 'Khulna Sadar', 'zone', ['khulna sadar']],
  ['Cumilla', 'Cumilla Sadar', 'Cumilla Sadar', 'zone', ['cumilla sadar', 'comilla sadar']],
];

const PLACES: Place[] = [
  ...DISTRICTS.map(([district, aliases]) => ({
    kind: 'district' as const,
    district,
    city: district,
    zone: null,
    area: null,
    aliases,
  })),
  ...LOCALITIES.map(([district, zone, area, kind, aliases]) => ({
    kind,
    district,
    city: district,
    zone,
    area: kind === 'area' ? area : null,
    aliases,
  })),
];

/** য-ফলা and similar letters are typed as one character or as letter + nukta. */
function fold(value: string): string {
  return value
    .normalize('NFC')
    .replace(/\u09DF/g, '\u09AF\u09BC')
    .replace(/\u09DC/g, '\u09A1\u09BC')
    .replace(/\u09DD/g, '\u09A2\u09BC')
    .toLowerCase()
    .replace(/['’.]/g, '')
    .replace(/[^a-z0-9\u0980-\u09FF]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isUnknownPlace(value: string | null | undefined): boolean {
  const folded = fold(value ?? '');
  return !folded || folded === 'unknown';
}

/** True when district (or shipping area used as district) is a real place. */
export function hasUsableDistrict(
  district?: string | null,
  shippingArea?: string | null,
): boolean {
  const primary = (district ?? '').trim();
  if (primary && !isUnknownPlace(primary)) return true;
  const area = (shippingArea ?? '').trim();
  return Boolean(area && !isUnknownPlace(area));
}

/**
 * District to show on an order. A saved district wins.
 * Blank or Unknown is read from the address text.
 */
export function districtForForm(
  district: string | null | undefined,
  ...parts: Array<string | null | undefined>
): string {
  const saved = district?.trim() ?? '';
  if (!isUnknownPlace(saved)) {
    return matchAddressLocation(saved)?.district || saved;
  }
  const guessed = matchAddressLocation(
    parts
      .map((part) => part?.trim())
      .filter((part) => part && !isUnknownPlace(part))
      .join(' '),
  );
  return guessed?.district ?? '';
}

function hasAlias(text: string, alias: string): boolean {
  const needle = fold(alias);
  if (needle.length < 4 && !/[\u0980-\u09FF]/.test(needle)) return false;
  if (needle.length < 2) return false;
  return ` ${text} `.includes(` ${needle} `);
}

function longest(hits: Array<{ place: Place; length: number }>): Place | null {
  let best: { place: Place; length: number } | null = null;
  for (const hit of hits) {
    if (!best || hit.length > best.length) best = hit;
  }
  return best?.place ?? null;
}

/** Longest area or zone in the text wins. A named district keeps localities inside that district. */
export function matchAddressLocation(raw: string | null | undefined): AddressLocation | null {
  const text = fold(raw ?? '');
  if (!text) return null;
  const hits: Array<{ place: Place; length: number }> = [];
  for (const place of PLACES) {
    for (const alias of place.aliases) {
      if (!hasAlias(text, alias)) continue;
      hits.push({ place, length: fold(alias).length });
    }
  }
  if (!hits.length) return null;
  const districtHits = hits.filter((hit) => hit.place.kind === 'district');
  const specific = hits.filter((hit) => hit.place.kind !== 'district');
  const namedDistrict = [...districtHits].sort((a, b) => b.length - a.length)[0]?.place.district;
  const inNamed = namedDistrict
    ? specific.filter((hit) => hit.place.district === namedDistrict)
    : [];
  const place =
    (inNamed.length ? longest(inNamed) : null) ??
    (specific.length && !namedDistrict ? longest(specific) : null) ??
    longest(districtHits);
  if (!place) return null;
  return {
    district: place.district,
    city: place.city,
    zone: place.zone,
    area: place.area,
  };
}

function optionList(names: string[]): Array<{ value: string; label: string }> {
  return [...new Set(names)]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({ value: name, label: name }));
}

/** Bangladesh's 64 districts. Same list in every district dropdown. */
export function listDistrictOptions(): Array<{ value: string; label: string }> {
  return optionList(DISTRICTS.map(([name]) => name));
}

/** Pathao city follows the district. */
export function listPathaoCityOptions(): Array<{ value: string; label: string }> {
  return listDistrictOptions();
}

/** Pathao zones we can read from an address. */
export function listPathaoZoneOptions(): Array<{ value: string; label: string }> {
  return optionList(
    PLACES.filter((place) => place.kind !== 'district' && place.zone).map((place) => place.zone ?? ''),
  );
}

function unique(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    const key = fold(trimmed);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

/** Spellings that should match a district filter, including localities inside that district. */
export function needlesForDistrict(label: string): string[] {
  const query = fold(label);
  const district =
    PLACES.find(
      (place) =>
        place.kind === 'district' &&
        (fold(place.district) === query || place.aliases.some((alias) => fold(alias) === query)),
    )?.district ?? label.trim();
  const aliases = PLACES.filter((place) => fold(place.district) === fold(district)).flatMap(
    (place) => [place.district, place.zone ?? '', place.area ?? '', ...place.aliases],
  );
  return unique([label, ...aliases]);
}

/** Spellings for a Pathao city filter. */
export function needlesForCity(label: string): string[] {
  return needlesForDistrict(label);
}

/** Spellings for one Pathao zone, without the whole district. */
export function needlesForZone(label: string): string[] {
  const query = fold(label);
  const zones = PLACES.filter(
    (place) =>
      place.kind !== 'district' &&
      (fold(place.zone ?? '') === query ||
        fold(place.area ?? '') === query ||
        place.aliases.some((alias) => fold(alias) === query)),
  );
  const aliases = zones.flatMap((place) => [
    place.zone ?? '',
    place.area ?? '',
    ...place.aliases,
  ]);
  return unique([label, ...aliases]);
}

type TextMatch = Record<string, { contains: string; mode: 'insensitive' }>;

export function addressFieldMatches(
  fields: string[],
  needles: string[],
): TextMatch[] {
  const clauses: TextMatch[] = [];
  for (const needle of needles) {
    for (const field of fields) {
      clauses.push({ [field]: { contains: needle, mode: 'insensitive' } });
    }
  }
  return clauses;
}
