// Offline extraction of claim fields from free text, in German and English.
// Rule of thumb: when the text is ambiguous or contradicts itself, the field stays
// unknown (null) and the customer fills it in. A wrong value is worse than a gap.
import { addDays, isIsoDate } from "./claim-check";
import { ClaimFields, Field, IncidentType, YesNo } from "./types";

interface Hit<T extends string> { value: T; evidence: string; }
const UNKNOWN = { value: null, evidence: null };

const MONTHS = ["jan(?:uary|uar)?", "feb(?:ruary|ruar)?", "mar(?:ch)?|märz", "apr(?:il)?", "may|mai", "june?|juni", "july?|juli",
  "aug(?:ust)?", "sep(?:t|tember)?", "o[ck]t(?:ober)?", "nov(?:ember)?", "de[cz](?:ember)?"];
const MONTH = `(${MONTHS.join("|")})`;

// Doubt stays attached to what it is about: "Ich glaube, es war abgeschlossen".
const DOUBT = "(?:glaube(?: ich)?|denke(?: ich)?|dachte|vermute|nicht sicher|weiß nicht|not sure|i think|i thought|i guess|i believe|don['’]?t know)";
const DOUBT_CI = DOUBT.replace("i think|i thought|i guess|i believe", "[iI] (?:think|thought|guess|believe)").replace("(?:glaube", "(?:[gG]laube");

// Sentence parts keep a negation next to the words it belongs to.
const SPLIT = new RegExp(
  String.raw`(?<=[!?;\n])\s*|(?<!\b${DOUBT_CI}),(?=\s)(?!\s${DOUBT_CI})|(?<=\.)\s+(?=[A-ZÄÖÜ])(?!${MONTH.replace(/[a-z]/g, (c) => `[${c}${c.toUpperCase()}]`)}\b)` +
  String.raw`|(?<!\b(?:[bB]etween|[zZ]wischen)\b[^.!?,]{0,40}(?:\d\.)?[^.!?,]{0,10})\s(?:and|und)\s|\s(?:but|aber|doch|jedoch|although|obwohl|because|weil)\s`);
const parts = (text: string) => text.split(SPLIT).filter((s): s is string => !!s?.trim()).map((s) => s.trim());

const NEG = /\b(?:not|never|no(?! one\b)|neither|nor|without|cannot|nicht(?! nur\b)|nie|niemals|kein\w*|ohne|weder)\b|\b(?:have|has|had|was|were|did|do|does|is|are|could|would|ca)n['’]?t\b/i;
// Questions, doubts and plans are not facts.
const UNSURE = /\b(?:if|whether|ob|falls|wenn|not sure|unsure|nicht sicher|maybe|perhaps|(?:may|might) have|vielleicht|vermutlich|i think|i thought|i guess|i believe|don['’]?t know|weiß nicht|glaube|denke|dachte|vermute|(?:should|could|would)(?: have|['’]ve)|normally|usually|always|normalerweise|meistens|immer|sonst|eigentlich|hätten?)\b|\?/i;
const PLAN = /\b(?:will|have to|has to|asked for|brauche|braucht|wird|werden|going to|want to|need to|should|must|tomorrow|werde|will ich|möchte|muss|soll|sollte|morgen)\b/i;

// yes / no depending on a negation before the match. German can negate afterwards
// ("Abgeschlossen war es nicht"), which is left unknown.
function yesNo(part: string, re: RegExp): Hit<YesNo> | null {
  const m = re.exec(part);
  if (!m || UNSURE.test(part)) return null;
  // "Nobody reported it" / "nobody saw my locked bike": can't tell what is negated.
  if (/\b(?:nobody|no one|niemand)\b/i.test(part.slice(0, m.index))) return null;
  if (NEG.test(part.slice(0, m.index))) return { value: "no", evidence: part };
  if (/\bnicht\b/i.test(part.slice(m.index + m[0].length))) return null;
  return { value: "yes", evidence: part };
}

function agree<T extends string>(hits: (Hit<T> | null)[]): Field<T> {
  const found = hits.filter((h): h is Hit<T> => h !== null);
  return found.length && new Set(found.map((h) => h.value)).size === 1 ? { ...found[0] } : { ...UNKNOWN };
}

// --- What happened ---
const INCIDENTS: [IncidentType, RegExp][] = [
  ["burglary", /\b(?:broke|broken|break(?:ing)?)[ -]in(?:to)?\b|\bburgl\w+|einbruch|eingebrochen/i],
  ["robbery", /\brobbed\b|\brobbery\b|\bmugged\b|\braub\b|\w*geraubt\b|überfallen/i],
  ["theft", /\bstolen\b|\bstole\b|\btheft\b|\bthie(?:f|ves)\b|gestohlen|geklaut|diebstahl|\bdiebe?\b|entwendet/i],
  ["accident", /\baccident\b|\bcrash(?:ed)?\b|\bfell\b|\bcollided\b|\bunfall\b|\bsturz\b|gestürzt|hingefallen|angefahren|zusammenstoß/i],
  ["vandalism", /\bvandal\w*|mutwillig/i],
  ["electronics", /\bshort[ -]circuit\w*|kurzschluss|überspannung|(?:\bbattery\b|\bmotor\b|\bakku\b).*(?:\brain\b|\bwater\b|\bwet\b|regen|wasser|feucht|nass)|(?:\brain\b|\bwater\b|regen|wasser|feucht).*(?:\bbattery\b|\bmotor\b|\bakku\b)/i],
];

function incidentType(ps: string[]): Field<IncidentType> {
  const hits: Hit<IncidentType>[] = [];
  for (const p of ps) {
    if (UNSURE.test(p)) continue;
    for (const [value, re] of INCIDENTS) {
      const m = re.exec(p);
      if (m && !NEG.test(p.slice(0, m.index))) hits.push({ value, evidence: p });
    }
  }
  // A burglary or robbery usually also mentions the theft; the more specific one wins.
  const specific = hits.some((h) => h.value === "burglary" || h.value === "robbery");
  return agree(specific ? hits.filter((h) => h.value !== "theft") : hits);
}

// --- Lock ---
const ROOM = /\b(?:cellar|basement|garage|shed|room|house|door|flat)\b|keller|garage|schuppen|raum\b|haus\b|tür\b|wohnung/i;
const LOCK_NOUN = /\b(?:u|d|chain|folding|cable)[ -]?lock\b|\b(?:bügel|falt|ketten|kabel)schloss\b/i;
const LOCKED = /\b(?:locked|padlocked|chained)\b|\b(?:abgeschlossen|angeschlossen|angekettet|festgeschlossen)\b/i;
const NO_LOCK = /\bunlocked\b|\b(?:unabgeschlossen|unverschlossen)\w*|\b(?:without|no) (?:a |any )?lock\b|\b(?:ohne|kein) schloss\b|\b(?:forgot to|didn['’]?t|did not) lock\b/i;
const FORGOT = /\bvergessen\b[^.!?]*\b(?:ab|an)(?:zu)?schließen\b/i;
const FRAME_LOCK = /\b(?:frame|wheel)[ -]lock\b|rahmenschloss|speichenschloss|ringschloss|\b(?:ring|built-in|integrated) lock\b|(?:eingebaut|integriert)\w* schloss/i;

function separateLock(text: string, ps: string[]): Field<YesNo> {
  const hits: (Hit<YesNo> | null)[] = ps.map((p) => {
    if (UNSURE.test(p)) return null;
    if (FRAME_LOCK.test(p)) return NEG.test(p) ? null : { value: "no", evidence: p };
    if (LOCK_NOUN.test(p)) {
      // Owning a lock is not using it: "I left my U-lock at home".
      const h = yesNo(p, LOCK_NOUN);
      return h?.value === "yes" && !ATTACH.test(p) ? null : h;
    }
    if (ROOM.test(p)) return null; // "my locked garage" says nothing about the bike
    if (NO_LOCK.test(p)) return { value: "no", evidence: p };
    // "not locked to a rack" may still mean locked, just not to the rack.
    const h = yesNo(p, LOCKED);
    return h?.value === "no" && fixedObjectIn(p) ? null : h;
  });
  const forgot = FORGOT.exec(text);
  if (forgot) hits.push({ value: "no", evidence: forgot[0] });
  return agree(hits);
}

const OBJECT = String.raw`(?:(?:bike |bicycle )?rack|bike stand|lamp ?post|street ?light|pole|post|fence|railings?|tree|\w*latern\S*|fahrradständer|zaun|geländer|baum|\w*pfosten|\w*pfahl|\w*mast)\b`;
const ATTACHED_TO = new RegExp(String.raw`(?<!next |close )\b(?:to|around|an|am|um)\s+(?:[\wäöüß]+\s+){0,3}?` + OBJECT, "i");
const ATTACH = /\b(?:locked|chained|attached|secured|fastened|angeschlossen|abgeschlossen|angekettet|festgeschlossen|befestigt|gesichert)\b/i;
const TO_NOTHING = /\b(?:not|n['’]t) (?:\w+ )?to anything\b|\bto nothing\b|\ban nichts\b/i;

function fixedObjectIn(p: string): Hit<YesNo> | null {
  if (UNSURE.test(p)) return null;
  if (TO_NOTHING.test(p)) return { value: "no", evidence: p };
  if (!ATTACH.test(p)) return null;
  return yesNo(p, ATTACHED_TO);
}

// --- Police, list, receipt ---
const POLICE = /\bpolice\b|polizei|\banzeige\b/i;
const REPORTED = /\breported\b|\bfiled\b|\bangezeigt\b|\bgemeldet\b|\banzeige\b.*\b(?:erstattet|gestellt|aufgegeben|gemacht)\b/i;
// Telling the police is not clearly a report, but not having told them clearly is none.
const CONTACTED = /\b(?:told|informed|called|notified|contacted|informiert|verständigt|gerufen)\b/i;

function policeReported(p: string): Hit<YesNo> | null {
  if (!POLICE.test(p) || PLAN.test(p)) return null;
  const reported = yesNo(p, REPORTED);
  if (reported) return reported;
  const contacted = yesNo(p, CONTACTED);
  return contacted?.value === "no" ? contacted : null;
}

const LIST = /\blist\b|\bliste\b|\bstehlgutliste\b/i;
const HANDED = /\b(?:gave|given|handed|submitted|provided|abgegeben|vorgelegt|übergeben|eingereicht|beigefügt)\b/i;
function itemsList(p: string): Hit<YesNo> | null {
  if (PLAN.test(p)) return null;
  const h = yesNo(p, LIST);
  return h?.value === "yes" && !HANDED.test(p) ? null : h;
}

const RECEIPT = /\breceipt\b|\bproof of purchase\b|\binvoice\b|kaufbeleg|\brechnung\b|\bquittung\b|kassenbon/i;
const GONE = /\blost\b|\bthr(?:ew|own)\b|weggeworfen|entsorgt|\bmissing\b|verloren|\bweg\b|nicht mehr/i;
// Not just "have"/"habe": these are also helper verbs ("Die Rechnung habe ich verbrannt").
const HAVE = /\b(?:have|got|kept) (?:still )?(?:got )?(?:(?:the|a|my|an) )?(?:original )?(?:purchase )?(?:receipt|invoice|proof)|\bhabe ich(?: noch)?\W*$|\bhabe (?:[a-zäöüß]+ ){0,3}(?:kaufbeleg|rechnung|quittung|kassenbon)(?: noch)?\W*$|vorhanden|aufbewahrt/i;
function receipt(p: string): Hit<YesNo> | null {
  if (!RECEIPT.test(p) || UNSURE.test(p) || PLAN.test(p) || /repair|reparatur/i.test(p)) return null;
  if (GONE.test(p) || NEG.test(p)) return { value: "no", evidence: p };
  return HAVE.test(p) ? { value: "yes", evidence: p } : null;
}

// --- Dates ---
const NUMBER_WORDS: Record<string, number> = {
  a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  einem: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7,
};
const NUM = `(\\d{1,2}|${Object.keys(NUMBER_WORDS).join("|")})`;
const toNumber = (s: string) => NUMBER_WORDS[s.toLowerCase()] ?? Number(s);
const monthIndex = (s: string) => MONTHS.findIndex((m) => new RegExp(`^(?:${m})$`, "i").test(s)) + 1;

// null in the result = a date is mentioned but can't be resolved for sure.
function datesIn(part: string, today: string): (string | null)[] {
  const found: (string | null)[] = [];
  let rest = part;
  const take = (re: RegExp, toDate: (m: string[]) => string | null) => {
    rest = rest.replace(new RegExp(re.source, "gi"), (...m) => {
      const iso = toDate(m as string[]);
      found.push(iso && isIsoDate(iso) && iso <= today ? iso : null);
      return " ";
    });
  };
  const build = (d: string, m: string | number, y?: string): string | null => {
    const md = `${String(m).padStart(2, "0")}-${d.padStart(2, "0")}`;
    if (y) return `${y.length === 2 ? "20" + y : y}-${md}`;
    const year = Number(today.slice(0, 4)); // no year given: the most recent such day
    return `${year}-${md}` <= today ? `${year}-${md}` : `${year - 1}-${md}`;
  };
  const vague = String.raw`\b(?:about|around|roughly|over|more than|etwa|ungefähr|circa|ca\.) `;
  // "between 10 and 12 December", "10.-12.12.", "3 to 4 days ago": the exact day is unknown.
  if (/\b(?:between|zwischen)\b/i.test(part)) return [null];
  take(new RegExp(`${vague}(?:vor )?${NUM} (?:days?|weeks?|tagen?|wochen?)(?: ago)?`), () => null);
  take(/\b(\d{4}-\d{2}-\d{2})\b/, (m) => m[1]);
  take(/\b\d{1,2}(?:\.|st|nd|rd|th)?\s?(?:-|–|\/|to|bis(?: zum)?|or|oder)\s?\d{1,2}(?=[. ]|st|nd|rd|th).*/, () => null);
  take(/\b(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}|\d{2})\b/, (m) => build(m[1], m[2], m[3]));
  take(/\b(\d{1,2})\.\s?(\d{1,2})\./, (m) => build(m[1], m[2]));
  // 03/04/2026 can be March or April, so slashes only count when one number is above 12.
  take(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/, ([, a, b, y]) =>
    Number(a) > 12 ? build(a, b, y) : Number(b) > 12 ? build(b, a, y) : null);
  take(new RegExp(String.raw`\b(\d{1,2})(?:\.|st|nd|rd|th)? (?:of )?${MONTH}\b\.?(?:,? (\d{4})\b)?`), (m) => build(m[1], monthIndex(m[2]), m[3]));
  take(new RegExp(String.raw`\b${MONTH} (\d{1,2})(?:st|nd|rd|th)?\b(?:,? (\d{4})\b)?`), (m) => build(m[2], monthIndex(m[1]), m[3]));
  take(new RegExp(String.raw`\b${NUM} (day|week)s? ago\b|\bvor ${NUM} (tag|woche)(?:en|n)?\b`), (m) =>
    addDays(today, -toNumber(m[1] ?? m[3]) * (/week|woche/i.test(m[2] ?? m[4]) ? 7 : 1)));
  take(/\b(?:until|as of|bis) (?:today|heute)\b/, () => null);
  take(/\bday before yesterday\b|\bvorgestern\b/, () => addDays(today, -2));
  take(/\byesterday\b|\bgestern\b/, () => addDays(today, -1));
  take(/\btoday\b|\bheute\b/, () => today);
  take(/\blast (?:night|week|month|\w+day)\b|\b(?:letzte[nrs]?|vergangene[nrs]?) \S+|\bnext day\b|\bnächsten tag\b/, () => null);
  return found;
}

const ANY_REPORT = /\breport\w*|\btold\b|\binformed\b|gemeldet|angezeigt|\binformiert\b|\bmelden\b|\banzeigen\b/i;
// Buying the bike or noticing the damage is not the date it happened.
const OTHER_EVENT = /\bbought\b|\bpurchased?\b|gekauft|\bnoticed\b|\bdiscovered\b|bemerkt|festgestellt|entdeckt|gesehen|gemerkt|gefunden|\bsaw\b|\bfound\b|\breali[sz]ed\b|zurück|\bback\b|\breturned\b/i;

function dates(ps: string[], today: string): { incident: Field; police: Field } {
  const police: Hit<string>[] = [], incident: Hit<string>[] = [];
  const blocked = { police: false, incident: false };
  for (const p of ps) {
    if (UNSURE.test(p)) continue;
    const isPolice = POLICE.test(p);
    if (!isPolice && (ANY_REPORT.test(p) || OTHER_EVENT.test(p))) continue;
    // A date elsewhere ("I got back yesterday") could be too late and push the deadline out.
    if (!isPolice && !INCIDENTS.some(([, re]) => re.test(p))) continue;
    const group = isPolice ? "police" : "incident";
    for (const d of datesIn(p, today)) {
      if (d) ({ police, incident })[group].push({ value: d, evidence: p });
      else blocked[group] = true;
    }
  }
  const pick = (hits: Hit<string>[], isBlocked: boolean): Field => (isBlocked ? { ...UNKNOWN } : agree(hits));
  return {
    police: pick(police, blocked.police),
    incident: pick(incident, blocked.incident),
  };
}

export function extractFields(text: string, today: string): ClaimFields {
  const ps = parts(text);
  const when = dates(ps, today);
  const reported = agree(ps.map(policeReported));
  return {
    incident_type: incidentType(ps),
    incident_date: when.incident,
    separate_lock: separateLock(text, ps),
    fixed_object: agree(ps.map(fixedObjectIn)),
    police_reported: reported,
    police_report_date: reported.value === "yes" ? when.police : { ...UNKNOWN },
    items_list: agree(ps.map(itemsList)),
    receipt: agree(ps.map(receipt)),
  };
}
