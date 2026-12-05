import {state, packs, checked_player} from "/static/js/state.js";
import {esc, diff_name, diff_span, format_num} from "/static/js/util.js";
import {QUALITY_ORDER, quality_span, enjoyability_span} from "/static/js/ratings.js";
import {td_right, pack_button, diff_row, render_victors, filter_rows} from "/static/js/table.js";
import {open_page, openers, searches, query} from "/static/js/router.js";
import {read_sort, sort_items, bind_sort} from "/static/js/sort.js";

function done_count(pack, player) {
    return player ? pack.towers.filter(id => player.completions.includes(id)).length : 0;
}

export function filter_packs() {
    let search = query();
    filter_rows("packs-table", row => row.dataset.name.includes(search));
}

export function render_packs() {
    let sort = read_sort("pack", "xp");
    let player = checked_player();
    let left = p => p.towers.length - done_count(p, player);
    let percent = p => p.towers.length ? done_count(p, player) / p.towers.length : 0;
    let columns = {
        xp: {value: p => p.xp, show: p => `${format_num(p.xp)} XP`},
        towers: {value: p => p.towers.length, show: p => `${done_count(p, player)}/${p.towers.length}`},
        hardest: {value: p => p.hardest, show: p => diff_span(p.hardest)},
        progress_towers_left: {value: left, show: p => `${left(p)} left`},
        progress_percentage: {value: percent, show: p => `${(percent(p) * 100).toFixed(1)}%`},
        quality: {value: p => -QUALITY_ORDER[state.pack_info[p.id].avg_quality], show: p => quality_span(state.pack_info[p.id].avg_quality), has: p => state.pack_info[p.id].avg_quality != null},
        enjoyability: {value: p => state.pack_info[p.id].avg_enjoyability, show: p => enjoyability_span(state.pack_info[p.id].avg_enjoyability), has: p => state.pack_info[p.id].avg_enjoyability != null},
        victors: {value: p => state.pack_victors[p.id].length, show: p => state.pack_victors[p.id].length},
    };

    let sorted = sort_items(packs, columns, sort, (a, b, sign) => sort.key == "xp" ? -sign * (b.rank - a.rank) : 0);
    $("#packs-table").html(sorted.map(pack => {
        let done = pack.towers.length > 0 && done_count(pack, player) == pack.towers.length;
        return `
            <tr data-name="${esc(pack.name.toLowerCase())}">
                <td class="${diff_name(pack.avg_diff)}">#${pack.rank}</td>
                <td>${pack_button(pack, done ? "pack-link-done" : "pack-link")}</td>
                ${td_right(columns[sort.key].show(pack))}
            </tr>
        `;
    }).join(""));
    filter_packs();
}

export function open_pack(id) {
    state.pack_id = id;
    open_page("Packs", true);
    let pack = packs.find(p => p.id == id);
    let player = checked_player();
    let victor_ids = state.pack_victors[id];

    $("#pack-name").html(esc(pack.name));
    $("#pack-progress").html(`${done_count(pack, player)}/${pack.towers.length}`);
    $("#pack-bonus").html(`${format_num(pack.xp)} XP`);
    $("#pack-victor-count").html(victor_ids.length);

    let pack_towers = pack.towers.map(tid => state.tower_lookup[tid]).filter(Boolean).sort((a, b) => a.difficulty - b.difficulty);
    $("#pack-towers").html(pack_towers.map(t => diff_row(t, player && player.completions.includes(t.id) ? "tower-link-done" : "tower-link")).join(""));
    render_victors("pack-victors", victor_ids, "No pack victors yet");
}

export function init_packs() {
    bind_sort("pack", "xp", "asc", render_packs);
    openers.pk = open_pack;
    searches.Packs = filter_packs;
}
