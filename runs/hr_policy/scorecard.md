# Scorecard

| Iter | Change | Kept | Overall | Dev | Holdout | Answerable | Multi-doc | Ambiguous | Out-of-scope | Retrieval miss | Prompt defect | Hallucination | Wrong refusal |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | baseline | yes | 16/22 (73%) | 80% | 57% | 8/10 | 3/3 | 1/3 | 4/6 | 1 | 3 | 2 | 0 |
| 1 | FORMAT: require complete answers with specific figures | reverted | 16/22 (73%) | 80% | 57% | 8/10 | 3/3 | 1/3 | 4/6 | 1 | 3 | 2 | 0 |
| 2 | max_words 150 -> 210 | reverted | 16/22 (73%) | 80% | 57% | 8/10 | 3/3 | 1/3 | 4/6 | 1 | 3 | 2 | 0 |
