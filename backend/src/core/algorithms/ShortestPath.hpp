#pragma once

/// @file ShortestPath.hpp
/// @brief Best-first search shared by Dijkstra and A*.

#include <cstdint>
#include <functional>
#include <string>
#include <vector>

#include "../graph/Graph.hpp"
#include "../graph/RouteResult.hpp"

namespace city_mapper {

/// @brief Lower bound, in seconds, of the time left from a platform to the destination.
using Heuristic = std::function<uint64_t(uint64_t)>;

/// @brief Finds the cheapest path from any of `starts` to any of `ends`.
/// @details A station has one platform per line and direction. Starting from a single one would
/// charge the traveller for a change they never make, so every platform starts at cost 0.
/// `visits`, if not null, receives every platform in the order it is closed.
/// The result is optimal as long as the heuristic never overestimates and is consistent.
[[nodiscard]] RouteResult shortest_path(const Graph& graph,
                                        const std::vector<uint64_t>& starts,
                                        const std::vector<uint64_t>& ends,
                                        const Heuristic& heuristic,
                                        const std::string& algorithm,
                                        std::vector<Visit>* visits = nullptr);

}  // namespace city_mapper
