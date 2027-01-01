/// @file StationToStationTest.cpp
/// @brief Routes between whole stations, on a small graph and on the real network.

#include <gtest/gtest.h>

#include <algorithm>
#include <cstdlib>
#include <map>
#include <memory>
#include <sstream>
#include <string>
#include <vector>

#include "core/algorithms/AStar.hpp"
#include "core/algorithms/Dijkstra.hpp"
#include "core/graph/Graph.hpp"
#include "core/utils/Haversine.hpp"
#include "core/utils/StringUtils.hpp"
#include "data/loaders/GraphLoader.hpp"
#include "data/parsers/CSVConnectionParser.hpp"
#include "data/parsers/CSVStationParser.hpp"

using namespace city_mapper;

namespace {

Station platform(const std::string& name, const std::string& line, double lat = 0, double lon = 0) {
    Station s;
    s.name = name;
    s.line_id = line;
    s.latitude = lat;
    s.longitude = lon;
    return s;
}

/// "Hub" has two platforms, five minutes apart. Only the second one serves "Goal" directly.
Graph hub(bool located) {
    Graph g;
    g.add_station(1, platform("Hub", "1", located ? 48.850 : 0, located ? 2.350 : 0));
    g.add_station(2, platform("Hub", "2", located ? 48.850 : 0, located ? 2.350 : 0));
    g.add_station(3, platform("Goal", "2", located ? 48.855 : 0, located ? 2.350 : 0));
    g.add_station(4, platform("Goal", "3", located ? 48.855 : 0, located ? 2.350 : 0));
    g.add_connection(1, 2, 300);
    g.add_connection(2, 1, 300);
    g.add_connection(2, 3, 60);
    g.add_connection(3, 4, 200);
    return g;
}

Graph real_network() {
    const std::string dir = NETWORK_DATA_DIR;
    Graph g = GraphLoader(std::make_unique<CSVStationParser>(), std::make_unique<CSVConnectionParser>())
                  .load(dir + "/s.csv", dir + "/c.csv");
    EXPECT_EQ(GraphLoader::add_coordinates(g, dir + "/IDFM-gtfs/stops.txt"), g.station_count());
    return g;
}

/// Smallest platform of the station with this exact name.
uint64_t station(const Graph& g, const std::string& name) {
    for (const auto& [id, s] : g.get_stations()) {
        if (s.name == name) return g.platforms_of(id).front();
    }
    ADD_FAILURE() << "unknown station " << name;
    return 0;
}

RouteResult route(const Graph& g, const std::string& from, const std::string& to) {
    return Dijkstra().compute(g, g.platforms_of(station(g, from)), g.platforms_of(station(g, to)));
}

std::vector<ConnectionType> types(const RouteResult& r) {
    std::vector<ConnectionType> result;
    for (const auto& segment : r.segments) result.push_back(segment.type);
    return result;
}

}  // namespace

TEST(StationToStation, PlatformsShareTheStationName) {
    const Graph g = hub(false);
    EXPECT_EQ(g.platforms_of(2), (std::vector<uint64_t>{1, 2}));
    EXPECT_TRUE(g.platforms_of(99).empty());
}

TEST(StationToStation, NoChargeForThePlatformChosen) {
    for (bool located : {false, true}) {
        const Graph g = hub(located);
        // Platform to platform, the traveller pays for both changes.
        EXPECT_EQ(Dijkstra().compute(g, 1, 4).total_duration_seconds, 560u);
        for (uint64_t from : {1, 2}) {
            for (uint64_t to : {3, 4}) {
                const auto d = Dijkstra().compute(g, g.platforms_of(from), g.platforms_of(to));
                const auto a = AStar().compute(g, g.platforms_of(from), g.platforms_of(to));
                ASSERT_TRUE(d.found && a.found);
                EXPECT_EQ(d.total_duration_seconds, 60u);
                EXPECT_EQ(a.total_duration_seconds, 60u);
                EXPECT_EQ(a.segments.size(), 1u);
                EXPECT_EQ(a.total_transfers, 0u);
            }
        }
    }
}

TEST(StationToStation, OneUnlocatedTargetDisablesTheBound) {
    // The far platform is located, the near one is not: trusting the bound would be wrong.
    Graph g;
    g.add_station(1, platform("Start", "1", 48.85, 2.35));
    g.add_station(2, platform("Middle", "1", 48.85, 2.36));
    g.add_station(3, platform("Goal", "1", 48.95, 2.60));
    g.add_station(4, platform("Goal", "2"));
    g.add_connection(1, 2, 50);
    g.add_connection(2, 4, 50);
    g.add_connection(1, 3, 1500);
    EXPECT_EQ(AStar().compute(g, {1}, {3, 4}).total_duration_seconds, 100u);
}

// Expected times come from an independent program reading the same CSV files.
TEST(StationToStation, RealNetworkReferences) {
    const Graph g = real_network();
    std::map<std::string, uint64_t> id;
    for (const auto& [key, station] : g.get_stations()) id[station.name] = key;
    struct Reference { const char* from; const char* to; uint64_t seconds; };
    for (const auto& r : {Reference{"Montparnasse-Bienvenue", "Châtelet", 721},
                          Reference{"Châtelet", "Montparnasse-Bienvenue", 727},
                          Reference{"Châtelet", "Bercy", 348}, Reference{"Bercy", "Châtelet", 346},
                          Reference{"Duroc", "Montparnasse-Bienvenue", 123}}) {
        ASSERT_TRUE(id.count(r.from) && id.count(r.to)) << r.from << r.to;
        const auto route = Dijkstra().compute(g, g.platforms_of(id[r.from]), g.platforms_of(id[r.to]));
        EXPECT_EQ(route.total_duration_seconds, r.seconds) << r.from << " -> " << r.to;
    }
}

TEST(ConnectionTypes, FollowNamesAndLines) {
    const Graph g = real_network();
    std::map<ConnectionType, int> count;
    for (const auto& [from, edges] : g.get_adjacency()) {
        for (const auto& edge : edges) {
            const auto a = g.get_station(from), b = g.get_station(edge.target_id);
            ++count[edge.type];
            if (edge.type == ConnectionType::REVERSAL) EXPECT_EQ(edge.weight_seconds, 0u);
            if (edge.type == ConnectionType::RIDE) EXPECT_EQ(a->line_name, b->line_name);
        }
    }
    EXPECT_EQ(count[ConnectionType::WALK], 48);
    EXPECT_EQ(count[ConnectionType::REVERSAL], 752);
    EXPECT_EQ(count[ConnectionType::TRANSFER], 892);
    EXPECT_EQ(count[ConnectionType::RIDE], 731);
}

// The source files put four line 4 rides on the platforms of the opposite direction.
TEST(ConnectionTypes, NoTrainRunsBothWaysAlongOneDirection) {
    const Graph g = real_network();
    for (const auto& [from, edges] : g.get_adjacency()) {
        for (const auto& edge : edges) {
            if (edge.type != ConnectionType::RIDE) continue;
            for (const auto& back : g.get_neighbors(edge.target_id)) {
                EXPECT_FALSE(back.type == ConnectionType::RIDE && back.target_id == from)
                    << g.get_station(from)->name << " - " << g.get_station(edge.target_id)->name;
            }
        }
    }
    // Moving them must not change any duration.
    for (const auto& [from, to] : std::vector<std::pair<std::string, std::string>>{
             {"Simplon", "Porte de Clignancourt"}, {"Simplon", "Marcadet-Poissonniers"},
             {"Denfert-Rochereau", "Mouton-Duvernet"}, {"Montparnasse-Bienvenue", "Vavin"}}) {
        EXPECT_EQ(route(g, from, to).total_duration_seconds, 30u) << from << " -> " << to;
    }
    const auto through = route(g, "Raspail", "Alésia");
    EXPECT_EQ(types(through), std::vector<ConnectionType>(3, ConnectionType::RIDE));
}

TEST(RouteDescription, WalkingToAnotherStationIsNotALine) {
    const Graph g = real_network();
    const auto walk = route(g, "Saint-Augustin", "Saint-Lazare");
    EXPECT_EQ(walk.total_duration_seconds, 140u);
    ASSERT_EQ(types(walk), std::vector<ConnectionType>{ConnectionType::WALK});
    EXPECT_EQ(walk.segments[0].line_id, "");
    EXPECT_EQ(walk.segments[0].line_name, "");
    EXPECT_EQ(walk.total_transfers, 0u);

    // Only one train is taken: walking to it first is not a change of line.
    const auto one_train = route(g, "Saint-Augustin", "Pyramides");
    ASSERT_EQ(one_train.segments.front().type, ConnectionType::WALK);
    EXPECT_EQ(one_train.segments.back().line_id, "14");
    EXPECT_EQ(one_train.total_transfers, 0u);
}

TEST(RouteDescription, ChangingTrainsAtAForkIsAReversal) {
    const Graph g = real_network();
    const auto fork = route(g, "Brochant", "Guy-Môquet");
    EXPECT_EQ(fork.total_duration_seconds, 263u);
    EXPECT_EQ(types(fork), (std::vector<ConnectionType>{ConnectionType::RIDE, ConnectionType::REVERSAL,
                                                        ConnectionType::RIDE}));
    EXPECT_EQ(fork.segments[1].from_station.name, "La Fourche");
    EXPECT_EQ(fork.segments[1].duration_seconds, 0u);
    EXPECT_EQ(fork.total_reversals, 1u);
    EXPECT_EQ(fork.total_transfers, 0u);
}

TEST(RouteDescription, DirectionNamesTheTerminusAhead) {
    const Graph g = real_network();
    const std::vector<std::string> courtilles{"Asnières-Gennevilliers Les Courtilles"},
        denis{"Saint-Denis-Université"},
        both{"Asnières-Gennevilliers Les Courtilles", "Saint-Denis-Université"},
        chatillon{"Châtillon Montrouge"}, ivry_and_villejuif{"Mairie d'Ivry", "Villejuif-Louis Aragon"};

    EXPECT_EQ(route(g, "Place de Clichy", "La Fourche").segments.at(0).direction, both);
    EXPECT_EQ(route(g, "La Fourche", "Brochant").segments.at(0).direction, courtilles);
    EXPECT_EQ(route(g, "La Fourche", "Guy-Môquet").segments.at(0).direction, denis);
    EXPECT_EQ(route(g, "Tolbiac", "Maison Blanche").segments.at(0).direction, ivry_and_villejuif);
    EXPECT_EQ(route(g, "Maison Blanche", "Porte d'Italie").segments.at(0).direction,
              std::vector<std::string>{"Mairie d'Ivry"});
    // Arriving at the terminus itself.
    EXPECT_EQ(route(g, "Malakoff-Rue Etienne Dolet", "Châtillon Montrouge").segments.at(0).direction,
              chatillon);
    // Rides that the source files attach to the opposite direction.
    EXPECT_EQ(route(g, "Denfert-Rochereau", "Mouton-Duvernet").segments.at(0).direction,
              std::vector<std::string>{"Mairie de Montrouge"});
    EXPECT_EQ(route(g, "Simplon", "Porte de Clignancourt").segments.at(0).direction,
              std::vector<std::string>{"Porte de Clignancourt"});

    const auto fork = route(g, "Brochant", "Guy-Môquet");
    EXPECT_EQ(fork.segments.at(0).direction, chatillon);
    EXPECT_TRUE(fork.segments.at(1).direction.empty());
    EXPECT_EQ(fork.segments.at(2).direction, denis);
}

// "(A <-> B) - Aller" goes to B and "Retour" to A: an independent check of the track followed.
TEST(RouteDescription, DirectionAgreesWithTheLineNameOnEveryRide) {
    const Graph g = real_network();
    const auto last_word = [](const std::string& name) {
        const std::string plain = normalize_for_search(name);
        return plain.substr(plain.rfind(' ') + 1);
    };
    for (const auto& [from, edges] : g.get_adjacency()) {
        for (const auto& edge : edges) {
            if (edge.type != ConnectionType::RIDE) continue;
            const std::string line = g.get_station(from)->line_name;
            const size_t arrow = line.find(" <-> "), close = line.rfind(')');
            const std::string end = line.find("Aller", close) != std::string::npos
                                        ? line.substr(arrow + 5, close - arrow - 5)
                                        : line.substr(1, arrow - 1);
            const size_t slash = end.find('/');
            const auto termini = g.termini_from(edge.target_id);
            ASSERT_FALSE(termini.empty()) << line;
            for (const auto& terminus : termini) {
                const std::string name = " " + normalize_for_search(terminus) + " ";
                EXPECT_TRUE(name.find(" " + last_word(end) + " ") != std::string::npos ||
                            name.find(" " + last_word(end.substr(0, slash)) + " ") != std::string::npos)
                    << terminus << " / " << line;
            }
        }
    }
}

// The shortest path often crosses the opposite platform, at no cost, on the way to another line.
TEST(RouteDescription, EveryPairOfStations) {
    const Graph g = real_network();
    std::map<std::string, std::vector<uint64_t>> stations;
    for (const auto& [id, s] : g.get_stations()) stations[s.name].push_back(id);
    size_t with_reversal = 0;
    for (const auto& [from, starts] : stations) {
        for (const auto& [to, ends] : stations) {
            if (from == to) continue;
            const auto r = Dijkstra().compute(g, starts, ends);
            ASSERT_TRUE(r.found);
            const auto between_stations = [](const RouteSegment& s) {
                return s.from_station.name != s.to_station.name;
            };
            ASSERT_TRUE(between_stations(r.segments.front())) << from << " -> " << to;
            ASSERT_TRUE(between_stations(r.segments.back())) << from << " -> " << to;

            uint64_t seconds = 0;
            uint32_t reversals = 0, transfers = 0;
            const RouteSegment* train = nullptr;
            bool turned = false;
            for (const auto& s : r.segments) {
                seconds += s.duration_seconds;
                ASSERT_EQ(s.direction.empty(), s.type != ConnectionType::RIDE);
                turned = turned || s.type == ConnectionType::REVERSAL;
                if (s.type != ConnectionType::RIDE) continue;
                const bool other_line = train && train->line_id != s.line_id;
                const bool other_way = train && !other_line && train->line_name != s.line_name;
                ASSERT_EQ(turned, other_way) << from << " -> " << to;
                reversals += other_way;
                transfers += other_line;
                turned = false;
                train = &s;
            }
            ASSERT_FALSE(turned) << from << " -> " << to;
            ASSERT_EQ(seconds, r.total_duration_seconds);
            ASSERT_EQ(r.total_reversals, reversals) << from << " -> " << to;
            ASSERT_EQ(r.total_transfers, transfers) << from << " -> " << to;
            with_reversal += reversals > 0;
        }
    }
    EXPECT_EQ(with_reversal, 1176u);
}

// A* is only right if no link of the network beats the speed its estimate assumes.
TEST(Exploration, NoLinkIsFasterThanTheHeuristic) {
    const Graph g = real_network();
    double fastest_ride = 0;
    for (const auto& [from, edges] : g.get_adjacency()) {
        const auto a = g.get_station(from);
        for (const auto& edge : edges) {
            const auto b = g.get_station(edge.target_id);
            const double metres =
                haversine_distance(a->latitude, a->longitude, b->latitude, b->longitude);
            EXPECT_LE(estimate_travel_time_seconds(metres), edge.weight_seconds)
                << a->name << " -> " << b->name;
            if (edge.type == ConnectionType::RIDE) {
                fastest_ride = std::max(fastest_ride, metres / edge.weight_seconds * 3.6);
            }
        }
    }
    RecordProperty("fastest_ride_kmh", std::to_string(fastest_ride));
    EXPECT_GT(fastest_ride, 60.0);
    EXPECT_LT(fastest_ride, 80.0);
}

TEST(Exploration, AStarNeverClosesMorePlatformsThanDijkstra) {
    const Graph g = real_network();
    std::map<std::string, std::vector<uint64_t>> stations;
    for (const auto& [id, s] : g.get_stations()) stations[s.name].push_back(id);
    // Every pair takes minutes: one departure in ten, unless ALL_PAIRS is set.
    const size_t step = std::getenv("ALL_PAIRS") ? 1 : 10;
    size_t index = 0;
    for (const auto& [from, starts] : stations) {
        if (index++ % step != 0) continue;
        for (const auto& [to, ends] : stations) {
            if (from == to) continue;
            std::vector<Visit> wide, guided;
            const auto d = Dijkstra().compute(g, starts, ends, &wide);
            const auto a = AStar().compute(g, starts, ends, &guided);
            ASSERT_EQ(d.total_duration_seconds, a.total_duration_seconds) << from << " -> " << to;
            ASSERT_FALSE(guided.empty());
            ASSERT_LE(guided.size(), wide.size()) << from << " -> " << to;
            for (const auto* visits : {&wide, &guided}) {
                const Visit& last = visits->back();
                ASSERT_EQ(g.get_station(last.id)->name, to) << from << " -> " << to;
                ASSERT_EQ(last.cost_seconds, d.total_duration_seconds);
            }
        }
    }
}

TEST(TolerantSearch, IgnoresPunctuationAndExpandsSaint) {
    EXPECT_EQ(normalize_for_search("Gare de l'Est"), "gare de l est");
    EXPECT_EQ(normalize_for_search("Gare de l’Est"), "gare de l est");
    EXPECT_EQ(normalize_for_search("Saint-Paul (Le Marais)"), "saint paul le marais");
    EXPECT_EQ(normalize_for_search("St Lazare"), "saint lazare");
    EXPECT_EQ(normalize_for_search("st"), "st");
    EXPECT_EQ(normalize_for_search("st "), "st");
    EXPECT_EQ(normalize_for_search(" - "), "");

    const Graph g = real_network();
    EXPECT_EQ(g.search_stations("st lazare").at(0).station.name, "Saint-Lazare");
    EXPECT_EQ(g.search_stations("gare de l est").at(0).station.name, "Gare de l'Est (Verdun)");
    EXPECT_FALSE(g.search_stations("st", 100).empty());
    EXPECT_TRUE(g.search_stations("-").empty());
}

TEST(TolerantSearch, FindsWordsInOrderWithoutTheSmallOnes) {
    const Graph g = real_network();
    const auto names = [&](const std::string& query) {
        std::vector<std::string> result;
        for (const auto& found : g.search_stations(query, 100)) result.push_back(found.station.name);
        return result;
    };
    using Names = std::vector<std::string>;
    EXPECT_EQ(names("porte clignancourt"), Names{"Porte de Clignancourt"});
    EXPECT_EQ(names("Porte Clignanc"), Names{"Porte de Clignancourt"});  // Still being typed
    EXPECT_EQ(names("gare lyon"), Names{"Gare de Lyon"});
    EXPECT_EQ(names("gare du lyon"), Names{"Gare de Lyon"});
    EXPECT_EQ(names("gare est"), Names{"Gare de l'Est (Verdun)"});
    EXPECT_EQ(names("st lazare"), Names{"Saint-Lazare"});
    EXPECT_EQ(names("denfert rochereau"), Names{"Denfert-Rochereau"});
    EXPECT_EQ(names("saint germain pres"), Names{"Saint-Germain des Prés"});

    EXPECT_TRUE(names("chatelet halles").empty());
    EXPECT_TRUE(names("clignancourt porte").empty());  // Wrong order
    EXPECT_TRUE(names("porte ignancourt").empty());    // Not the beginning of a word
    EXPECT_TRUE(names("des du").empty());              // Nothing left to look for
}

// Whatever small words a traveller leaves out, the station is still found.
TEST(TolerantSearch, EveryStationIsFoundWithoutItsSmallWords) {
    const Graph g = real_network();
    const std::vector<std::string> small{"d", "de", "des", "du", "l", "la", "le", "les"};
    for (const auto& [id, station] : g.get_stations()) {
        std::string query, word;
        std::istringstream words(normalize_for_search(station.name));
        while (words >> word) {
            if (std::find(small.begin(), small.end(), word) == small.end()) query += word + " ";
        }
        const auto found = g.search_stations(query, 100);
        EXPECT_TRUE(std::any_of(found.begin(), found.end(), [&](const SearchResult& result) {
            return result.station.name == station.name;
        })) << query;
    }
}
