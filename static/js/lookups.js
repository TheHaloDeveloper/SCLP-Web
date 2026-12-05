import {state, towers, players, packs, games, ratings} from "/static/js/state.js";
import {abbr} from "/static/js/util.js";
import {avg_quality, avg_enjoyability} from "/static/js/ratings.js";

export function build_lookups() {
    state.tower_lookup = Object.fromEntries(towers.map(t => [t.id, t]));
    state.player_lookup = Object.fromEntries(players.map(p => [p.id, p]));
    state.game_lookup = Object.fromEntries(games.map(g => [g.abbr, g]));
    for (let t of towers) Object.assign(t, ratings[t.id] || {enjoyability: null, votes: 0});

    state.victors_by_tower = Object.fromEntries(towers.map(t => [t.id, []]));
    state.pack_victors = Object.fromEntries(packs.map(p => [p.id, []]));
    for (let p of players) {
        let owned = p.completions.map(id => state.tower_lookup[id]).filter(Boolean);
        for (let t of owned) state.victors_by_tower[t.id].push(p.id);
        for (let id of p.packs) state.pack_victors[id].push(p.id);
        state.player_towers[p.id] = owned.sort((a, b) => a.rank - b.rank).map(t => t.id);
    }

    state.tower_names = Object.fromEntries(towers.map(t => {
        let others = [...t.alternate_names, ...t.previous_names].filter(n => n.length > 1);
        return [t.id, [t.name, abbr(t.name), ...others, ...others.map(abbr)].map(n => n.toLowerCase())];
    }));

    state.pack_info = Object.fromEntries(packs.map(p => [p.id, {
        avg_quality: avg_quality(p.towers),
        avg_enjoyability: avg_enjoyability(p.towers),
    }]));
}
