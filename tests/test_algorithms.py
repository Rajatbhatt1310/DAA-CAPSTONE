import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from src.pipeline import get_dataset, run_pipeline  # noqa: E402
from src.verify import run_checks  # noqa: E402


class TestAlgorithms(unittest.TestCase):
    def test_all_checks_pass(self):
        for c in run_checks():
            self.assertTrue(c["passed"], c["name"])

    def test_pipeline_sample(self):
        parcels, graph = get_dataset("sample")
        r = run_pipeline(parcels, graph, 40)
        self.assertEqual(r["knapsack"]["best_value"], 5600)
        self.assertLessEqual(r["knapsack"]["weight_used"], 40)
        self.assertEqual(r["sort"]["order"][0], "P01")
        nn, opt = r["tsp"]["routes"]["nn"], r["tsp"]["routes"]["optimal"]
        self.assertGreaterEqual(nn["total"], opt["total"])
        self.assertEqual(nn["route"][0], "DEPOT")
        self.assertEqual(nn["route"][-1], "DEPOT")

    def test_random_and_tiny_capacity(self):
        parcels, graph = get_dataset("random", 20, 3)
        for cap in (5, 60, 150):
            r = run_pipeline(parcels, graph, cap)
            self.assertLessEqual(r["knapsack"]["weight_used"], cap)


if __name__ == "__main__":
    unittest.main()
