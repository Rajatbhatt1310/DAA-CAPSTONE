# CourierIQ – Intelligent Courier Planning System (DAA Capstone)

An integrated Python application that prioritises parcels, packs a delivery van, finds shortest road
distances and builds a delivery route. A dark, step-by-step website shows every phase.

| Phase | What happens | Algorithm | Complexity |
|---|---|---|---|
| 1 | Problem design, data models | `Parcel`, `CourierGraph` (adjacency list) | – |
| 2A | Sort by deadline, then priority | **Merge sort** (stable) | O(n log n) |
| 2B | Choose the best parcels for the van | **0/1 knapsack DP** | O(n·W) |
| 3A | Shortest road distance | **Dijkstra** (min-heap) | O((V+E) log V) per source |
| 3B | Delivery order from the depot | **Nearest-neighbour TSP** (+ 2-opt, brute force for comparison) | O(k²) |
| 4 | Runtime tests, bottlenecks | benchmark 10 to 800 parcels | – |
| 5 | Report and demo | website + `docs/CAPSTONE_REPORT.md` | – |

## Run it

No installs needed (standard library only).

```bash
python -m unittest discover -s tests -v     # correctness tests
python app.py                               # website at http://127.0.0.1:8000
python -m src.benchmark_chart               # optional: docs/runtime_chart.png (needs matplotlib)
```

Open the site, press **RUN PIPELINE** and use the Play / step buttons in each phase.
Choose *random* in the dataset box for a different parcel set (seed and size adjustable).

## Project layout

```
app.py                 web server + JSON API (/api/run, /api/benchmark, /api/verify)
src/models.py          Parcel, CourierGraph, CSV loading
src/algorithms.py      merge sort, bubble sort, knapsack (2-D, 1-D), Dijkstra, NN, 2-opt, brute force
src/pipeline.py        the integrated pipeline (records every step for the website)
src/benchmark.py       Phase 4 benchmarks      src/verify.py  correctness checks
data/                  sample_parcels.csv, sample_edges.csv, sample_nodes.csv
tests/                 unit tests              docs/  report, screenshots, runtime chart
public/                index.html, style.css, app.js (static site)
api/                   Vercel serverless functions (run, benchmark, verify)
```

## Data formats

- `sample_parcels.csv`: `id,dest,weight_kg,value,priority,deadline_h`
- `sample_nodes.csv`: `id,name,x,y` (x, y only used to draw the map)
- `sample_edges.csv`: `u,v,distance_km` (undirected roads)

## Deploy on Vercel

The site is split for Vercel: static files in `public/`, Python serverless functions in `api/`
(`/api/run`, `/api/benchmark`, `/api/verify`), config in `vercel.json`. `python app.py` is only for running locally.

1. Push the whole folder to GitHub (repo root = this folder, with `api/`, `public/`, `src/`, `data/`, `vercel.json`).
2. Vercel -> Add New Project -> import the repo. Framework preset: **Other**. Leave build and output settings empty.
3. Deploy. If you used the CLI: `vercel --prod` from this folder.
