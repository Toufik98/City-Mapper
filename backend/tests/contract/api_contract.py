"""HTTP contract of the API, checked on the real server and network.

Usage: api_contract.py <server binary> <data directory>
"""
import http.client
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.parse

SERVER, DATA = sys.argv[1], sys.argv[2]
PORT = 0


def call(method, path, body=None):
    connection = http.client.HTTPConnection("127.0.0.1", PORT, timeout=10)
    try:
        connection.request(method, path, json.dumps(body) if body is not None else None,
                           {"Content-Type": "application/json"})
        response = connection.getresponse()
        return response.status, dict(response.getheaders()), json.loads(response.read())
    finally:
        connection.close()


def get(path):
    return call("GET", path)


def route(from_id, to_id, algorithm="a_star"):
    status, _, body = call("POST", "/api/route",
                           {"from_id": from_id, "to_id": to_id, "algorithm": algorithm})
    assert status == 200, body
    return body


class Contract(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.platforms = {}
        for station in get("/api/stations")[2]["stations"]:
            cls.platforms.setdefault(station["name"], []).append(station["id"])
        cls.id = {name: min(ids) for name, ids in cls.platforms.items()}

    def test_network_size(self):
        graph = get("/health")[2]["graph"]
        self.assertEqual(graph, {"stations": 759, "connections": 2423})
        self.assertEqual(len(self.id), 302)

    def test_walk_has_no_line(self):
        body = route(self.id["Saint-Augustin"], self.id["Saint-Lazare"])
        self.assertEqual(body["total_duration_seconds"], 140)
        self.assertEqual((body["total_transfers"], body["total_reversals"]), (0, 0))
        (walk,) = body["segments"]
        self.assertEqual(walk["type"], "WALK")
        for key in ("line_id", "line_name", "direction"):
            self.assertNotIn(key, walk)

    def test_reversal_and_direction(self):
        for algorithm in ("dijkstra", "a_star"):
            body = route(self.id["Brochant"], self.id["Guy-Môquet"], algorithm)
            self.assertEqual(body["total_duration_seconds"], 263)
            self.assertEqual((body["total_transfers"], body["total_reversals"]), (0, 1))
            first, change, last = body["segments"]
            self.assertEqual([s["type"] for s in body["segments"]], ["RIDE", "REVERSAL", "RIDE"])
            self.assertEqual(first["direction"], ["Châtillon Montrouge"])
            self.assertEqual((change["line_id"], change["duration_seconds"]), ("13", 0))
            self.assertNotIn("direction", change)
            self.assertEqual(last["direction"], ["Saint-Denis-Université"])

    def test_cached_route_is_the_same(self):
        ids = self.id["Nation"], self.id["Brochant"]
        first, second = route(*ids), route(*ids)
        self.assertTrue(second["cached"])
        self.assertEqual(first["segments"], second["segments"])
        self.assertEqual(first["total_reversals"], second["total_reversals"])

    def test_search_returns_the_smallest_id(self):
        for name, smallest in self.id.items():
            found = get("/api/stations/search?limit=100&q=" + urllib.parse.quote(name))[2]["stations"]
            self.assertEqual([s["id"] for s in found if s["name"] == name], [smallest], name)

    def test_search_by_words(self):
        for query, names in (("porte clignancourt", ["Porte de Clignancourt"]),
                             ("GARE LYON", ["Gare de Lyon"]), ("chatelet halles", [])):
            status, _, body = get("/api/stations/search?q=" + urllib.parse.quote(query))
            self.assertEqual((status, body["count"]), (200, len(names)), query)
            self.assertEqual([s["name"] for s in body["stations"]], names)

    def test_every_platform_leads_to_its_station(self):
        lines = {}
        for station in get("/api/stations")[2]["stations"]:
            lines.setdefault(station["name"], set()).add(station["line_id"])
        for name, ids in self.platforms.items():
            for platform in ids:
                status, _, body = get(f"/api/stations/{platform}")
                self.assertEqual((status, body["id"], body["name"]), (200, self.id[name], name))
                self.assertEqual(body["lines"], sorted(lines[name]))
        self.assertEqual(get("/api/stations/99999999")[0], 404)

    def test_map_has_no_walk(self):
        connections = get("/api/connections")[2]
        self.assertEqual(connections["count"], 731)
        self.assertEqual(len(connections["connections"]), 731)

    def explore(self, from_id, to_id):
        return get(f"/api/route/exploration?from_id={from_id}&to_id={to_id}")

    def test_exploration(self):
        before = get("/health")[2]["cache"]
        start, end = max(self.platforms["Nation"]), max(self.platforms["Brochant"])
        status, headers, body = self.explore(start, end)
        self.assertEqual(status, 200)
        headers = {key.lower(): value for key, value in headers.items()}
        self.assertEqual(headers["cache-control"], "public, max-age=3600")
        self.assertEqual(headers["access-control-allow-origin"], "*")
        self.assertEqual(sorted(body), ["found", "network", "runs", "total_duration_seconds"])
        self.assertIs(body["found"], True)
        self.assertEqual(body["network"], {"platforms": 759, "stations": 302})
        self.assertEqual([r["algorithm"] for r in body["runs"]], ["Dijkstra", "A*"])
        self.assertEqual(body["total_duration_seconds"], route(start, end)["total_duration_seconds"])

        name = {i: n for n, ids in self.platforms.items() for i in ids}
        for run in body["runs"]:
            visited = run["visited"]
            self.assertEqual(run["platforms_explored"], len(visited))
            self.assertEqual(run["stations_explored"], len({name[v[0]] for v in visited}))
            cost = {}
            for platform, parent, seconds in visited:
                self.assertNotIn(platform, cost)
                if parent == 0:
                    self.assertEqual((name[platform], seconds), ("Nation", 0))
                else:
                    self.assertLessEqual(cost[parent], seconds)  # The parent was closed before.
                cost[platform] = seconds
            self.assertEqual(name[visited[-1][0]], "Brochant")
            self.assertEqual(visited[-1][2], body["total_duration_seconds"])
        dijkstra, a_star = body["runs"]
        self.assertLessEqual(a_star["platforms_explored"], dijkstra["platforms_explored"])
        self.assertEqual(self.explore(start, end)[2], body)
        after = get("/health")[2]["cache"]
        self.assertLessEqual(after["size"], before["size"] + 1)  # Only the /api/route call above.

    def test_exploration_of_one_station(self):
        nation = self.id["Nation"]
        body = self.explore(nation, max(self.platforms["Nation"]))[2]
        self.assertEqual((body["found"], body["total_duration_seconds"]), (True, 0))
        self.assertEqual([r["visited"] for r in body["runs"]], [[[nation, 0, 0]]] * 2)

    def test_exploration_errors(self):
        nation = self.id["Nation"]
        for query in ("", f"?from_id={nation}", f"?to_id={nation}", f"?from_id=abc&to_id={nation}",
                      f"?from_id=-1&to_id={nation}", f"?from_id={nation}x&to_id={nation}",
                      f"?from_id=99999999999999999999999&to_id={nation}"):
            status, headers, body = get("/api/route/exploration" + query)
            self.assertEqual((status, "error" in body), (400, True), query)
            self.assertNotIn("max-age", str(headers))
        for ids in ((99999999, nation), (nation, 99999999), (0, nation)):
            status, headers, body = self.explore(*ids)
            self.assertEqual((status, "error" in body), (404, True), ids)
            self.assertNotIn("max-age", str(headers))


if __name__ == "__main__":
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        PORT = probe.getsockname()[1]
    with tempfile.TemporaryDirectory() as directory:
        os.mkdir(os.path.join(directory, "logs"))
        environment = dict(os.environ, HOST="127.0.0.1", PORT=str(PORT), DATA_PATH=DATA,
                           GTFS_PATH=os.path.join(DATA, "IDFM-gtfs"), THREAD_COUNT="2")
        server = subprocess.Popen([os.path.abspath(SERVER)], cwd=directory, env=environment,
                                  stdout=subprocess.DEVNULL)
        try:
            for _ in range(100):
                try:
                    get("/health")
                    break
                except OSError:
                    if server.poll() is not None:
                        sys.exit(f"server stopped with code {server.returncode}")
                    time.sleep(0.1)
            unittest.main(argv=sys.argv[:1])
        finally:
            server.terminate()
            server.wait()
