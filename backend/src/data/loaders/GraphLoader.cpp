/// @file GraphLoader.cpp
/// @brief Implementation of the graph loader — orchestrates parsing and graph construction.

#include "GraphLoader.hpp"

#include "data/parsers/GTFSStopsParser.hpp"

#include <algorithm>
#include <stdexcept>
#include <unordered_map>
#include <utility>
#include <vector>

namespace city_mapper {

namespace {

using Stations = std::unordered_map<uint64_t, Station>;
using Connections = std::unordered_map<uint64_t, std::unordered_map<uint64_t, uint64_t>>;

/// @brief Platform of the other direction, same line and station; 0 if there is none.
/// @details Only a pair linked at no cost both ways counts: either platform is then as good.
uint64_t opposite_platform(uint64_t id, const Stations& stations, const Connections& connections) {
    const auto links = connections.find(id);
    if (links == connections.end()) return 0;
    const Station& here = stations.at(id);
    for (const auto& [other, weight] : links->second) {
        const auto there = stations.find(other);
        if (weight != 0 || there == stations.end() || there->second.name != here.name ||
            there->second.line_id != here.line_id) {
            continue;
        }
        const auto back = connections.find(other);
        if (back == connections.end()) continue;
        const auto free_way_back = back->second.find(id);
        if (free_way_back != back->second.end() && free_way_back->second == 0) return other;
    }
    return 0;
}

/// @brief Moves the rides stored on the wrong direction of their line.
/// @details Four line 4 rides, such as Denfert-Rochereau to Mouton-Duvernet, are attached to the
/// platforms of the trains going the other way. Left there, a trip along the line would turn
/// around twice and show the wrong terminus. A ride is moved when its own direction also has the
/// way back and the other direction has the same ride. The shortest time is kept and platforms
/// facing each other are linked at no cost, so no travel time changes.
void straighten_directions(const Stations& stations, Connections& connections) {
    struct Move {
        uint64_t from, to, right_from, right_to;
    };
    std::vector<Move> moves;
    for (const auto& [from, neighbors] : connections) {
        for (const auto& [to, weight] : neighbors) {
            const auto way_back = connections.find(to);
            if (!stations.count(from) || !stations.count(to) || way_back == connections.end() ||
                !way_back->second.count(from) ||
                stations.at(from).name == stations.at(to).name ||
                stations.at(from).line_id != stations.at(to).line_id) {
                continue;
            }
            const uint64_t right_from = opposite_platform(from, stations, connections);
            const uint64_t right_to = opposite_platform(to, stations, connections);
            const auto right = connections.find(right_from);
            if (right_to != 0 && right != connections.end() && right->second.count(right_to)) {
                moves.push_back({from, to, right_from, right_to});
            }
        }
    }
    for (const auto& move : moves) {
        uint64_t& kept = connections[move.right_from][move.right_to];
        kept = std::min(kept, connections[move.from][move.to]);
        connections[move.from].erase(move.to);
    }
}

}  // namespace

GraphLoader::GraphLoader(std::unique_ptr<IStationParser> station_parser,
                         std::unique_ptr<IConnectionParser> connection_parser)
    : station_parser_(std::move(station_parser)),
      connection_parser_(std::move(connection_parser)) {
    if (!station_parser_) {
        throw std::invalid_argument("GraphLoader: station_parser must not be null");
    }
    if (!connection_parser_) {
        throw std::invalid_argument("GraphLoader: connection_parser must not be null");
    }
}

Graph GraphLoader::load(const std::string& stations_file,
                        const std::string& connections_file) const {
    // Phase 1: Parse stations
    auto stations = station_parser_->parse(stations_file);

    // Phase 2: Parse connections
    auto connections = connection_parser_->parse(connections_file);

    straighten_directions(stations, connections);

    // Phase 3: Build graph
    Graph graph;

    // Add all stations to the graph
    for (auto& [id, station] : stations) {
        graph.add_station(id, std::move(station));
    }

    // Add all connections as directed edges
    for (const auto& [from_id, neighbors] : connections) {
        for (const auto& [to_id, weight] : neighbors) {
            // Classify the connection type
            ConnectionType type = ConnectionType::RIDE;
            auto from_opt = graph.get_station(from_id);
            auto to_opt = graph.get_station(to_id);

            if (from_opt.has_value() && to_opt.has_value()) {
                type = classify_connection(from_opt.value(), to_opt.value());
            }

            graph.add_connection(from_id, to_id, weight, type);
        }
    }

    graph.index_termini();
    return graph;
}

size_t GraphLoader::add_coordinates(Graph& graph, const std::string& stops_file) {
    const auto stops = GTFSStopsParser().parse(stops_file);
    std::vector<Station> located;
    for (const auto& [id, station] : graph.get_stations()) {
        const auto stop = stops.find(GTFSStopsParser::normalizeName(station.name));
        if (stop == stops.end()) continue;
        located.push_back(station);
        located.back().latitude = stop->second.first;
        located.back().longitude = stop->second.second;
    }
    for (const auto& station : located) {
        graph.add_station(station.id, station);
    }
    return located.size();
}

ConnectionType GraphLoader::classify_connection(const Station& from, const Station& to) {
    const bool same_line = from.line_id == to.line_id;
    if (from.name == to.name) {
        return same_line ? ConnectionType::REVERSAL : ConnectionType::TRANSFER;
    }
    return same_line ? ConnectionType::RIDE : ConnectionType::WALK;
}

}  // namespace city_mapper
