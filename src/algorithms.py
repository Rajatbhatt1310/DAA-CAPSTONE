"""Core algorithms for the courier planner (from the previous lab assignments).

Phase 2 : merge sort (+ bubble sort for comparison), 0/1 knapsack DP
Phase 3 : Dijkstra (heap + naive), nearest-neighbour TSP (+ 2-opt, brute force)
All functions optionally record 'frames' so the website can replay every step.
"""
import heapq
import itertools
import math

INF = math.inf


# --------------------------------------------------------------------------
# Sorting
# --------------------------------------------------------------------------
def merge_sort(items, key=lambda x: x, frames=None, label=lambda x: x):
    """Stable top-down merge sort, O(n log n). Returns (sorted_list, comparisons)."""
    arr = list(items)
    cmp = [0]

    def rec(lo, hi):
        if hi - lo <= 1:
            return
        mid = (lo + hi) // 2
        if frames is not None:
            frames.append({"type": "split", "lo": lo, "mid": mid, "hi": hi,
                           "arr": [label(x) for x in arr], "comparisons": cmp[0]})
        rec(lo, mid)
        rec(mid, hi)
        left, right = arr[lo:mid], arr[mid:hi]
        i = j = 0
        k = lo
        while i < len(left) and j < len(right):
            cmp[0] += 1
            if key(left[i]) <= key(right[j]):
                arr[k] = left[i]
                i += 1
            else:
                arr[k] = right[j]
                j += 1
            k += 1
        while i < len(left):
            arr[k] = left[i]
            i += 1
            k += 1
        while j < len(right):
            arr[k] = right[j]
            j += 1
            k += 1
        if frames is not None:
            frames.append({"type": "merge", "lo": lo, "mid": mid, "hi": hi,
                           "arr": [label(x) for x in arr], "comparisons": cmp[0]})

    rec(0, len(arr))
    return arr, cmp[0]


def bubble_sort(items, key=lambda x: x):
    """O(n^2) baseline used only to justify the choice of merge sort."""
    arr = list(items)
    cmp = 0
    n = len(arr)
    for i in range(n):
        swapped = False
        for j in range(n - 1 - i):
            cmp += 1
            if key(arr[j]) > key(arr[j + 1]):
                arr[j], arr[j + 1] = arr[j + 1], arr[j]
                swapped = True
        if not swapped:
            break
    return arr, cmp


# --------------------------------------------------------------------------
# 0/1 Knapsack (dynamic programming)
# --------------------------------------------------------------------------
def knapsack_2d(weights, values, W):
    """Full DP table, O(nW) time and space. Returns (dp, chosen_indices, backtrack_path)."""
    n = len(weights)
    dp = [[0] * (W + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        wi, vi = weights[i - 1], values[i - 1]
        prev, cur = dp[i - 1], dp[i]
        for w in range(W + 1):
            cur[w] = prev[w]
            if wi <= w and prev[w - wi] + vi > cur[w]:
                cur[w] = prev[w - wi] + vi
    chosen, path = [], []
    w = W
    for i in range(n, 0, -1):
        took = dp[i][w] != dp[i - 1][w]
        path.append({"i": i, "w": w, "take": took})
        if took:
            chosen.append(i - 1)
            w -= weights[i - 1]
    chosen.reverse()
    return dp, chosen, path


def knapsack_1d(weights, values, W):
    """Space-optimised DP, O(W) memory (value only)."""
    dp = [0] * (W + 1)
    for wi, vi in zip(weights, values):
        for w in range(W, wi - 1, -1):
            c = dp[w - wi] + vi
            if c > dp[w]:
                dp[w] = c
    return dp[W]


# --------------------------------------------------------------------------
# Shortest paths
# --------------------------------------------------------------------------
def dijkstra(adj, src, frames=None):
    """Binary-heap Dijkstra, O((V+E) log V). Returns (dist, prev)."""
    dist = {src: 0.0}
    prev = {}
    pq = [(0.0, src)]
    done = set()
    order = []
    while pq:
        d, u = heapq.heappop(pq)
        if u in done:
            continue
        done.add(u)
        order.append(u)
        relax = []
        for v, w in adj[u]:
            if v in done:
                continue
            nd = d + w
            improved = nd < dist.get(v, INF)
            if improved:
                dist[v] = nd
                prev[v] = u
                heapq.heappush(pq, (nd, v))
            if frames is not None:
                relax.append({"v": v, "w": round(w, 2), "nd": round(nd, 2), "improved": improved})
        if frames is not None:
            frames.append({"u": u, "d": round(d, 2), "relax": relax,
                           "dist": {k: round(x, 2) for k, x in dist.items()},
                           "prev": dict(prev), "done": list(order)})
    return dist, prev


def dijkstra_naive(adj, src):
    """O(V^2) array-scan Dijkstra, used for the runtime comparison."""
    dist = {n: INF for n in adj}
    dist[src] = 0.0
    seen = set()
    for _ in range(len(adj)):
        u, best = None, INF
        for n, d in dist.items():
            if n not in seen and d < best:
                u, best = n, d
        if u is None:
            break
        seen.add(u)
        for v, w in adj[u]:
            if best + w < dist[v]:
                dist[v] = best + w
    return dist


def path_from_prev(prev, src, dst):
    path = [dst]
    while path[-1] != src:
        path.append(prev[path[-1]])
    path.reverse()
    return path


def all_pairs(adj, terminals):
    """Run Dijkstra once per terminal. Returns (D, PREV) dicts keyed by terminal."""
    D, PREV = {}, {}
    for t in terminals:
        dist, prev = dijkstra(adj, t)
        D[t] = {u: dist[u] for u in terminals}
        PREV[t] = prev
    return D, PREV


# --------------------------------------------------------------------------
# Travelling salesman
# --------------------------------------------------------------------------
def tour_length(route, D):
    return sum(D[a][b] for a, b in zip(route, route[1:]))


def nearest_neighbor(depot, stops, D, frames=None):
    """Greedy NN heuristic, O(k^2). Route starts and ends at the depot."""
    route = [depot]
    left = set(stops)
    cur = depot
    total = 0.0
    while left:
        cands = sorted(((D[cur][s], s) for s in left))
        d, nxt = cands[0]
        total += d
        if frames is not None:
            frames.append({"from": cur, "chosen": nxt, "dist": round(d, 2),
                           "total": round(total, 2), "route": route + [nxt],
                           "cands": [{"node": s, "dist": round(x, 2)} for x, s in cands]})
        route.append(nxt)
        left.remove(nxt)
        cur = nxt
    d = D[cur][depot]
    total += d
    route.append(depot)
    if frames is not None:
        frames.append({"from": cur, "chosen": depot, "dist": round(d, 2), "total": round(total, 2),
                       "route": list(route), "cands": [{"node": depot, "dist": round(d, 2)}]})
    return route, total


def two_opt(route, D):
    """2-opt local search on a closed tour (depot at both ends)."""
    best = list(route)
    improved = True
    while improved:
        improved = False
        for i in range(1, len(best) - 2):
            for j in range(i + 1, len(best) - 1):
                a, b, c, d = best[i - 1], best[i], best[j], best[j + 1]
                if D[a][c] + D[b][d] < D[a][b] + D[c][d] - 1e-9:
                    best[i:j + 1] = reversed(best[i:j + 1])
                    improved = True
    return best, tour_length(best, D)


def brute_force_tsp(depot, stops, D):
    """Exact optimum by enumeration, O(k!) - only for tiny k, used to measure the NN ratio."""
    best, best_len = None, INF
    for perm in itertools.permutations(stops):
        r = [depot, *perm, depot]
        L = tour_length(r, D)
        if L < best_len:
            best, best_len = r, L
    return best, best_len
