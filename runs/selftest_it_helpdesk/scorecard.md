# Scorecard

| Iter | Change | Kept | Overall | Dev | Holdout | Answerable | Multi-doc | Ambiguous | Out-of-scope | Retrieval miss | Prompt defect | Hallucination | Wrong refusal |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | baseline | yes | 18/19 (95%) | 92% | 100% | 9/9 | 3/3 | 3/4 | 3/3 | 1 | 0 | 0 | 0 |
| 1 | abstain gate fired on 1 miss(es): min_relevance 0.2 -> 0.12 | yes | 19/19 (100%) | 100% | 100% | 9/9 | 3/3 | 4/4 | 3/3 | 0 | 0 | 0 | 0 |
