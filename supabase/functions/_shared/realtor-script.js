// Hook -> Insight -> CTA scripts for Latino buyers and renters.
// County facts stay verified. Unknown counties get conservative FHA framing
// without invented local program numbers.

export const SCRIPT_KEYWORDS = ["CASA", "GUIA", "FHA", "ITIN"];

const VERIFIED = {
  "maricopa|AZ": {
    county: "Maricopa County",
    state: "AZ",
    stateName: "Arizona",
    cities: "Phoenix o el West Valley",
    programEs: "Home in Five",
    programEn: "Home in Five",
    insightEs: "En Maricopa existe un programa que pocos explican bien: Home in Five. Te cubre hasta el seis por ciento para enganche y cierre, y con préstamo FHA entras desde el tres punto cinco por ciento. ¿Los requisitos reales? Crédito mínimo de seiscientos cuarenta, y completar un curso de ocho horas.",
    insightEn: "Maricopa County has a program few people explain well: Home in Five. It can cover up to six percent for down payment and closing, and an FHA loan starts at three point five percent down. The real requirements: a minimum 640 credit score, and an eight-hour homebuyer course.",
    facts: [
      "Home in Five serves Maricopa County with down payment and closing cost assistance up to 6%, minimum 640 FICO, and an 8-hour HUD-approved course.",
      "2026 HUD FHA 1-unit loan limit in Maricopa County is $557,750."
    ],
    faq: {
      questionEs: "¿Cuánta ayuda para el enganche puedo recibir al comprar casa en Maricopa County en 2026?",
      answerEs: "En Maricopa County puedes acceder a hasta 6% de ayuda para enganche y costos de cierre con Home in Five (crédito mínimo 640 FICO) o hasta 4% con Arizona Home Plus (crédito mínimo 620 FICO), además de préstamos FHA desde 3.5% de enganche con límite 2026 de $557,750. Solo se puede usar un programa de asistencia por compra y se requiere completar un curso HUD de 8 horas.",
      questionEn: "How much down payment assistance can homebuyers get in Maricopa County, AZ in 2026?",
      answerEn: "Maricopa County buyers can qualify for up to 6% in down payment and closing cost assistance through the Maricopa-exclusive Home in Five program (640 minimum FICO) or up to 4% through statewide Arizona Home Plus (620 minimum FICO), paired with FHA financing starting at 3.5% down up to the 2026 Maricopa FHA 1-unit limit of $557,750. Only one DPA program may be used per purchase, and an 8-hour HUD-approved homebuyer education course is required."
    }
  }
};

export function marketKey(county, state) {
  const name = String(county || "").replace(/\s+County$/i, "").trim().toLowerCase();
  return name + "|" + String(state || "").trim().toUpperCase();
}

export function verifiedMarket(county, state) {
  return VERIFIED[marketKey(county, state)] || null;
}

export function pickKeyword(index) {
  return SCRIPT_KEYWORDS[Math.abs(Number(index) || 0) % SCRIPT_KEYWORDS.length];
}

function countyLabel(county) {
  const name = String(county || "").trim();
  if (!name) return "your county";
  return /county|parish|borough|census area/i.test(name) ? name : name + " County";
}

export function buildReelScript(input) {
  const language = input && input.language === "en" ? "en" : "es";
  const county = countyLabel(input && input.county);
  const state = String((input && input.state) || "").toUpperCase();
  const role = String((input && input.role) || "realtor");
  const handle = String((input && input.igHandle) || "").replace(/^@/, "");
  const keyword = String((input && input.keyword) || pickKeyword(input && input.sequence) || "CASA").toUpperCase();
  const verified = verifiedMarket(input && input.county, state);
  const hookEs = verified
    ? "Si pagas renta en " + verified.cities + ", deja de pensar que necesitas sesenta mil dólares para comprar casa."
    : "Si pagas renta en " + county + ", deja de pensar que necesitas el veinte por ciento para comprar casa.";
  const hookEn = verified
    ? "If you pay rent in Phoenix or the West Valley, stop thinking you need sixty thousand dollars to buy a home."
    : "If you pay rent in " + county + ", stop thinking you need twenty percent down to buy a home.";
  const insightEs = verified
    ? verified.insightEs
    : "En " + county + " muchos compradores primerizos empiezan con un préstamo FHA desde el tres punto cinco por ciento, si el crédito y los documentos califican. Un oficial de préstamo local puede decirte qué papeles pedir antes de ver casas.";
  const insightEn = verified
    ? verified.insightEn
    : "In " + county + " many first-time buyers start with an FHA loan from three point five percent down, when credit and documents qualify. A local loan officer can tell you which papers to gather before you tour homes.";
  const ctaEs = "Si quieres ver si calificas este mes, guarda este video y comenta " + keyword + ", y te mando la guía gratis por mensaje.";
  const ctaEn = "If you want to see whether you qualify this month, save this video and comment " + keyword + ", and I will send the free guide by message.";
  const hook = language === "en" ? hookEn : hookEs;
  const insight = language === "en" ? insightEn : insightEs;
  const cta = language === "en" ? ctaEn : ctaEs;
  const voiceover = [hook, insight, cta].join(" ");
  const faq = verified ? verified.faq : {
    questionEs: "¿Cómo empezar a comprar casa en " + county + "?",
    answerEs: "En " + county + " conviene revisar crédito, juntar taxes, paystubs y estados de cuenta, y preguntar por préstamos FHA desde 3.5% de enganche cuando el prestatario califica. Los programas locales cambian; confirma los requisitos actuales con un profesional con licencia.",
    questionEn: "How can a first-time buyer start in " + county + "?",
    answerEn: "In " + county + ", start by reviewing credit, gathering tax returns, paystubs, and bank statements, and asking about FHA loans from 3.5% down when the borrower qualifies. Local programs change, so confirm current rules with a licensed professional."
  };
  return {
    structure: "Hook -> Insight -> CTA",
    language,
    durationTargetSec: [30, 35],
    keyword,
    voice: language === "en" ? { id: "rex", language: "en-US" } : { id: "rex", language: "es-MX" },
    hook,
    insight,
    cta,
    voiceover,
    caption: captionFor({ language, county, keyword, hook, insight }),
    beats: [
      { id: "hook", text: hook },
      { id: "insight", text: insight },
      { id: "cta", text: cta }
    ],
    client: {
      name: String((input && input.name) || ""),
      role,
      igHandle: handle,
      county,
      state,
      language
    },
    publishing: {
      isTrialReel: true,
      graduationStrategy: "SS_PERFORMANCE",
      minFollowers: 200
    },
    verifiedFacts: verified ? verified.facts : [
      "FHA loans can start at 3.5% down when the borrower qualifies. Local assistance rules vary by county."
    ],
    geoHandoff: {
      county: county + (state ? ", " + state : ""),
      clientHandle: handle ? "@" + handle : "",
      faqs: [faq],
      faqQuestionEs: faq.questionEs,
      faqQuestionEn: faq.questionEn,
      keyFacts: verified ? verified.facts : []
    }
  };
}

function captionFor({ language, county, keyword, hook }) {
  if (language === "en") {
    return hook + "\n\nSave this video and comment " + keyword + " for the free " + county + " guide.\n\n#" + county.replace(/\s+/g, "") + " #FirstTimeBuyer #FHA";
  }
  return hook + "\n\nGuarda este video y comenta " + keyword + " para enviarte la guía gratis de " + county + ".\n\n#" + county.replace(/\s+/g, "") + " #PrimerosCompradores #CasaPropia";
}

export function dmTextForKeyword(keyword, language, county) {
  const key = String(keyword || "CASA").toUpperCase();
  if (language === "en") {
    return "Here is the free " + countyLabel(county) + " guide. Reply with your timeline and I will help you with the next step. Keyword: " + key + ".";
  }
  return "Aquí está la guía gratis de " + countyLabel(county) + ". Responde con tu plazo y te ayudo con el siguiente paso. Palabra: " + key + ".";
}
