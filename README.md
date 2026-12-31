# City-Mapper 🗺️

**Paris Metro route planner** — models the RATP transit network as a weighted directed graph and computes optimal paths using Dijkstra's algorithm and A*.

## Architecture

| Layer | Technology | Description |
|-------|-----------|-------------|
| **Frontend** | Angular 21 + Material 3 + Leaflet | Interactive map with route visualization |
| **Backend** | C++20 + Drogon | REST API with optimized pathfinding engine |
| **Data** | RATP CSV/GTFS | 302 stations (759 platforms, one per line and direction), 2,427 links. Theoretical travel times, no timetable |
| **Infra** | Docker + Traefik | Containerized deployment with reverse proxy |

## Prerequisites

| Tool | Version | Notes |
|------|---------|-------|
| C++20 compiler | GCC 13+ / Clang 16+ / Apple Clang 15+ | |
| CMake | ≥ 3.20 | |
| Conan | ≥ 2.0 | `pip install conan` |
| Node.js | 20.19+, 22.12+ or 24+ | Required by Angular 21 |
| Python | 3 | Runs the HTTP contract test |
| Angular CLI | 21 | `npm install -g @angular/cli` |
| Docker *(optional)* | ≥ 24 | Only for containerized deployment |

## Quick Start

### Backend (C++ API)

```bash
# 1. Install dependencies via Conan
cd backend
conan install . --output-folder=build --build=missing \
    -s build_type=Release -s compiler.cppstd=20

# 2. Build with CMake
cd build
cmake .. -DCMAKE_BUILD_TYPE=Release -DCMAKE_TOOLCHAIN_FILE=conan_toolchain.cmake
cmake --build . --parallel

# 3. Run the server (works from any directory!)
./city_mapper_server
```

The server **auto-detects data file locations** — you can run the binary from `backend/build/`, the project root, or anywhere else. It resolves paths automatically.

The API server starts on **http://localhost:8080**.

### Frontend (Angular)

```bash
cd frontend
npm install
npm start
```

The frontend dev server starts on **http://localhost:4200** and proxies API calls to `localhost:8080`.

### Docker (Full Stack)

```bash
docker compose up --build
```

| Service | URL |
|---------|-----|
| Frontend | http://citymapper.localhost |
| Backend API | http://api.citymapper.localhost |
| Traefik Dashboard | http://localhost:8090 |

## Configuration

The backend reads configuration from **environment variables**. When no env vars are set, it auto-resolves paths from the compiled binary's location.

| Variable | Default | Description |
|----------|---------|-------------|
| `DATA_PATH` | *auto-resolved* `data/` | Directory containing station & connection CSVs |
| `STATIONS_FILE` | `s.csv` | Stations CSV filename |
| `CONNECTIONS_FILE` | `c.csv` | Connections CSV filename |
| `GTFS_PATH` | *auto-resolved* `data/IDFM-gtfs/` | Directory containing GTFS data |
| `GTFS_STOPS_FILE` | `stops.txt` | GTFS stops filename |
| `HOST` | `0.0.0.0` | Server bind address |
| `PORT` | `8080` | Server listen port |
| `CACHE_SIZE` | `10000` | Route cache capacity (LRU) |
| `THREAD_COUNT` | `4` | Drogon I/O thread count |

**Path resolution order** (when `DATA_PATH` / `GTFS_PATH` are not set):

1. Compile-time project root (embedded by CMake at build time)
2. Walk up from executable location to find `data/csv/s.csv`
3. Walk up from current working directory (last resort)

Example — override via env vars:
```bash
DATA_PATH=/custom/data GTFS_PATH=/custom/gtfs ./city_mapper_server
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/health` | Service health + graph stats |
| `GET` | `/api/stations` | List all platforms |
| `GET` | `/api/stations/{id}` | Get a station from any of its platforms |
| `GET` | `/api/stations/search?q=chatelet` | Search stations by name |
| `POST` | `/api/route` | Compute shortest route |
| `GET` | `/api/route/exploration?from_id=1629&to_id=1648` | Platforms explored by Dijkstra, then by A* |

### Example: Compute Route

```bash
curl -X POST http://localhost:8080/api/route \
  -H "Content-Type: application/json" \
  -d '{"from_id": 1642, "to_id": 1648, "algorithm": "a_star"}'
```

## Algorithms

| Algorithm | Complexity | Use Case |
|-----------|-----------|----------|
| **Dijkstra** | O((V+E) log V) | Guaranteed shortest path |
| **A*** | O((V+E) log V) | Same route, 19% fewer platforms explored (median over every pair of stations) |

Both use `std::priority_queue` (min-heap).

## Limits

- Travel times are theoretical: no timetable, no waiting time, no live traffic.
- Four line 4 rides last 30 s in the source file, while the same trips are also listed at 93 to 109 s. The short value is probably wrong but is kept as is: 2.8% of the pairs of stations may be shown as too fast, by 199 s at most. See [Algorithm Details](docs/ALGORITHMS.md).

## Project Structure

```
City-Mapper/
├── backend/                    # C++20 Drogon REST API
│   ├── src/
│   │   ├── core/
│   │   │   ├── algorithms/     # Dijkstra, A* (Strategy pattern)
│   │   │   ├── cache/          # Thread-safe LRU cache
│   │   │   ├── graph/          # Station, Connection, Graph models
│   │   │   └── utils/          # Haversine, TimeFormatter, StringUtils
│   │   ├── data/
│   │   │   ├── parsers/        # CSV & GTFS parsers (Strategy pattern)
│   │   │   └── loaders/        # GraphLoader orchestrator
│   │   ├── api/
│   │   │   ├── controllers/    # Health, Station, Route endpoints
│   │   │   └── middleware/     # CORS filter
│   │   └── config/             # Environment-based configuration
│   └── tests/                  # Google Test unit tests
├── frontend/                   # Angular 21 + Material 3 + Leaflet
├── data/                       # RATP data files
│   ├── csv/                    # s.csv (stations), c.csv (connections)
│   └── IDFM-gtfs/             # GTFS stops for geo-coordinates
├── docs/                       # Architecture, API, Algorithm docs
└── docker-compose.yml          # Full-stack orchestration
```

## Running Tests

```bash
cd backend/build
ctest --output-on-failure
```

`ApiContract` starts the real server and checks its HTTP answers. `ALL_PAIRS=1` compares A* with Dijkstra on every pair of stations instead of one departure in ten.

## Documentation

- [Architecture Overview](docs/ARCHITECTURE.md)
- [API Reference](docs/API_SCHEMA.md)
- [Algorithm Details](docs/ALGORITHMS.md)