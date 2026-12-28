# Bilingual local buyer content plan (Realtors and Loan Officers)

This plan feeds hosted GEO pages at `/agents/[city]/[name]` and the weekly AI visibility prompts. Copy stays factual. Do not promise income, rankings, rates, or approvals. Do not invent testimonials.

## Intent clusters

County-level buyer and borrower questions group into five clusters. Each cluster needs one English question, one Spanish question, and a short answer a local professional can stand behind.

| Cluster | Realtor intent | Loan officer intent |
| --- | --- | --- |
| Local fit | Who helps buyers in this city and county? | Who helps borrowers in this city and county? |
| First-time buyers | What should a first-time buyer ask before touring? | What documents and timelines should a first-time borrower gather? |
| Neighborhood / taxes | What local costs or HOA rules should buyers check? | How do taxes and insurance affect the monthly payment conversation? |
| Bilingual service | Can the conversation happen in Spanish? | Can mortgage questions be asked in Spanish? |
| Next step | How do I contact this Realtor? | How do I contact this loan officer? |

## FAQ sources, in order

1. Saved `geo_faq_items` on the page.
2. Phase 5 Trial Reel scripts (P5.10), mapped by `geo/geo-reel-adapter.js` into the same FAQ shape (`question_en`, `answer_en`, `question_es`, `answer_es`, `reel_script_id`).
3. County workbook questions imported into `geo_county_facts`.
4. County/role fallback generator in `geo/geo-faq.js` when none of the above exist.

## Reel-to-GEO reuse

A Reel script already answers one buyer question in spoken form. Reuse it as follows:

1. Keep the spoken hook as the FAQ question when it is already a question.
2. Turn the 20–40 second answer into 2–4 written sentences. Keep the same facts.
3. Publish both languages on the GEO page and in `FAQPage` JSON-LD.
4. Do not add a ranking claim, a closed-sale boast, or a rate quote that the Reel did not already state as a verified fact.

## Weekly page hygiene

- Confirm license or NMLS, brokerage, booking link, and service area still match the professional.
- Replace fallback FAQs once Reel scripts or the county workbook arrive.
- Keep English and Spanish answers aligned. If a fact changes, update both.
- Recheck that visible FAQs still match the JSON-LD.

## Sample bilingual pairs (templates, not client claims)

**Realtor, first-time buyers**
- EN: What should a first-time buyer ask before touring homes in this county?
- ES: ¿Qué debe preguntar un comprador primerizo antes de ver casas en este condado?

**Loan officer, documents**
- EN: What documents do buyers here usually gather before a mortgage conversation?
- ES: ¿Qué documentos suelen reunir los compradores de aquí antes de hablar de una hipoteca?

**Both roles, contact**
- EN: How do I contact this professional about a home in this county?
- ES: ¿Cómo contacto a este profesional por una casa en este condado?
