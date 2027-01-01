/// @file Dijkstra.cpp
/// @brief Dijkstra: the shared search without any heuristic.

#include "Dijkstra.hpp"

#include "ShortestPath.hpp"

namespace city_mapper {

RouteResult Dijkstra::compute(const Graph& graph, const std::vector<uint64_t>& starts,
                              const std::vector<uint64_t>& ends, std::vector<Visit>* visits) {
    return shortest_path(graph, starts, ends, [](uint64_t) { return uint64_t{0}; }, name(),
                         visits);
}

}  // namespace city_mapper
