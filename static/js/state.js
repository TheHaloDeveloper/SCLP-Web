export let {towers, players, packs, games, diffs, diff_totals, me, staff, roles, role_colors, cool_members, scotw_points, ratings, mine} = window;

export let state = {
    tower_lookup: {},
    player_lookup: {},
    game_lookup: {},
    tower_names: {},
    pack_info: {},
    victors_by_tower: {},
    pack_victors: {},
    player_towers: {},
    page: "Home",
    detail: false,
    tower_id: null,
    player_id: null,
    pack_id: null,
    scotw: null,
};

export function victors(id) {
    return state.victors_by_tower[id].length;
}

export function checked_player() {
    return me && state.player_lookup[me.id];
}

export function find_player(key) {
    if (key == null || key == "") return false;
    let lower = String(key).toLowerCase();
    return state.player_lookup[key] || players.find(p => p.username.toLowerCase() == lower) || false;
}
