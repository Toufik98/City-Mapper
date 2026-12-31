/// @file StationToStationTest.cpp
/// @brief Routes between whole stations, on a small graph and on the real network.

#include <gtest/gtest.h>

#include <map>
#include <memory>
#include <string>

#include "core/algorithms/AStar.hpp"
#include "core/algorithms/Dijkstra.hpp"
#include "core/graph/Graph.hpp"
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
    return GraphLoader(std::make_unique<CSVStationParser>(), std::make_unique<CSVConnectionParser>())
        .load(dir + "/s.csv", dir + "/c.csv");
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
