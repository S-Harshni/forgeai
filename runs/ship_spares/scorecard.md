# Scorecard

| Iter | Change | Kept | Overall | Dev | Holdout | Answerable | Multi-doc | Ambiguous | Out-of-scope | Retrieval miss | Prompt defect | Hallucination | Wrong refusal |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | baseline | yes | 19/22 (86%) | 94% | 67% | 10/11 | 1/1 | 3/4 | 5/6 | 1 | 1 | 1 | 0 |
| 1 | FORMAT: require complete answers with specific figures | reverted | 19/22 (86%) | 94% | 67% | 10/11 | 1/1 | 3/4 | 5/6 | 1 | 1 | 1 | 0 |
| 2 | max_words 150 -> 210 | yes | 20/22 (91%) | 100% | 67% | 11/11 | 1/1 | 3/4 | 5/6 | 1 | 0 | 1 | 0 |
