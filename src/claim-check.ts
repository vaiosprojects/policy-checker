// Checks claim fields against the duty clauses (Obliegenheiten) of the policy.
// It never decides cover: it says which duties look met, open, at risk or unclear.
import { Clause } from "./policy";
import { ClaimFields, DutyResult, DutyStatus, Field, Verdict } from "./types";

const PERSON = "A person from our team will check.";

export function addDays(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

interface Outcome { status: DutyStatus; answer: string; deadline?: string; }
interface Rule {
  // Wording the rule relies on. If the clause no longer contains it, the rule is not used.
  phrases: string[];
  check(f: ClaimFields, today: string): Outcome;
}

const POLICE_DAYS = 3; // "innerhalb von 3 Tagen"
const INSURER_DAYS = 7; // "innerhalb einer Woche"

const RULES: Record<string, Rule> = {
  "A4.1": {
    phrases: ["eigenständigen Schloss", "festen Gegenstand", "§ 28 VVG", "ganz oder teilweise leistungsfrei"],
    check(f) {
      const type = f.incident_type.value;
      if (!type) return { status: "unclear", answer: `A parked bike must be locked with a separate lock to a fixed object. We don't know yet what happened, so we can't tell if this matters here. ${PERSON}` };
      if (type === "accident" || type === "electronics") {
        return { status: "not_applicable", answer: "This duty is about parked bikes, so it usually does not matter for this kind of damage. If your bike was parked when it happened, tell the person handling your claim how it was locked." };
      }
      if (type !== "theft" && type !== "vandalism") {
        return { status: "unclear", answer: `A parked bike must be locked with a separate lock to a fixed object. If it was not, the insurer may reduce or refuse payment (§ 28 VVG). How this applies to a burglary or robbery needs a closer look. ${PERSON}` };
      }
      const lock = f.separate_lock.value, fixed = f.fixed_object.value;
      if (lock === "no" || fixed === "no") {
        return { status: "at_risk", answer: "A parked bike must be locked with a separate lock to a fixed object. From what you told us, it was not. The insurer may reduce or refuse payment (§ 28 VVG). A person decides this." };
      }
      if (lock === "yes" && fixed === "yes") {
        return { status: "met", answer: "From what you told us, the bike was locked with a separate lock to a fixed object." };
      }
      return { status: "unclear", answer: `A parked bike must be locked with a separate lock to a fixed object. Please tell us about both. ${PERSON}` };
    },
  },
  "A4.2": {
    phrases: ["unverzüglich", "innerhalb von 3 Tagen", "Liste der gestohlenen Sachen"],
    check(f, today) {
      const type = f.incident_type.value;
      if (!type) return { status: "unclear", answer: `If something was stolen, you must report it to the police immediately, within 3 days at the latest. ${PERSON}` };
      if (type !== "theft" && type !== "burglary" && type !== "robbery") {
        return { status: "not_applicable", answer: "This duty applies when something was stolen." };
      }
      const incident = f.incident_date.value, reported = f.police_reported.value, on = f.police_report_date.value;
      const deadline = incident ? addDays(incident, POLICE_DAYS) : undefined;
      if (reported === "no") {
        if (!deadline) return { status: "unclear", answer: `Report the theft to the police immediately and give them a list of the stolen items. Without the date of the theft we can't work out the deadline. ${PERSON}` };
        if (today > deadline) return { status: "at_risk", deadline, answer: "The deadline for reporting the theft to the police has passed. Report it right away and give them a list of the stolen items. A person will check what the delay means for your claim." };
        return { status: "open", deadline, answer: `Report the theft to the police immediately, by ${deadline} at the latest, and give them a list of the stolen items.` };
      }
      if (reported === null && deadline && today > deadline) {
        return { status: "unclear", deadline, answer: `The deadline for reporting the theft to the police was ${deadline}. If you have not reported it yet, do it right away and give them a list of the stolen items. ${PERSON}` };
      }
      if (reported === null || !incident || !deadline || !on) {
        return { status: "unclear", deadline, answer: `A theft must be reported to the police immediately, within 3 days at the latest, with a list of the stolen items. Please fill in the missing details. ${PERSON}` };
      }
      if (on < incident) return { status: "unclear", deadline, answer: `The police report is dated before the theft. Please check both dates. ${PERSON}` };
      if (on > deadline) return { status: "at_risk", deadline, answer: "The theft was reported to the police after the 3-day deadline. The police also need a list of the stolen items, so hand it in if you have not yet. A person will check what the delay means for your claim." };
      if (f.items_list.value === "no") return { status: "open", deadline, answer: "You reported the theft within 3 days, but the police still need a list of the stolen items. Hand it in right away. A person confirms the report was prompt enough." };
      if (f.items_list.value === null) return { status: "unclear", deadline, answer: `You reported the theft within 3 days; the policy asks for this immediately. The police also need a list of the stolen items. Please tell us if you gave them one. ${PERSON}` };
      return { status: "met", deadline, answer: "You reported the theft within 3 days and gave the police a list. The policy asks for this immediately, so a person confirms it was prompt enough." };
    },
  },
  "A4.3": {
    phrases: ["unverzüglich", "innerhalb einer Woche"],
    // Never "met": this page does not report anything to the insurer.
    check(f, today) {
      const incident = f.incident_date.value;
      if (!incident) return { status: "unclear", answer: `Report the damage to the insurer immediately, within one week at the latest. This page does not do that for you. Without the date we can't work out the deadline. ${PERSON}` };
      const deadline = addDays(incident, INSURER_DAYS);
      if (today > deadline) return { status: "at_risk", deadline, answer: "The one-week deadline for reporting the damage to the insurer has passed. If you have not reported it yet, do it right away. A person will check what a delay means for your claim." };
      return { status: "open", deadline, answer: `Report the damage to the insurer immediately, by ${deadline} at the latest. This page does not do that for you.` };
    },
  },
  "A4.4": {
    phrases: ["Kaufbeleg", "andere geeignete Nachweise"],
    check(f) {
      const receipt = f.receipt.value;
      if (receipt === "yes") return { status: "met", answer: "You have the purchase receipt. Include it when you report the damage." };
      if (receipt === "no") return { status: "open", answer: "You must keep the purchase receipt and present it. Without it, the insurer may ask for other proof of purchase and value, so start collecting that." };
      return { status: "unclear", answer: `You need the purchase receipt for the bike. Please tell us if you have it. ${PERSON}` };
    },
  },
};

const VERDICT_BY_STATUS: Record<DutyStatus, Verdict> = {
  met: "depends", open: "depends", at_risk: "depends", unclear: "unsure", not_applicable: "info",
};

export function checkDuties(fields: ClaimFields, clauses: Clause[], today: string): DutyResult[] {
  // An impossible or future date counts as unknown, so no deadline is built on it.
  const known = (f: Field): Field => (f.value && isIsoDate(f.value) && f.value <= today ? f : { value: null, evidence: null });
  const safe = { ...fields, incident_date: known(fields.incident_date), police_report_date: known(fields.police_report_date) };
  const duties = clauses.filter((c) => c.type === "duty");
  if (!duties.length) {
    return [{ verdict: "unsure", clause_id: null, clause_quote: null, answer: `We found no duties in the policy text. ${PERSON}`,
      mode: "baseline", title: "Your duties", status: "unclear", deadline: null }];
  }
  return duties.map((c) => {
    const rule = RULES[c.id];
    const usable = rule && rule.phrases.every((p) => c.text.includes(p));
    const out: Outcome = usable
      ? rule.check(safe, today)
      : { status: "unclear", answer: `We can't check this duty automatically. Please read the clause. ${PERSON}` };
    return {
      verdict: VERDICT_BY_STATUS[out.status], clause_id: c.id, clause_quote: c.text, answer: out.answer, mode: "baseline",
      title: c.title, status: out.status, deadline: out.deadline ?? null,
    };
  });
}
