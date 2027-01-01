/// @file Graph.cpp
/// @brief Implementation of the Graph adjacency-list representation.

#include "Graph.hpp"

#include <algorithm>
#include <cctype>
#include <optional>
#include <set>
#include <unordered_set>

#include "../utils/StringUtils.hpp"

namespace city_mapper {

const std::vector<WeightedEdge> Graph::EMPTY_NEIGHBORS{};

void Graph::add_station(uint64_t id, Station station) {
    station.id = id;
    stations_[id] = std::move(station);
}

void Graph::add_connection(uint64_t from_id, uint64_t to_id, uint64_t weight,
                           ConnectionType type) {
    adjacency_[from_id].push_back(WeightedEdge{to_id, weight, type});
    ++total_connections_;
}

std::optional<Station> Graph::get_station(uint64_t id) const {
    auto it = stations_.find(id);
    if (it != stations_.end()) {
        return it->second;
    }
    return std::nullopt;
}

const std::unordered_map<uint64_t, Station>& Graph::get_stations() const noexcept {
    return stations_;
}

const std::vector<WeightedEdge>& Graph::get_neighbors(uint64_t station_id) const {
    auto it = adjacency_.find(station_id);
    if (it != adjacency_.end()) {
        return it->second;
    }
    return EMPTY_NEIGHBORS;
}

std::vector<uint64_t> Graph::platforms_of(uint64_t id) const {
    std::vector<uint64_t> platforms;
    const auto station = stations_.find(id);
    if (station == stations_.end()) {
        return platforms;
    }
    for (const auto& [other_id, other] : stations_) {
        if (other.name == station->second.name) {
            platforms.push_back(other_id);
        }
    }
    std::sort(platforms.begin(), platforms.end());
    return platforms;
}

const std::vector<std::string>& Graph::termini_from(uint64_t id) const {
    static const std::vector<std::string> none;
    const auto it = termini_.find(id);
    return it == termini_.end() ? none : it->second;
}

void Graph::index_termini() {
    termini_.clear();
    for (const auto& [start, unused] : stations_) {
        std::unordered_set<uint64_t> seen{start};
        std::vector<uint64_t> ahead{start};
        std::set<std::string> names;
        while (!ahead.empty()) {
            const uint64_t id = ahead.back();
            ahead.pop_back();
            bool last_stop = true;
            for (const auto& edge : get_neighbors(id)) {
                if (edge.type != ConnectionType::RIDE) continue;
                last_stop = false;
                if (seen.insert(edge.target_id).second) ahead.push_back(edge.target_id);
            }
            const auto station = stations_.find(id);
            if (last_stop && station != stations_.end()) names.insert(station->second.name);
        }
        termini_[start].assign(names.begin(), names.end());
    }
}

bool Graph::has_station(uint64_t id) const noexcept {
    return stations_.count(id) > 0;
}

size_t Graph::station_count() const noexcept {
    return stations_.size();
}

size_t Graph::connection_count() const noexcept {
    return total_connections_;
}

const std::unordered_map<uint64_t, std::vector<WeightedEdge>>&
Graph::get_adjacency() const noexcept {
    return adjacency_;
}

/// @brief Diacritics-insensitive, case-insensitive search with deduplication.
/// @details Each unique station name appears only once in results, with all
///          its metro lines collected into the `lines` field.
std::vector<SearchResult> Graph::search_stations(const std::string& query, size_t limit) const {
    if (query.empty()) {
        return {};
    }

    // Normalize query: strip diacritics + lowercase
    const std::string norm_query = normalize_for_search(query);
    if (norm_query.empty()) {
        return {};
    }

    // Intermediate: scored match keyed by normalized station name
    struct ScoredMatch {
        std::string normalized_name;
        const Station* station;         // representative station
        std::set<std::string> line_ids; // ordered set of unique line IDs
        int score;                      // lower = better
    };

    // Map from normalized name → scored match
    std::unordered_map<std::string, ScoredMatch> seen;

    // Adds every station for which `rank` gives a score.
    const auto collect = [&](const auto& rank) {
        for (const auto& [id, station] : stations_) {
            std::string norm_name = normalize_for_search(station.name);
            const std::optional<int> rank_score = rank(norm_name);
            if (!rank_score) {
                continue;
            }
            // Favor shorter names (more specific matches)
            const int score = *rank_score + static_cast<int>(station.name.size()) / 10;

            auto it = seen.find(norm_name);
            if (it != seen.end()) {
                // Already seen this station name — just add the line ID
                it->second.line_ids.insert(station.line_id);
                it->second.score = std::min(score, it->second.score);
                // The smallest platform ID identifies the station
                if (id < it->second.station->id) {
                    it->second.station = &station;
                }
            } else {
                ScoredMatch match;
                match.normalized_name = norm_name;
                match.station = &station;
                match.line_ids.insert(station.line_id);
                match.score = score;
                seen.emplace(norm_name, std::move(match));
            }
        }
    };

    collect([&](const std::string& name) -> std::optional<int> {
        const auto pos = name.find(norm_query);
        if (pos == std::string::npos) return std::nullopt;
        if (name == norm_query) return 0;  // Exact match → highest priority
        if (pos == 0) return 1;            // Prefix match
        return static_cast<int>(pos) + 2;  // Substring match → ordered by position
    });

    // Nothing contains the query as typed: look for its words, "porte clignancourt" for
    // "Porte de Clignancourt". Only then, so that the searches above keep their results.
    const auto wanted = significant_words(norm_query);
    if (seen.empty() && !wanted.empty()) {
        collect([&](const std::string& name) -> std::optional<int> {
            const auto first = find_words(significant_words(name), wanted);
            if (!first) return std::nullopt;
            return static_cast<int>(*first);
        });
    }

    // Collect and sort by score
    std::vector<ScoredMatch*> sorted;
    sorted.reserve(seen.size());
    for (auto& [key, match] : seen) {
        sorted.push_back(&match);
    }
    std::sort(sorted.begin(), sorted.end(),
              [](const ScoredMatch* a, const ScoredMatch* b) {
                  if (a->score != b->score) return a->score < b->score;
                  return a->station->name < b->station->name;
              });

    // Build results up to limit
    std::vector<SearchResult> results;
    size_t count = std::min(limit, sorted.size());
    results.reserve(count);
    for (size_t i = 0; i < count; ++i) {
        SearchResult r;
        r.station = *sorted[i]->station;
        r.lines.assign(sorted[i]->line_ids.begin(), sorted[i]->line_ids.end());
        results.push_back(std::move(r));
    }

    return results;
}

}  // namespace city_mapper

