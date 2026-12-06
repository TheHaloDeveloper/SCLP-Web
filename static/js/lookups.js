import {state, towers, players, packs, games, ratings, victor_counts} from "/static/js/state.js";
import {abbr} from "/static/js/util.js";
import {avg_quality, avg_enjoyability} from "/static/js/ratings.js";

export function build_lookups() {
    state.tower_lookup = Object.fromEntries(towers.map(t => [t.id, t]));
    state.player_lookup = Object.fromEntries(players.map(p => [p.id, p]));
    state.game_lookup = Object.fromEntries(games.map(g => [g.abbr, g]));
    for (let t of towers) Object.assign(t, ratings[t.id] || {enjoyability: null, votes: 0}, {victors: victor_counts.tower[t.id] ?? 0});
    for (let p of packs) p.victors = victor_counts.pack[p.id] ?? 0;

    state.tower_names = Object.fromEntries(towers.map(t => {
        let others = [...t.alternate_names, ...t.previous_names].filter(n => n.length > 1);
        return [t.id, [t.name, abbr(t.name), ...others, ...others.map(abbr)].map(n => n.toLowerCase())];
    }));

    state.pack_info = Object.fromEntries(packs.map(p => [p.id, {
        avg_quality: avg_quality(p.towers),
        avg_enjoyability: avg_enjoyability(p.towers),
    }]));
}
