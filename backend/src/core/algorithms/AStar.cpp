/// @file AStar.cpp
/// @brief A*: the shared search guided by the straight-line distance.

#include "AStar.hpp"

#include <algorithm>
#include <limits>

#include "../utils/Haversine.hpp"
#include "ShortestPath.hpp"

namespace city_mapper {

RouteResult AStar::compute(const Graph& graph, const std::vector<uint64_t>& starts,
                           const std::vector<uint64_t>& ends, std::vector<Visit>* visits) {
    std::vector<Station> targets;
    bool located = true;
    for (uint64_t end : ends) {
        if (auto station = graph.get_station(end)) {
            located = located && station->has_coordinates();
            targets.push_back(std::move(*station));
        }
    }

    // Any destination platform may be the closest one: the bound is the smallest of all.
    // One platform without coordinates makes the bound unknown, hence 0 (plain Dijkstra).
    const auto heuristic = [&](uint64_t id) -> uint64_t {
        const auto station = graph.get_station(id);
        if (!located || targets.empty() || !station || !station->has_coordinates()) {
            return 0;
        }
        double nearest = std::numeric_limits<double>::max();
        for (const auto& target : targets) {
            nearest = std::min(nearest, haversine_distance(station->latitude, station->longitude,
                                                           target.latitude, target.longitude));
        }
        return estimate_travel_time_seconds(nearest);
    };

    return shortest_path(graph, starts, ends, heuristic, name(), visits);
}

}  // namespace city_mapper
