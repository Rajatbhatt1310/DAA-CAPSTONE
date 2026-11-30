"""Integrated pipeline: Sort -> Knapsack -> Dijkstra -> Nearest-Neighbour TSP.

Returns a JSON-friendly dict containing every intermediate frame so the website
can show each phase step by step.
"""
import os
import time

from .algorithms import (merge_sort, knapsack_2d, dijkstra, all_pairs, nearest_neighbor,
                         two_opt, brute_force_tsp, path_from_prev, tour_length)
from .models import CourierGraph, DEPOT, load_parcels, parcel_key, random_parcels

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
BRUTE_FORCE_LIMIT = 8


def load_sample_graph():
    return CourierGraph.from_csv(os.path.join(DATA, "sample_nodes.csv"),
                                 os.path.join(DATA, "sample_edges.csv"))


def get_dataset(kind, n=12, seed=7):
    graph = load_sample_graph()
    if kind == "random":
        dests = [k for k in graph.nodes if k != DEPOT]
        parcels = random_parcels(n, seed, dests)
    else:
        parcels = load_parcels(os.path.join(DATA, "sample_parcels.csv"))
    return parcels, graph


def _ms(t0):
    return round((time.perf_counter() - t0) * 1000, 3)


def _legs(route, D, PREV):
    legs = []
    for a, b in zip(route, route[1:]):
        legs.append({"from": a, "to": b, "dist": round(D[a][b], 2),
                     "path": path_from_prev(PREV[a], a, b)})
    return legs


def _route_info(route, D, PREV):
    return {"route": route, "total": round(tour_length(route, D), 2), "legs": _legs(route, D, PREV)}


def run_pipeline(parcels, graph, capacity):
    timings = {}

    # ---- Phase 2a: sort (timed without frame recording, then replayed with frames)
    t = time.perf_counter()
    merge_sort(parcels, key=parcel_key)
    timings["merge_sort"] = _ms(t)
    sort_frames = [{"type": "init", "arr": [p.id for p in parcels], "comparisons": 0}]
    ordered, comparisons = merge_sort(parcels, key=parcel_key, frames=sort_frames, label=lambda p: p.id)

    # ---- Phase 2b: 0/1 knapsack
    weights = [p.weight for p in ordered]
    values = [p.value for p in ordered]
    t = time.perf_counter()
    dp, chosen, bt_path = knapsack_2d(weights, values, capacity)
    timings["knapsack_dp"] = _ms(t)
    selected = [ordered[i] for i in chosen]
    skipped = [p for i, p in enumerate(ordered) if i not in set(chosen)]

    # ---- Phase 3a: Dijkstra from the depot (frames for visualisation)
    d_frames = []
    t = time.perf_counter()
    dijkstra(graph.adj, DEPOT)
    timings["dijkstra_single"] = _ms(t)
    d_dist, d_prev = dijkstra(graph.adj, DEPOT, frames=d_frames)

    stops = []
    for p in selected:
        if p.dest not in stops and p.dest != DEPOT:
            stops.append(p.dest)
    terminals = [DEPOT] + stops

    t = time.perf_counter()
    D, PREV = all_pairs(graph.adj, terminals)
    timings["distance_matrix"] = _ms(t)

    # ---- Phase 3b: nearest neighbour TSP
    nn_frames = []
    t = time.perf_counter()
    nearest_neighbor(DEPOT, stops, D)
    timings["nn_tsp"] = _ms(t)
    nn_route, _ = nearest_neighbor(DEPOT, stops, D, frames=nn_frames)

    t = time.perf_counter()
    opt2_route, _ = two_opt(nn_route, D)
    timings["two_opt"] = _ms(t)

    routes = {"nn": _route_info(nn_route, D, PREV), "two_opt": _route_info(opt2_route, D, PREV),
              "optimal": None}
    if 0 < len(stops) <= BRUTE_FORCE_LIMIT:
        t = time.perf_counter()
        best, _ = brute_force_tsp(DEPOT, stops, D)
        timings["brute_force"] = _ms(t)
        routes["optimal"] = _route_info(best, D, PREV)
    ratio = None
    if routes["optimal"] and routes["optimal"]["total"] > 0:
        ratio = round(routes["nn"]["total"] / routes["optimal"]["total"], 3)

    stop_parcels = {s: [p.id for p in selected if p.dest == s] for s in stops}
    return {
        "capacity": capacity,
        "parcels": [p.to_dict() for p in parcels],
        "sort": {"frames": sort_frames, "order": [p.id for p in ordered], "comparisons": comparisons},
        "knapsack": {
            "order": [p.id for p in ordered], "weights": weights, "values": values,
            "table": dp, "chosen": chosen, "path": bt_path,
            "best_value": dp[len(ordered)][capacity],
            "weight_used": sum(p.weight for p in selected),
            "selected": [p.id for p in selected], "skipped": [p.id for p in skipped],
            "total_value_all": sum(values), "total_weight_all": sum(weights),
        },
        "stops": stops, "stop_parcels": stop_parcels,
        "dijkstra": {"frames": d_frames, "dist": {k: round(v, 2) for k, v in d_dist.items()},
                     "source": DEPOT},
        "tsp": {"nn_frames": nn_frames, "routes": routes, "approx_ratio": ratio,
                "brute_force_limit": BRUTE_FORCE_LIMIT},
        "timings_ms": timings,
    }
