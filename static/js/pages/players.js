import {state, players, packs, diffs, diff_totals, towers, find_player, role_colors} from "/static/js/state.js";
import {esc, colored, diff_name, diff_span, format_num} from "/static/js/util.js";
import {td_right, player_row, pack_button, diff_row, empty_row, render_rows, role} from "/static/js/table.js";
import {fetch_json} from "/static/js/api.js";
import {open_page, openers, searches, query} from "/static/js/router.js";
import {read_sort, sort_items, bind_sort} from "/static/js/sort.js";

let columns = {
    xp: {value: p => p.total_xp, show: p => `Level ${p.level}`},
    completions: {value: p => p.sc, show: p => `${p.sc} SCs`},
    packs: {value: p => p.pack_count, show: p => `${p.pack_count} Packs`},
    hardest: {value: p => p.hardest, show: p => diff_span(p.hardest)},
};
for (let [i, [, name]] of diffs.slice(0, 6).entries()) {
    columns[`most-${name.toLowerCase()}`] = {value: p => p.diff_counts[i], show: p => `<span class="${name}">${p.diff_counts[i]} ${name}s</span>`};
}

let created_towers = [];

export function render_players() {
    let sort = read_sort("player", "xp");
    let {value, show} = columns[sort.key];
    let hide_zero = sort.sign < 0 || sort.key.startsWith("most-");
    let ranked = sort_items(players.filter(p => p.total_xp && (!hide_zero || value(p) != 0)), columns, sort, (a, b) => b.total_xp - a.total_xp);

    let search = query();
    let country = $("#country-filter").val();
    let matches = [];
    ranked.forEach((p, i) => {
        if (p.username.toLowerCase().includes(search) && (!country || p.nationality == country)) matches.push([p, i + 1]);
    });
    render_rows("players-table", matches, ([p, rank]) => player_row(p, rank, td_right(show(p))));
}

function add_badges(player, job) {
    let badges = [];
    if ([1, 2, 3].includes(player.rank)) badges.push(`top${player.rank}`);
    if (job != "" && !job.includes("Former")) badges.push("staff");

    let sc_level = [500, 400, 300, 200, 100, 50].find(level => player.sc >= level);
    if (sc_level) badges.push(sc_level);

    if (player.hardest >= 11) badges.push(diff_name(player.hardest).toLowerCase());

    $("#player-name").append(badges.map(b => `<img src='/static/images/badges/${b}.png' class="badge">`).join(""));
}

function flag_html(x) {
    if (!x) return `<span class="fi-placeholder" title="Unknown"></span>`;
    return `<span class="fi fi-${x.toLowerCase()}" title="${x.toUpperCase()}"></span>`;
}

function show_view(view) {
    let panes = {completions: "#player-towers", packs: "#player-packs", creations: "#player-creations"};
    for (let [name, pane] of Object.entries(panes)) {
        $(pane).toggleClass("hidden", name != view);
        $(`#player-${name}-tab`).toggleClass("active", name == view).attr("aria-pressed", String(name == view));
    }
    $("#player-creation-filters").toggleClass("hidden", view != "creations");
}

function render_creations() {
    let solo = created_towers.filter(t => t.creators.length == 1);
    $("#player-creation-filter option[value=all]").text(`All creations (${created_towers.length})`);
    $("#player-creation-filter option[value=solo]").text(`Solo projects (${solo.length})`);
    $("#player-creation-filter option[value=collab]").text(`Collaborations (${created_towers.length - solo.length})`);
    let kind = $("#player-creation-filter").val();
    $("#player-creations").html(created_towers.filter(t => kind == "all" || (kind == "solo") == (t.creators.length == 1)).map(t => diff_row(t)).join(""));
}

export function open_player(key, rank) {
    let player = find_player(key);
    if (!player) return;
    let username = player.username;
    state.player_id = player.id;
    open_page("Leaderboard", true);
    let job = role(username);
    let sum = (a, b) => a + b;
    let percent = (got, total) => (total ? got / total * 100 : 0).toFixed(2);
    let got_all = player.diff_counts.reduce(sum, 0);
    let total_all = Object.values(diff_totals).reduce(sum, 0);

    $("#player-name").html(`${esc(username)} ${flag_html(player.nationality)}`);
    $("#player-role").html(job ? colored(esc(job), role_colors[job]) : "");
    $("#player-xp").html(format_num(player.total_xp));
    $("#player-level").html(`${player.level} (${player.level_xp}/${player.level_need})`);
    $("#player-rank").html(player.rank ? `#${rank || player.rank}` : "Unranked");

    let diff_rows = diffs.slice(0, 6).map(([, diff], i) => {
        let got = player.diff_counts[i];
        let total = diff_totals[diff] || 0;
        return `
            <tr>
                <td class="${diff}">${diff}</td>
                <td>${got}/${total}</td>
                <td>${percent(got, total)}%</td>
            </tr>
        `;
    }).join("");
    $("#player-stats").html(`
        <tr>
            <th>Stats</th>
            <th>${got_all}/${total_all}</th>
            <th>${percent(got_all, total_all)}%</th>
        </tr>
    ` + diff_rows);

    $("#player-towers, #player-packs").empty();
    fetch_json(`/api/player/${player.id}.js`).then(({towers: completed, packs: pack_ids}) => {
        if (state.player_id != player.id) return;
        $("#player-completions-tab").text(`Completions (${completed.length})`);
        render_rows("player-towers", completed, id => diff_row(state.tower_lookup[id]));
        let completed_packs = packs.filter(pack => pack_ids.includes(pack.id)).sort((a, b) => a.rank - b.rank);
        $("#player-packs").html(completed_packs.length ? completed_packs.map(pack => `
            <tr>
                <td class="${diff_name(pack.avg_diff)}">#${pack.rank}</td>
                <td>${pack_button(pack)}</td>
                ${td_right(`${format_num(pack.xp)} XP`)}
            </tr>
        `).join("") : empty_row("No packs completed"));
    });
    created_towers = towers.filter(t => t.creators.some(creator => creator.toLowerCase() == username.toLowerCase())).sort((a, b) => b.difficulty - a.difficulty || a.rank - b.rank);
    render_creations();
    $("#player-completions-tab").text(`Completions (${player.sc})`);
    $("#player-packs-tab").text(`Packs (${player.pack_count})`);
    $("#player-creations-tab").text(`Creations (${created_towers.length})`);
    let has_tabs = created_towers.length > 0 || player.pack_count > 0;
    $("#player-tower-view-title").toggleClass("hidden", has_tabs);
    $("#player-tower-views").toggleClass("hidden", !has_tabs);
    $("#player-completions-tab").toggleClass("hidden", !has_tabs);
    $("#player-packs-tab").toggleClass("hidden", player.pack_count == 0);
    $("#player-creations-tab").toggleClass("hidden", created_towers.length == 0);
    show_view("completions");

    add_badges(player, job);
}

export function init_players() {
    bind_sort("player", "xp", "desc", render_players);
    for (let code of [...new Set(players.map(p => p.nationality).filter(Boolean))].sort()) {
        $("#country-filter").append(`<option value="${code}">${code.toUpperCase()}</option>`);
    }
    $("#country-filter").on("change", render_players);
    $("#player-creation-filter").on("change", render_creations);
    $(document).on("click", "[data-view]", function () {
        show_view(this.dataset.view);
    });
    openers.u = open_player;
    searches.Leaderboard = render_players;
}
