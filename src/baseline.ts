// Offline answerer: keyword retrieval from an English question to German clauses.
// It is deliberately simple. Its job is to give the eval something to measure,
// and to show where naive retrieval fails (see q17, q18 in the eval).
import { Clause } from "./policy";
import { Answer, Verdict } from "./types";

const GLOSSARY: Record<string, string[]> = {
  stolen: ["diebstahl", "gestohlen"], steal: ["diebstahl"], theft: ["diebstahl"], took: ["diebstahl"],
  lock: ["schloss", "angeschlossen"], locked: ["schloss", "angeschlossen"],
  fell: ["sturz"], fall: ["sturz"], crash: ["unfall", "sturz"], crashed: ["unfall", "sturz"],
  frame: ["beschädigung"], broke: ["beschädigung"], damaged: ["beschädigung"],
  tire: ["reifen", "verschleiß"], tires: ["reifen", "verschleiß"], worn: ["verschleiß"], wear: ["verschleiß"],
  brake: ["bremsbelägen"], pads: ["bremsbelägen"], chain: ["kette"],
  lamp: ["lampe", "nicht fest verbundener"], removable: ["abnehmbare"], computer: ["fahrradcomputer"],
  delivery: ["lieferdienst", "gewerblich"], work: ["gewerblich"], courier: ["kurier"],
  race: ["rennen", "wettkämpf"], competition: ["wettkämpf"],
  "s-pedelec": ["s-pedelec"], "45": ["25 km/h"],
  battery: ["akku"], rain: ["feuchtigkeit"], water: ["feuchtigkeit"],
  police: ["polizei"], quickly: ["unverzüglich"],
  deductible: ["selbstbeteiligung"], excess: ["selbstbeteiligung"],
  holiday: ["ausland", "weltweit"], abroad: ["ausland"],
  withdraw: ["widerruf"], weeks: ["14 tagen"],
  vandalised: ["vandalismus"], vandalized: ["vandalismus"], scratched: ["mutwillige"],
  value: ["neuwert", "zeitwert"], old: ["zeitwert"], pay: ["entschädigung"],
  receipt: ["kaufbeleg"], cellar: ["keller", "verschlossenen räumen"], garage: ["garage"],
  cancel: ["gekündigt"],
};

const VERDICT_BY_TYPE: Record<string, Verdict> = {
  cover: "covered", exclusion: "not_covered", duty: "depends", info: "info",
};

const NEGATION = /\b(not|no|never|didn't|hadn't|unlocked|without|lost|forgot)\b/;

// Insurance logic, not keyword tuning:
// 1. A strongly matching exclusion beats a cover clause.
// 2. If the customer says they did NOT do something, a matching duty decides.
// 3. An exclusion with an exception ("Dies gilt nicht, wenn ...") flips back to covered
//    when the question hits the exception.
export function answerBaseline(question: string, clauses: Clause[]): Answer {
  const q = question.toLowerCase();
  const tokens = q.split(/[^a-z0-9äöüß'-]+/).filter(Boolean);
  const terms = [...new Set(tokens.flatMap((t) => GLOSSARY[t] ?? []))];
  const scoreOf = (c: Clause) => {
    const hay = (c.title + " " + c.text).toLowerCase();
    return terms.filter((t) => hay.includes(t)).length;
  };
  const scored = clauses.map((c) => ({ c, s: scoreOf(c) })).filter((x) => x.s > 0);
  const top = (list: typeof scored) => list.reduce<(typeof scored)[number] | null>((a, b) => (!a || b.s > a.s ? b : a), null);

  const best = top(scored);
  if (!best) {
    return { verdict: "unsure", clause_id: null, clause_quote: null, mode: "baseline",
      answer: "I'm not sure the policy answers this. A person from our team will check and get back to you." };
  }

  let chosen = best.c;
  // An exclusion only wins on words specific to it: not words that also appear in a
  // cover clause, and not words from its own exception sentence.
  const coverText = clauses.filter((c) => c.type === "cover").map((c) => (c.title + " " + c.text).toLowerCase()).join(" ");
  const exclusionScore = (c: Clause) => {
    const main = (c.title + " " + c.text.split("Dies gilt nicht")[0]).toLowerCase();
    return terms.filter((t) => main.includes(t) && !coverText.includes(t)).length;
  };
  const exclusion = top(
    clauses.filter((c) => c.type === "exclusion").map((c) => ({ c, s: exclusionScore(c) })).filter((x) => x.s >= 2),
  );
  const duty = top(scored.filter((x) => x.c.type === "duty" && x.s >= 2));
  if (exclusion) chosen = exclusion.c;
  else if (NEGATION.test(q) && duty) chosen = duty.c;

  let verdict = VERDICT_BY_TYPE[chosen.type];
  let note = "";
  const exc = chosen.text.split("Dies gilt nicht")[1];
  if (chosen.type === "exclusion" && exc && terms.some((t) => exc.toLowerCase().includes(t))) {
    verdict = "covered";
    note = " The exclusion has an exception that applies here.";
  }

  const sentences = chosen.text.split(/(?<=\.)\s/);
  const quote = note ? sentences[sentences.length - 1] : sentences[0];
  return { verdict, clause_id: chosen.id, clause_quote: quote, mode: "baseline",
    answer: `Based on clause ${chosen.id} (${chosen.title}).${note}` };
}
