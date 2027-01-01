#pragma once

/// @file Graph.hpp
/// @brief Adjacency-list graph representation for the transit network.
/// @details O(1) station lookup, O(1) neighbor access via unordered_map.

#include <algorithm>
#include <optional>
#include <string>
#include <unordered_map>
#include <vector>

#include "Connection.hpp"
#include "Station.hpp"

namespace city_mapper {

/// @brief A deduplicated search result grouping a station with all its metro lines.
struct SearchResult {
    Station station;              ///< Platform with the smallest ID, which identifies the station.
    std::vector<std::string> lines; ///< All line IDs this station belongs to.
};

/// @brief Weighted directed graph representing the metro network.
/// @details Stations are nodes, connections are directed weighted edges.
///
/// **Complexity guarantees:**
/// - Station lookup by ID: O(1) amortized
/// - Neighbor access: O(1) amortized
/// - Station search by name: O(n) where n = number of stations
/// - Add station/connection: O(1) amortized
class Graph {
public:
    /// @brief Adds a station to the graph. Overwrites if ID already exists.
    /// @param id Unique station identifier.
    /// @param station Station data.
    void add_station(uint64_t id, Station station);

    /// @brief Adds a directed edge from one station to another.
    /// @param from_id Source station ID.
    /// @param to_id Target station ID.
    /// @param weight Travel time in seconds.
    /// @param type Connection type (ride, transfer, walk).
    void add_connection(uint64_t from_id, uint64_t to_id, uint64_t weight,
                        ConnectionType type = ConnectionType::RIDE);

    /// @brief Looks up a station by ID.
    /// @param id The station ID.
    /// @return The station if found, std::nullopt otherwise.
    [[nodiscard]] std::optional<Station> get_station(uint64_t id) const;

    /// @brief Returns a const reference to the full stations map.
    [[nodiscard]] const std::unordered_map<uint64_t, Station>& get_stations() const noexcept;

    /// @brief Returns all outgoing edges from a given station.
    /// @param station_id The source station ID.
    /// @return Vector of weighted edges. Empty vector if station has no connections.
    [[nodiscard]] const std::vector<WeightedEdge>& get_neighbors(uint64_t station_id) const;

    /// @brief Every platform sharing the name of this one, sorted by ID; empty if unknown.
    /// @details The network has one entry per line and direction. Platforms with the same name
    /// are always linked by transfers, so together they form the station a traveller knows.
    [[nodiscard]] std::vector<uint64_t> platforms_of(uint64_t id) const;

    /// @brief Names of the stations where the trains calling at this platform end, sorted.
    /// @details Before a fork, one name per branch still ahead. Empty until index_termini() ran.
    [[nodiscard]] const std::vector<std::string>& termini_from(uint64_t id) const;

    /// @brief Follows the rides from every platform to its termini. Call it once all are added.
    void index_termini();

    /// @brief Checks whether a station exists in the graph.
    [[nodiscard]] bool has_station(uint64_t id) const noexcept;

    /// @brief Returns the total number of stations.
    [[nodiscard]] size_t station_count() const noexcept;

    /// @brief Returns the total number of directed connections.
    [[nodiscard]] size_t connection_count() const noexcept;

    /// @brief Searches for stations with diacritics-insensitive, case-insensitive matching.
    /// @details Results are deduplicated by station name — each unique physical station
    ///          appears once with all its line IDs collected.
    ///          If no name contains the query, its words are looked for in the same order,
    ///          without the small ones ("de", "la"...), each as the beginning of a word.
    /// @param query Search string (accents optional — 'chatelet' matches 'Châtelet').
    /// @param limit Maximum number of deduplicated results.
    /// @return Vector of SearchResult, ordered by relevance (prefix match first).
    [[nodiscard]] std::vector<SearchResult> search_stations(const std::string& query,
                                                            size_t limit = 10) const;

    /// @brief Returns the raw adjacency list for advanced operations.
    [[nodiscard]] const std::unordered_map<uint64_t, std::vector<WeightedEdge>>&
    get_adjacency() const noexcept;

private:
    std::unordered_map<uint64_t, Station> stations_;
    std::unordered_map<uint64_t, std::vector<WeightedEdge>> adjacency_;
    std::unordered_map<uint64_t, std::vector<std::string>> termini_;
    size_t total_connections_{0};

    /// Sentinel returned when a station has no outgoing edges.
    static const std::vector<WeightedEdge> EMPTY_NEIGHBORS;
};

}  // namespace city_mapper

