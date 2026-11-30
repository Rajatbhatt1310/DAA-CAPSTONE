# CourierIQ – Capstone Report

**Name:** Rajat Bhatt · **Roll No:** 2501010143 · **Program:** B.Tech CSE, Sec C  
**Course:** Design & Analysis of Algorithms · **Instructor:** Dr Shweta Agarwal · **Coordinator:** Dr Shweta Agarwal

## Phase 1 – Problem design
A van with a 40 kg limit must deliver the most valuable parcels in the shortest tour. Parcels carry
`id, dest, weight, value, priority, deadline`; the city is a weighted undirected graph (15 nodes, 25 roads) stored as an
adjacency list. Techniques: merge sort -> 0/1 knapsack DP -> Dijkstra -> nearest-neighbour TSP.

## Phase 2 – Prioritisation and box filling
Merge sort key: (deadline asc, priority desc). 30 comparisons for 12 parcels.

| rank | parcel | deadline | priority |
|---|---|---|---|
| 1 | P01 | 2h | 5 |
| 2 | P09 | 3h | 5 |
| 3 | P06 | 4h | 4 |
| 4 | P10 | 5h | 4 |
| 5 | P02 | 5h | 3 |
| 6 | P04 | 6h | 2 |
| 7 | P07 | 7h | 3 |
| 8 | P03 | 8h | 4 |
| 9 | P11 | 8h | 3 |
| 10 | P05 | 9h | 5 |
| 11 | P08 | 10h | 2 |
| 12 | P12 | 12h | 1 |

Knapsack (capacity 40 kg, table 13 x 41): selected **P01, P09, P06, P10, P05, P12**,
value **₹5600**, weight 40 kg. Skipped: P02, P04, P07, P03, P11, P08.

## Phase 3 – Routing
Stops: CP, GK, HK, LN, DW, PV. Dijkstra gives road distances between depot and stops.

| method | route | km |
|---|---|---|
| Nearest-neighbour | DEPOT -> CP -> GK -> LN -> PV -> HK -> DW -> DEPOT | 119.9 |
| 2-opt improved | DEPOT -> CP -> PV -> LN -> GK -> HK -> DW -> DEPOT | 103.9 |
| Brute-force optimal | DEPOT -> CP -> PV -> LN -> GK -> HK -> DW -> DEPOT | 103.9 |

Nearest-neighbour is 15.4% above the optimum here (ratio 1.154); 2-opt closes the gap.

## Phase 4 – Performance (median ms, synthetic data)
| n | merge | bubble | knapsack 2-D | knapsack 1-D | Dijkstra heap | Dijkstra naive | Dijkstra × k | NN TSP |
|---|---|---|---|---|---|---|---|---|
| 10 | 0.018 | 0.015 | 0.042 | 0.018 | 0.014 | 0.019 | 0.042 | 0.006 |
| 25 | 0.045 | 0.051 | 0.144 | 0.071 | 0.019 | 0.039 | 0.21 | 0.011 |
| 50 | 0.119 | 0.2 | 0.522 | 0.307 | 0.037 | 0.125 | 0.818 | 0.036 |
| 100 | 0.163 | 0.811 | 1.876 | 1.194 | 0.079 | 0.434 | 3.541 | 0.128 |
| 200 | 0.373 | 3.387 | 9.312 | 5.638 | 0.178 | 1.597 | 16.838 | 0.768 |
| 400 | 1.305 | 21.586 | 42.971 | 26.369 | 0.606 | 6.413 | 56.542 | 2.941 |
| 800 | 2.997 | 94.062 | 223.415 | 120.587 | 1.331 | 26.604 | 255.33 | 11.849 |

Chart: `docs/runtime_chart.png`. Findings:
- Bottleneck at n = 800: the knapsack table and the k Dijkstra runs (distance matrix); sorting and NN stay in milliseconds.
- Merge sort is far faster than bubble sort and the gap widens with n; heap Dijkstra beats the O(V²) scan.
- A 1-D knapsack array is faster and uses O(W) memory but cannot backtrack; keep a take/skip bit-matrix to combine both.
- Future work: stop each Dijkstra early once all stops are settled, parallelise the matrix, add Or-opt/2-opt to the route.

Correctness evidence (`tests/`, also shown live in the site): merge sort = `sorted()`, knapsack = brute force,
Dijkstra = Floyd–Warshall, NN visits every stop once, optimal <= 2-opt <= NN.

## Phase 5 – Demonstration
Run `python app.py`; screenshots of every phase are in `docs/screenshots/`.
