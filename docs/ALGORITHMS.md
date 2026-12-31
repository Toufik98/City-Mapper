# City-Mapper — Algorithm Documentation

## 1. Dijkstra's Algorithm (Optimized)

### Overview
Finds the shortest path from a single source to a destination in a weighted directed graph with **non-negative** edge weights.

### Original vs. Optimized Implementation

| Aspect | Original (`station_parser.cpp`) | New (`Dijkstra.cpp`) |
|--------|--------------------------------|---------------------|
| Priority queue | `std::vector` + `std::sort` per iteration | `std::priority_queue<pair, vector, greater>` (min-heap) |
| Visited check | Linear scan of `closed` vector: O(V) | `std::unordered_set`: O(1) |
| Open-list check | Linear scan: O(V) | Not needed — PQ handles stale entries |
| Distance storage | Implicit in `(id, cost)` pairs | `std::unordered_map<id, cost>`: O(1) |
| Path reconstruction | Reverse iteration of `closed` | Parent pointer chain: O(path_length) |
| **Total complexity** | **O(V² log V)** | **O((V+E) log V)** |

### Pseudocode
```
DIJKSTRA(graph, start, end):
    dist[start] = 0
    pq.push(0, start)
    
    while pq is not empty:
        (cost, u) = pq.pop_min()
        
        if u in visited: continue
        visited.add(u)
        
        if u == end: return reconstruct_path()
        
        for each (v, weight) in graph.neighbors(u):
            if v not in visited:
                new_cost = cost + weight
                if new_cost < dist[v]:
                    dist[v] = new_cost
                    parent[v] = u
                    pq.push(new_cost, v)
    
    return "no path found"
```

### Complexity
- **Time:** O((V + E) log V) where V = stations, E = connections
- **Space:** O(V) for dist, parent, visited maps
- **RATP dataset:** V = 759 platforms, E = 2,423 links. Over every pair of stations, both algorithms together: median 0.7 ms, 95th percentile 2.2 ms (server in a container on a laptop, four requests at a time)

---

## 2. A* Algorithm

### Overview
A* extends Dijkstra by adding a **heuristic function** h(n) that estimates the cost from node n to the goal. This guides the search toward the destination, reducing the number of nodes explored.

### Heuristic: Haversine Distance
For a transit network with geographic coordinates, we use the **Haversine formula** to compute the straight-line distance between a station and the destination:

$$d = 2R \cdot \arcsin\left(\sqrt{\sin^2\left(\frac{\Delta\phi}{2}\right) + \cos(\phi_1)\cos(\phi_2)\sin^2\left(\frac{\Delta\lambda}{2}\right)}\right)$$

Where:
- $R = 6{,}371{,}000$ m (Earth's radius)
- $\phi_1, \phi_2$ = latitudes in radians
- $\Delta\phi$ = latitude difference
- $\Delta\lambda$ = longitude difference

### Admissibility
The heuristic is **admissible** (never overestimates) because:
- We divide the straight-line distance by 80 km/h
- The fastest link in the data reaches 67.9 km/h in a straight line (Montparnasse-Bienvenue to Vavin, 30 s); a unit test checks every link
- Therefore: h(n) ≤ actual_cost(n, goal) ∀n

### Fallback Behavior
When stations lack geographic coordinates (lat/lng = 0), the heuristic returns 0 and A* degrades gracefully to standard Dijkstra.

### Complexity
- **Time:** O((V + E) log V) worst case — same as Dijkstra, but typically explores **fewer nodes**
- **Space:** O(V)
- **Measured gain:** over the 90,902 ordered pairs of stations, A* explores 18.8% fewer platforms than Dijkstra (median; 7.4% for the first decile, 31.1% for the ninth). It never explores more, and saves nothing on 1,009 pairs. `GET /api/route/exploration` shows both searches

---

## 3. From platforms to a journey

A station has one platform per line and direction. The type of a link comes from the names and lines at both ends:

| Names | Lines | Type | Links |
|-------|-------|------|-------|
| different | same | `RIDE` | 731 |
| same | different | `TRANSFER` | 892 |
| same | same | `REVERSAL` | 752 |
| different | different | `WALK` | 48 |

- **Reversals.** The two platforms of a line are linked at no cost, so a shortest path often crosses the opposite platform on its way to another line. The route only reports a `REVERSAL` when the trains before and after are on the same line, and a `TRANSFER` otherwise. 1,176 of the 90,902 ordered pairs of stations need one, at the forks (La Fourche, Maison Blanche) and around the one-way loops of lines 7bis and 10.
- **Pré-Saint-Gervais (7bis).** The trip from Place des Fêtes to Danube is reported as a `REVERSAL` there. The data gives 0 s and does not say whether travellers can stay on board.
- **Direction.** The rides are followed from the stop reached to the end of the line. Before a fork, every branch still ahead is listed.
- **Line 4.** The source file attaches four 30-second rides to the platforms of the opposite direction: Simplon to Porte de Clignancourt, Simplon to Marcadet-Poissonniers, Denfert-Rochereau to Mouton-Duvernet and Montparnasse-Bienvenue to Vavin. They are moved to the right platforms on loading, where they replace a slower ride: hence 2,423 links from 2,427 lines. No travel time changes.
- **Doubtful times on line 4.** Those four rides last 30 s, while the same trips are listed at 93 to 109 s in the other direction's rows. The 30 s are therefore probably wrong at the source. The shortest value is kept, not corrected. With the longer ones, 2,543 of the 90,902 ordered pairs of stations (2.8%) would take longer: 68 s more in the median case, 199 s at most (Simplon to Porte d'Orléans).

---

## 4. LRU Cache

### Purpose
Caches computed route results to avoid redundant pathfinding computations. Keyed by (start_id, end_id, algorithm).

### Implementation
- **Data structure:** Doubly-linked list + hash map
- **Get:** O(1) — hash lookup + move to front
- **Put:** O(1) — insert at front, evict from back if at capacity
- **Thread safety:** `std::shared_mutex` (concurrent reads, exclusive writes)

### Eviction Policy
Least Recently Used (LRU) — when the cache is full, the entry that hasn't been accessed for the longest time is evicted.
