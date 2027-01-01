#pragma once

/// @file IPathfinder.hpp
/// @brief Abstract interface for pathfinding algorithms (Strategy pattern).

#include <cstdint>
#include <string>
#include <vector>

#include "../graph/Graph.hpp"
#include "../graph/RouteResult.hpp"

namespace city_mapper {

/// @brief Strategy interface for pathfinding algorithms.
/// @details Implementations: Dijkstra, AStar, ContractionHierarchies, ParetoRouter.
/// Each algorithm provides the same interface but with different performance
/// characteristics and optimality guarantees.
class IPathfinder {
public:
    virtual ~IPathfinder() = default;

    /// @brief Computes the shortest path from any start platform to any end platform.
    /// @param graph The transit graph.
    /// @param starts Platforms the traveller can leave from, all at cost 0.
    /// @param ends Platforms that all count as the destination.
    /// @param visits If not null, receives every platform in the order the search closed it.
    /// @return RouteResult with path details. Check `found` to see if a path exists.
    [[nodiscard]] virtual RouteResult compute(const Graph& graph,
                                              const std::vector<uint64_t>& starts,
                                              const std::vector<uint64_t>& ends,
                                              std::vector<Visit>* visits) = 0;

    /// @brief Same search without recording it.
    [[nodiscard]] RouteResult compute(const Graph& graph, const std::vector<uint64_t>& starts,
                                      const std::vector<uint64_t>& ends) {
        return compute(graph, starts, ends, nullptr);
    }

    /// @brief Same search between two single platforms.
    [[nodiscard]] RouteResult compute(const Graph& graph, uint64_t start, uint64_t end) {
        return compute(graph, std::vector<uint64_t>{start}, std::vector<uint64_t>{end});
    }

    /// @brief Returns the algorithm name (for display / logging).
    [[nodiscard]] virtual std::string name() const = 0;
};

}  // namespace city_mapper
