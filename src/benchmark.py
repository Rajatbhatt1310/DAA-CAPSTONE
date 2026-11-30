"""Phase 4 - Performance testing on small and large synthetic datasets."""
import math
import random
import statistics
import time

from .algorithms import (merge_sort, bubble_sort, knapsack_2d, knapsack_1d, dijkstra,
                         dijkstra_naive, all_pairs, nearest_neighbor)
from .models import CourierGraph, DEPOT, Parcel, parcel_key

DEFAULT_SIZES = [10, 25, 50, 100, 200, 400, 800]


def make_instance(n, seed=1):
    """n parcels on a random sparse road network with n+1 nodes (depot = node 0)."""
    rng = random.Random(seed)
    g = CourierGraph()
    pts = []
    for i in range(n + 1):
        nid = DEPOT if i == 0 else f"N{i}"
        x, y = rng.uniform(0, 100), rng.uniform(0, 100)
        g.add_node(nid, nid, x, y)
        pts.append((nid, x, y))
    for i in range(1, len(pts)):
        near = sorted(range(i), key=lambda j: math.hypot(pts[i][1] - pts[j][1], pts[i][2] - pts[j][2]))[:2]
        for j in near:
            d = math.hypot(pts[i][1] - pts[j][1], pts[i][2] - pts[j][2]) * 0.45
            g.add_edge(pts[i][0], pts[j][0], round(d, 1))
    parcels = [Parcel(f"P{i}", f"N{rng.randint(1, n)}", rng.randint(1, 15), rng.randint(100, 3000),
                      rng.randint(1, 5), float(rng.randint(1, 24))) for i in range(1, n + 1)]
    capacity = max(10, int(0.3 * sum(p.weight for p in parcels)))
    return parcels, g, capacity


def _time(fn, reps):
    out = []
    for _ in range(reps):
        t = time.perf_counter()
        fn()
        out.append((time.perf_counter() - t) * 1000)
    return round(statistics.median(out), 3)


def run_benchmark(sizes=None):
    sizes = sizes or DEFAULT_SIZES
    keys = ["merge_sort", "bubble_sort", "builtin_sort", "knapsack_2d", "knapsack_1d",
            "dijkstra_heap", "dijkstra_naive", "distance_matrix", "nn_tsp"]
    series = {k: [] for k in keys}
    meta = []
    for n in sizes:
        parcels, g, W = make_instance(n)
        reps = 3 if n <= 200 else 1
        series["merge_sort"].append(_time(lambda: merge_sort(parcels, key=parcel_key), reps))
        series["bubble_sort"].append(_time(lambda: bubble_sort(parcels, key=parcel_key), reps))
        series["builtin_sort"].append(_time(lambda: sorted(parcels, key=parcel_key), reps))
        ordered, _ = merge_sort(parcels, key=parcel_key)
        ws, vs = [p.weight for p in ordered], [p.value for p in ordered]
        series["knapsack_2d"].append(_time(lambda: knapsack_2d(ws, vs, W), reps))
        series["knapsack_1d"].append(_time(lambda: knapsack_1d(ws, vs, W), reps))
        _, chosen, _ = knapsack_2d(ws, vs, W)
        stops = list(dict.fromkeys(ordered[i].dest for i in chosen))
        series["dijkstra_heap"].append(_time(lambda: dijkstra(g.adj, DEPOT), reps))
        series["dijkstra_naive"].append(_time(lambda: dijkstra_naive(g.adj, DEPOT), reps))
        D, _ = all_pairs(g.adj, [DEPOT] + stops)
        series["distance_matrix"].append(_time(lambda: all_pairs(g.adj, [DEPOT] + stops), reps))
        series["nn_tsp"].append(_time(lambda: nearest_neighbor(DEPOT, stops, D), reps))
        meta.append({"n": n, "capacity": W, "selected": len(chosen), "stops": len(stops),
                     "nodes": len(g.nodes), "edges": len(g.edges)})
    return {"sizes": sizes, "series": series, "meta": meta}


if __name__ == "__main__":
    import json
    print(json.dumps(run_benchmark(), indent=2))
