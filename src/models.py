"""Phase 1 - Problem design: data models for parcels and the road graph."""
import csv
import random
from dataclasses import dataclass, asdict

DEPOT = "DEPOT"


@dataclass(frozen=True)
class Parcel:
    """A single parcel to be delivered.

    weight   : integer kg (knapsack weight)
    value    : business value in rupees (knapsack value)
    priority : 1 (low) .. 5 (critical)
    deadline : hours from dispatch
    """
    id: str
    dest: str
    weight: int
    value: int
    priority: int
    deadline: float

    def to_dict(self):
        return asdict(self)


def parcel_key(p: Parcel):
    """Sort order: earliest deadline first, then highest priority, then id."""
    return (p.deadline, -p.priority, p.id)


class CourierGraph:
    """Weighted, undirected road graph stored as an adjacency list."""

    def __init__(self):
        self.nodes = {}   # id -> {"name", "x", "y"}
        self.adj = {}     # id -> [(neighbour, km)]
        self.edges = []   # [(u, v, km)]

    def add_node(self, nid, name, x, y):
        self.nodes[nid] = {"name": name, "x": float(x), "y": float(y)}
        self.adj.setdefault(nid, [])

    def add_edge(self, u, v, w):
        w = float(w)
        self.adj.setdefault(u, []).append((v, w))
        self.adj.setdefault(v, []).append((u, w))
        self.edges.append((u, v, w))

    @classmethod
    def from_csv(cls, nodes_path, edges_path):
        g = cls()
        with open(nodes_path, newline="") as f:
            for r in csv.DictReader(f):
                g.add_node(r["id"], r["name"], r["x"], r["y"])
        with open(edges_path, newline="") as f:
            for r in csv.DictReader(f):
                g.add_edge(r["u"], r["v"], r["distance_km"])
        return g

    def to_dict(self):
        return {
            "nodes": [{"id": k, **v} for k, v in self.nodes.items()],
            "edges": [{"u": u, "v": v, "w": w} for u, v, w in self.edges],
        }


def load_parcels(path):
    out = []
    with open(path, newline="") as f:
        for r in csv.DictReader(f):
            out.append(Parcel(r["id"], r["dest"], int(r["weight_kg"]), int(r["value"]),
                              int(r["priority"]), float(r["deadline_h"])))
    return out


def random_parcels(n, seed, destinations):
    """Reproducible random parcels for the given destination node ids."""
    rng = random.Random(seed)
    out = []
    for i in range(1, n + 1):
        pr = rng.randint(1, 5)
        out.append(Parcel(
            id=f"P{i:02d}",
            dest=rng.choice(destinations),
            weight=rng.randint(2, 14),
            value=50 * rng.randint(4, 30) + 100 * pr,
            priority=pr,
            deadline=float(rng.randint(1, 12)),
        ))
    return out
