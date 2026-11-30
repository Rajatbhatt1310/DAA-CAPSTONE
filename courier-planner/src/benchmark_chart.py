"""Save the runtime charts as docs/runtime_chart.png (needs matplotlib)."""
import os

from .benchmark import run_benchmark

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "docs", "runtime_chart.png")


def main():
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    b = run_benchmark()
    xs, S = b["sizes"], b["series"]
    groups = [("Major pipeline steps", ["merge_sort", "knapsack_2d", "dijkstra_heap", "distance_matrix", "nn_tsp"]),
              ("Sorting", ["merge_sort", "bubble_sort", "builtin_sort"]),
              ("Knapsack", ["knapsack_2d", "knapsack_1d"]),
              ("Dijkstra", ["dijkstra_heap", "dijkstra_naive"])]
    plt.style.use("dark_background")
    fig, axes = plt.subplots(2, 2, figsize=(12, 8))
    for ax, (title, keys) in zip(axes.flat, groups):
        for k in keys:
            ax.plot(xs, S[k], marker="o", label=k)
        ax.set(title=title, xscale="log", yscale="log", xlabel="parcels (n)", ylabel="ms")
        ax.grid(alpha=.2)
        ax.legend(fontsize=8)
    fig.tight_layout()
    fig.savefig(OUT, dpi=140)
    print("saved", OUT)


if __name__ == "__main__":
    main()
