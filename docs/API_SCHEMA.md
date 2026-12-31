# City-Mapper REST API

## Base URL

- **Development**: `http://localhost:8080`
- **Docker**: `http://api.citymapper.localhost`

## Endpoints

### Health Check

```http
GET /health
```

**Response** `200 OK`:
```json
{
  "status": "ok",
  "service": "city-mapper-api",
  "version": "1.0.0",
  "graph": {
    "stations": 759,
    "connections": 2423
  },
  "cache": {
    "size": 42,
    "capacity": 10000,
    "hit_ratio": 0.85,
    "hits": 340,
    "misses": 60
  }
}
```

---

### List All Platforms

A station has one platform per line and direction; this list has one entry per platform.

```http
GET /api/stations
```

**Response** `200 OK`:
```json
{
  "count": 759,
  "stations": [
    {
      "id": 1642,
      "name": "Saint-Paul (Le Marais)",
      "line_id": "1",
      "line_name": "(CHATEAU DE VINCENNES <-> LA DEFENSE) - Aller",
      "address": "Rivoli (terre plein face au 10 rue de) - 75104",
      "latitude": 48.8553,
      "longitude": 2.3613
    }
  ]
}
```

---

### Get Station by ID

```http
GET /api/stations/{id}
```

`{id}` can be any platform of the station. The answer describes the platform with the smallest ID, which identifies the station, and lists every line.

**Response** `200 OK` for `/api/stations/2469`:
```json
{
  "id": 1722,
  "name": "Saint-Lazare",
  "line_id": "3",
  "line_name": "(GALLIENI <-> PONT DE LEVALLOIS - BECON) - Aller",
  "lines": ["12", "13", "14", "3"],
  "address": "Rue de l' Arcade - 75108",
  "latitude": 48.875421,
  "longitude": 2.325476
}
```

**Response** `404 Not Found`:
```json
{
  "error": "Station not found",
  "id": 99999
}
```

---

### Search Stations

```http
GET /api/stations/search?q={query}&limit={limit}
```

| Parameter | Type   | Required | Default | Description                     |
|-----------|--------|----------|---------|---------------------------------|
| `q`       | string | yes      | —       | Search query; case, accents and punctuation are ignored, `st` means `saint` |
| `limit`   | int    | no       | 10      | Max results (1–100)             |

If no name contains the query, its words are looked for in the same order, each as the beginning of a word, without `de`, `du`, `des`, `la`, `le`, `les`, `l'` and `d'`: `porte clignancourt` finds Porte de Clignancourt.

One result per station. Its `id` is always the smallest of its platforms.

**Response** `200 OK`:
```json
{
  "query": "chatelet",
  "count": 1,
  "stations": [
    {
      "id": 1964,
      "name": "Châtelet",
      "line_id": "4",
      "lines": ["1", "11", "14", "4", "7"],
      ...
    }
  ]
}
```

---

### Compute Route

```http
POST /api/route
Content-Type: application/json
```

`from_id` and `to_id` can be any platform of a station. The route is computed between whole stations: it leaves from the best platform and arrives at the closest one, so the IDs in the first and last segments may differ from the request.

**Request Body**:
```json
{
  "from_id": 2009,
  "to_id": 1888,
  "algorithm": "a_star"
}
```

| Field       | Type   | Required | Default   | Description                        |
|-------------|--------|----------|-----------|------------------------------------|
| `from_id`   | uint64 | yes      | —         | Departure station ID               |
| `to_id`     | uint64 | yes      | —         | Arrival station ID                 |
| `algorithm` | string | no       | `a_star`  | `dijkstra` or `a_star`             |

**Response** `200 OK` (Brochant to Guy-Môquet, stations shortened after the first one):
```json
{
  "found": true,
  "cached": false,
  "algorithm": "A*",
  "total_duration_seconds": 263,
  "total_duration_display": "4min 23s",
  "total_duration_compact": "4 min",
  "total_transfers": 0,
  "total_reversals": 1,
  "total_stations": 4,
  "computation_time_ms": 0.04,
  "segments": [
    {
      "from_station": {
        "id": 2165,
        "name": "Brochant",
        "line_id": "13",
        "latitude": 48.890587,
        "longitude": 2.320175
      },
      "to_station": {"id": 2536, "name": "La Fourche", ...},
      "duration_seconds": 118,
      "duration_display": "1min 58s",
      "type": "RIDE",
      "line_id": "13",
      "line_name": "(CHATILLON - MONTROUGE <-> ST-DENIS-UNIVERSITE/LES COURTILLES) - Retour",
      "direction": ["Châtillon Montrouge"]
    },
    {
      "from_station": {"id": 2536, "name": "La Fourche", ...},
      "to_station": {"id": 1656, "name": "La Fourche", ...},
      "duration_seconds": 0,
      "duration_display": "0s",
      "type": "REVERSAL",
      "line_id": "13",
      "line_name": "(CHATILLON - MONTROUGE <-> ST-DENIS-UNIVERSITE/LES COURTILLES) - Retour"
    },
    {
      "from_station": {"id": 1656, "name": "La Fourche", ...},
      "to_station": {"id": 1888, "name": "Guy-Môquet", ...},
      "duration_seconds": 145,
      "duration_display": "2min 25s",
      "type": "RIDE",
      "line_id": "13",
      "line_name": "(CHATILLON - MONTROUGE <-> ST-DENIS-UNIVERSITE/LES COURTILLES) - Aller",
      "direction": ["Saint-Denis-Université"]
    }
  ],
  "raw_path": [
    {"station_id": 2165, "cumulative_seconds": 0},
    {"station_id": 2536, "cumulative_seconds": 118},
    {"station_id": 1656, "cumulative_seconds": 118},
    {"station_id": 1888, "cumulative_seconds": 263}
  ]
}
```

There is one segment per link between two platforms, and each one starts where the previous one ends.

| `type`     | Meaning                                                     | `line_id`, `line_name` | `direction` |
|------------|-------------------------------------------------------------|------------------------|-------------|
| `RIDE`     | One stop by train                                           | line taken             | yes         |
| `TRANSFER` | Between two platforms of a station, on the way to another line or to a walk | platform left | no  |
| `REVERSAL` | Change of train on the same line, in the other direction    | that line              | no          |
| `WALK`     | On foot to another station                                  | absent                 | no          |

- `direction` lists, in alphabetical order, the termini that can still be reached after the stop: both branches of line 7 or 13 before the fork, only one after it.
- `total_transfers` counts the changes of line between two trains taken. Walking to the first train is not one.
- `total_reversals` counts the `REVERSAL` segments. They last 0 s because the data gives no time for them. At Pré-Saint-Gervais (7bis), the data does not say whether travellers can stay on board.
- `total_stations` counts platforms, not stations.

**Response** `404 Not Found` (no route):
```json
{
  "found": false,
  "algorithm": "A*",
  "error": "No route found between the specified stations"
}
```

**Response** `400 Bad Request`:
```json
{
  "error": "Missing required fields: from_id, to_id"
}
```

---

### Compare the Algorithms

```http
GET /api/route/exploration?from_id={id}&to_id={id}
```

Runs Dijkstra, then A*, on the same trip as `/api/route` and returns the platforms in the order each search closed them. Any platform ID is accepted. The server keeps nothing; the answer can be cached for an hour (`Cache-Control: public, max-age=3600`).

**Response** `200 OK` (Brochant to Guy-Môquet, first run shortened):
```json
{
  "found": true,
  "total_duration_seconds": 263,
  "network": {"platforms": 759, "stations": 302},
  "runs": [
    {
      "algorithm": "Dijkstra",
      "platforms_explored": 9,
      "stations_explored": 5,
      "visited": [[2009, 0, 0], [2165, 0, 0], [2536, 2165, 118], ...]
    },
    {
      "algorithm": "A*",
      "platforms_explored": 7,
      "stations_explored": 4,
      "visited": [
        [2009, 0, 0], [2165, 0, 0], [2536, 2165, 118], [1656, 2536, 118],
        [1741, 2009, 128], [2419, 1741, 128], [1888, 1656, 263]
      ]
    }
  ]
}
```

Each entry of `visited` is `[platform ID, platform it was reached from, time in seconds]`. The second value is 0 for the platforms of the departure station. The last entry is always a platform of the arrival station.

**Response** `400 Bad Request` if an ID is missing or is not a number, `404 Not Found` if a station is unknown:
```json
{
  "error": "Departure station not found"
}
```

---

## Error Codes

| HTTP Status | Meaning                                    |
|-------------|-------------------------------------------|
| `200`       | Success                                    |
| `400`       | Bad request (missing/invalid parameters)   |
| `404`       | Resource not found (station or route)      |
| `503`       | Service unavailable (graph not loaded)     |
