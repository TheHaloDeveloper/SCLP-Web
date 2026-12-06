export let {towers, players, packs, games, diffs, diff_totals, me, countries, my_country, staff, avatars, roles, role_colors, cool_members, scotw_points, ratings, mine, my_done, players_version, victor_counts} = window;

export let state = {
    tower_lookup: {},
    player_lookup: {},
    game_lookup: {},
    tower_names: {},
    pack_info: {},
    my_done: new Set(my_done),
    page: "Home",
    detail: false,
    tower_id: null,
    player_id: null,
    pack_id: null,
    scotw: null,
};

export function checked_player() {
    return me && state.player_lookup[me.id];
}

export function find_player(key) {
    if (key == null || key == "") return false;
    let lower = String(key).toLowerCase();
    return state.player_lookup[key] || players.find(p => p.username.toLowerCase() == lower) || false;
}
