import {state, scotw_points} from "/static/js/state.js";
import {esc, diff_name} from "/static/js/util.js";
import {td_right, player_row, filter_rows, open_attrs} from "/static/js/table.js";
import {searches, query} from "/static/js/router.js";

function filter_scotw() {
    let search = query();
    filter_rows("scotw-table", row => row.dataset.name.includes(search));
}

function update_timer() {
    let diff = new Date(state.scotw.Target * 1000) - new Date();

    if (diff <= 0) {
        $("#scotw-timer").text("Updating...");
        return;
    }

    let days = Math.floor(diff / (1000 * 60 * 60 * 24));
    let hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    let minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    let seconds = Math.floor((diff % (1000 * 60)) / 1000);

    $("#scotw-timer").text(`Next tower in: ${days}d ${hours}h ${minutes}m ${seconds}s`);
    setTimeout(update_timer, 1000);
}

function render_scotw() {
    let tower = state.tower_lookup[state.scotw.Tower];
    $("#scotw-title").attr("class", diff_name(tower.difficulty));
    $("#scotw-title").html(`<button class="tower-link" ${open_attrs("t", tower.id)}>${esc(tower.name)}</button>`);

    let lb = scotw_points.map(p => ({player: state.player_lookup[p.id], points: p.points})).sort((a, b) => b.points - a.points || a.player.username.localeCompare(b.player.username));
    $("#scotw-table").html(lb.map((e, i) => player_row(e.player, i + 1, td_right(`${e.points} pts`))).join(""));

    filter_scotw();
    update_timer();
}

export function init_scotw() {
    searches.SCoTW = filter_scotw;
    fetch("/get_scotw").then(res => res.json()).then(data => {
        state.scotw = data;
        render_scotw();
    });
}
