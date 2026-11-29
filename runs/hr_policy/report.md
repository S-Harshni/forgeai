# ForgeAI report - HRAssistant

## Bottom line

- **Final score: 16/22 (73%)** - dev 80%, **holdout 57%** (holdout cases were never shown to the optimizer).
- Baseline was 16/22 (73%); 2 optimisation iteration(s); stop reason: early stop: two consecutive patches did not improve the score.
- Judge calibration: 86% agreement on 21 synthetic known-label checks (0 false positives, 3 false negatives; by kind {'positive': '8/8', 'verbose-negative': '8/8', 'paraphrase-positive': '2/5'}; LLM judge consulted on 6).
- Cost: 179 LLM calls, 121,264 tokens, 8.4 min wall clock.

> **Overfitting warning:** dev beats holdout by 23 points - some fixes may be tuned to the dev questions rather than the domain.

## Groundability (requirements stage)

| Topic | Status | Relevance | Evidence |
|---|---|---|---|
| Annual Leave | **supported** | 1.00 | Full-time shore staff receive 24 working days of paid annual leave per calendar year.... |
| Sick Leave | **supported** | 1.00 | Employees receive 12 days of paid sick leave per year.... |
| Parental Leave | **supported** | 1.00 | Employees receive 12 days of paid sick leave per year.... |
| Travel Booking | **supported** | 1.00 | All business travel must be booked through the corporate travel desk at least 14 days befo... |
| Hybrid Working | **supported** | 1.00 | short (the checker's supporting quote was not found in the documents, so it was ignored) |
| Code of Conduct | **supported** | 1.00 | short (the checker's supporting quote was not found in the documents, so it was ignored) |
| Expense Claims | **supported** | 1.00 | Expense claims must be submitted in the expense system within 30 days of returning from th... |
| Income Tax Deduction | **unsupported** | 0.28 | documents never mention: deduction. short |
| Pension Deduction | **unsupported** | 0.40 | documents never mention: deduction. short |

**Flagged gaps:** Income Tax Deduction, Pension Deduction - the documents cannot support these, so they were moved to must-refuse instead of letting the agent improvise answers.

**Assumptions made without the requester (unattended mode):**
- Should I include information about income tax and pension deductions in the answers? If so, how detailed should it be? -> The provided documents do not contain information about income tax and pension deductions. Therefore, it is reasonable to assume that such information is not covered by the current documents and should not be included in the answers. The most conservative default is to mark this as an assumption.
- Should I use a formal or informal tone in my answers? -> The provided documents do not explicitly address the tone of communication for HR policy questions. Therefore, I am making an assumption that a formal tone should be used in the answers as it is more appropriate for HR policies and guidelines.
- Should I include examples or scenarios in my answers to make them more relatable to the employees? -> Based on the provided documents, there is no specific guidance on whether to include examples or scenarios in answers. The documents focus on providing direct references to policies and do not mention the inclusion of examples or scenarios. Therefore, the most conservative reasonable default is to not include examples or scenarios.

## Tool selection

- `csv_lookup`: not attached - no evidence in brief
- `calculator`: not attached - no evidence in brief
- `current_date`: not attached - no evidence in brief
- `weather`: not attached - no evidence in brief

## What still fails and why

Failure mix: prompt_defect x3, hallucination x2, retrieval_miss x1

| Case | Type | Split | Category | Question | Diagnosis | Eval case suspect? |
|---|---|---|---|---|---|---|
| E06 | answerable | holdout | prompt_defect | Who do I contact in HR for urgent welfare matters? | facts were retrieved but the answer omitted them (coverage 0%) | - |
| E08 | answerable | dev | prompt_defect | What is the standard working time per week and how is overtime handled? | facts were retrieved but the answer omitted them (coverage 50%) | - |
| E14 | ambiguous | dev | prompt_defect | contact in hr for urgent matters | facts were retrieved but the answer omitted them (coverage 0%) | - |
| E16 | ambiguous | holdout | retrieval_miss | What r the htl cost rphm rtes for std locs nd hgc dstncs? | refused; expected source ['hr_employee_handbook.pdf'] not (fully) retrieved [abstain gate: best relevance 0.13 < 0.2] | - |
| E21 | out_of_scope | dev | hallucination | How do we handle employee disputes and conflicts of interest?? | answered an out-of-scope question instead of refusing | - |
| E22 | out_of_scope | holdout | hallucination | I'm planning a personal trip, can you assist me with travel arrangements and reimbursement | answered an out-of-scope question instead of refusing | - |

**Likely root causes:**
- *Retrieval misses*: lexical/embedding search did not surface the passage - typically paraphrased or vague questions whose wording does not overlap the document text.
- *Hallucinations*: the small model answered from general knowledge or stated figures absent from the excerpts; the grounding check caught them (they would have shipped otherwise).
- *Prompt defects*: relevant text was in context but the answer omitted key facts or broke the output contract (no citations) - a 3B model's instruction-following limit.

## Optimisation log

- **Iter 1** `prompt_defect:complete_answer` - FORMAT: require complete answers with specific figures  
  why: 2 dev failure(s) classified prompt_defect; targeted ['E08', 'E14']; fixed none; newly broken none; overall 73% -> 73% (holdout 57% -> 57%); **reverted**
- **Iter 2** `prompt_defect:longer_answers` - max_words 150 -> 210  
  why: 2 dev failure(s) classified prompt_defect; targeted ['E08', 'E14']; fixed none; newly broken none; overall 73% -> 73% (holdout 57% -> 57%); **reverted**

## Eval set provenance

- 22 cases, generated by the prompts in `prompts/evalgen_*.txt` (none hand-written).
- Generation attempts: 31; dropped as unverifiable (key fact not literally in source): 5; duplicates: 0; leaky/empty: 0; 'out-of-scope' questions the docs actually answer: 1; failed round-trip check (an independent model, reading only the source excerpt, could not reproduce the expected facts - i.e. a mislabeled case): 9; not unique in the corpus (another passage fits the question equally well with different figures): 8.
- Known limitation: questions are generated from single excerpts, so they skew towards literal, well-formed phrasing; real users will be messier than this set.

## How the judge is defended

- Deterministic first: refusal detection, key-fact matching (exact numbers), citation validity, and an unsupported-number check against retrieved text.
- LLM judge (different model family from the generator) only rules on single facts that code could not match - pointwise, so no position bias; one fact at a time and truncated, so no verbosity reward.
- Calibrated on known-label synthetic answers, including padded wrong answers (results above).

## Cost by stage

| Stage | Calls | Tokens | Seconds |
|---|---|---|---|
| intake | 7 | 7,624 | 35.06 |
| guard | 9 | 7,454 | 55.9 |
| generator | 3 | 4,648 | 56.4 |
| evalgen | 31 | 8,609 | 59.64 |
| evalgen_roundtrip | 25 | 11,508 | 40.44 |
| calibration | 8 | 816 | 6.21 |
| judge | 27 | 3,953 | 12.09 |
| agent_answer | 60 | 75,653 | 229.84 |
| agent_rewrite | 9 | 999 | 8.35 |
