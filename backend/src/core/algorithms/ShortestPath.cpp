/// @file ShortestPath.cpp
/// @brief Best-first search shared by Dijkstra and A*.

#include "ShortestPath.hpp"

#include <algorithm>
#include <functional>
#include <optional>
#include <queue>
#include <unordered_map>
#include <unordered_set>
#include <utility>

namespace city_mapper {

namespace {

/// @brief Fills segments, changes and cumulative costs from the ordered platform ids.
/// @details Crossing to the opposite platform means changing trains only between two rides on
/// the same line. On the way to another line it is a mere step of the transfer.
void describe_path(const Graph& graph, const std::vector<uint64_t>& path,
                   const std::unordered_map<uint64_t, uint64_t>& cost, RouteResult& result) {
    result.total_stations = static_cast<uint32_t>(path.size());
    result.raw_path.reserve(path.size());
    for (uint64_t id : path) {
        result.raw_path.emplace_back(id, cost.at(id));
    }

    std::string train_line;  // Line of the last train taken
    std::optional<size_t> crossing;  // Segment to the opposite platform since that train
    for (size_t i = 0; i + 1 < path.size(); ++i) {
        const auto from = graph.get_station(path[i]);
        const auto to = graph.get_station(path[i + 1]);
        if (!from || !to) continue;

        RouteSegment segment;
        segment.from_station = *from;
        segment.to_station = *to;
        segment.duration_seconds = cost.at(path[i + 1]) - cost.at(path[i]);
        segment.line_id = from->line_id;
        segment.line_name = from->line_name;
        for (const auto& edge : graph.get_neighbors(path[i])) {
            if (edge.target_id == path[i + 1]) {
                segment.type = edge.type;
                break;
            }
        }

        if (segment.type == ConnectionType::WALK) {
            segment.line_id.clear();
            segment.line_name.clear();
        } else if (segment.type == ConnectionType::REVERSAL) {
            segment.type = ConnectionType::TRANSFER;  // Until the next train proves otherwise
            crossing = result.segments.size();
        } else if (segment.type == ConnectionType::RIDE) {
            segment.direction = graph.termini_from(path[i + 1]);
            if (train_line == segment.line_id && crossing) {
                result.segments[*crossing].type = ConnectionType::REVERSAL;
                ++result.total_reversals;
            } else if (!train_line.empty() && train_line != segment.line_id) {
                ++result.total_transfers;
            }
            train_line = segment.line_id;
            crossing.reset();
        }
        result.segments.push_back(std::move(segment));
    }
}

}  // namespace

RouteResult shortest_path(const Graph& graph, const std::vector<uint64_t>& starts,
                          const std::vector<uint64_t>& ends, const Heuristic& heuristic,
                          const std::string& algorithm, std::vector<Visit>* visits) {
    RouteResult result;
    result.algorithm = algorithm;

    // Min-heap of (cost so far + heuristic, platform id).
    using Entry = std::pair<uint64_t, uint64_t>;
    std::priority_queue<Entry, std::vector<Entry>, std::greater<Entry>> open;
    std::unordered_map<uint64_t, uint64_t> cost;
    std::unordered_map<uint64_t, uint64_t> parent;
    std::unordered_set<uint64_t> closed;
    const std::unordered_set<uint64_t> goals(ends.begin(), ends.end());

    for (uint64_t start : starts) {
        if (graph.has_station(start) && cost.emplace(start, 0).second) {
            open.push({heuristic(start), start});
        }
    }

    while (!open.empty()) {
        const uint64_t current = open.top().second;
        open.pop();
        if (!closed.insert(current).second) {
            continue;  // Stale entry: this platform was already reached at a lower cost.
        }

        const uint64_t current_cost = cost.at(current);
        if (visits) {
            const auto from = parent.find(current);
            visits->push_back({current, from == parent.end() ? 0 : from->second, current_cost});
        }
        if (goals.count(current)) {
            result.found = true;
            result.total_duration_seconds = current_cost;

            std::vector<uint64_t> path{current};
            for (auto it = parent.find(current); it != parent.end(); it = parent.find(it->second)) {
                path.push_back(it->second);
            }
            std::reverse(path.begin(), path.end());
            describe_path(graph, path, cost, result);
            return result;
        }

        for (const auto& edge : graph.get_neighbors(current)) {
            if (closed.count(edge.target_id)) {
                continue;
            }
            const uint64_t candidate = current_cost + edge.weight_seconds;
            const auto known = cost.find(edge.target_id);
            if (known == cost.end() || candidate < known->second) {
                cost[edge.target_id] = candidate;
                parent[edge.target_id] = current;
                open.push({candidate + heuristic(edge.target_id), edge.target_id});
            }
        }
    }

    return result;
}

}  // namespace city_mapper
