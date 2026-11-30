"""Correctness checks (Phase 4 evidence). Used by the website and by tests/."""
import itertools
import random

from .algorithms import (merge_sort, knapsack_2d, knapsack_1d, dijkstra, dijkstra_naive,
                         all_pairs, nearest_neighbor, two_opt, brute_force_tsp, tour_length)
from .benchmark import make_instance
from .models import DEPOT


def _floyd(g):
    ids = list(g.nodes)
    d = {a: {b: (0 if a == b else float("inf")) for b in ids} for a in ids}
    for u, v, w in g.edges:
        d[u][v] = min(d[u][v], w)
        d[v][u] = min(d[v][u], w)
    for k in ids:
        for i in ids:
            for j in ids:
                if d[i][k] + d[k][j] < d[i][j]:
                    d[i][j] = d[i][k] + d[k][j]
    return d


def _brute_knap(ws, vs, W):
    best = 0
    for mask in range(1 << len(ws)):
        w = sum(ws[i] for i in range(len(ws)) if mask >> i & 1)
        if w <= W:
            best = max(best, sum(vs[i] for i in range(len(ws)) if mask >> i & 1))
    return best


def run_checks():
    rng = random.Random(42)
    out = []

    ok = True
    for _ in range(200):
        a = [rng.randint(-50, 50) for _ in range(rng.randint(0, 40))]
        if merge_sort(a)[0] != sorted(a):
            ok = False
    out.append({"name": "Merge sort matches sorted() on 200 random arrays", "passed": ok,
                "detail": "includes empty arrays and duplicates"})

    ok = True
    for _ in range(60):
        n = rng.randint(1, 10)
        ws = [rng.randint(1, 9) for _ in range(n)]
        vs = [rng.randint(1, 50) for _ in range(n)]
        W = rng.randint(1, 30)
        dp, chosen, _ = knapsack_2d(ws, vs, W)
        best = _brute_knap(ws, vs, W)
        if dp[n][W] != best or sum(vs[i] for i in chosen) != best \
                or sum(ws[i] for i in chosen) > W or knapsack_1d(ws, vs, W) != best:
            ok = False
    out.append({"name": "0/1 knapsack equals brute force on 60 random instances", "passed": ok,
                "detail": "2-D table, backtracked set and 1-D version all agree"})

    _, g, _ = make_instance(40, seed=3)
    fw = _floyd(g)
    dist, _ = dijkstra(g.adj, DEPOT)
    naive = dijkstra_naive(g.adj, DEPOT)
    ok = all(abs(dist[v] - fw[DEPOT][v]) < 1e-6 and abs(naive[v] - fw[DEPOT][v]) < 1e-6 for v in g.nodes)
    out.append({"name": "Dijkstra (heap and naive) equals Floyd-Warshall on a 41-node graph", "passed": ok,
                "detail": "all distances from the depot compared"})

    stops = [n for n in list(g.nodes)[1:8]]
    D, _ = all_pairs(g.adj, [DEPOT] + stops)
    route, L = nearest_neighbor(DEPOT, stops, D)
    ok = route[0] == DEPOT and route[-1] == DEPOT and sorted(route[1:-1]) == sorted(stops) \
        and abs(L - tour_length(route, D)) < 1e-6
    out.append({"name": "Nearest-neighbour route visits every stop exactly once and returns to depot",
                "passed": ok, "detail": f"{len(stops)} stops, length {L:.1f} km"})

    opt, optL = brute_force_tsp(DEPOT, stops, D)
    r2, L2 = two_opt(route, D)
    ok = optL - 1e-6 <= L2 <= L + 1e-6 and L >= optL - 1e-6
    out.append({"name": "optimal <= 2-opt <= nearest-neighbour (approximation sanity check)", "passed": ok,
                "detail": f"optimal {optL:.1f} <= 2-opt {L2:.1f} <= NN {L:.1f} km"})
    return out


if __name__ == "__main__":
    for c in run_checks():
        print("PASS" if c["passed"] else "FAIL", "-", c["name"], "|", c["detail"])
