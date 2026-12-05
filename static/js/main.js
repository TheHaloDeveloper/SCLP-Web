import {towers, players, packs, staff} from "/static/js/state.js";
import {esc, colored} from "/static/js/util.js";
import {build_lookups} from "/static/js/lookups.js";
import {init_router, restore, route, open_page, replace_url} from "/static/js/router.js";
import {init_table_scroll} from "/static/js/table.js";
import {init_towers, render_towers, open_tower} from "/static/js/pages/towers.js";
import {init_players, render_players, open_player} from "/static/js/pages/players.js";
import {init_packs, render_packs, open_pack} from "/static/js/pages/packs.js";
import {init_scotw} from "/static/js/pages/scotw.js";

document.querySelectorAll("input").forEach(input => {
    input.setAttribute("autocomplete", "off");
    input.setAttribute("autocorrect", "off");
    input.setAttribute("autocapitalize", "off");
    input.setAttribute("spellcheck", false);
});

for (let {name, color, members} of staff) {
    if (members.length) $("#credits").append(`<h3><div>${colored(`[${name}]`, color)}</div>${members.map(esc).join(", ")}</h3>`);
}

build_lookups();
init_router();
init_table_scroll();
init_towers();
init_players();
init_packs();
render_towers();
render_players();
render_packs();

restore(() => {
    open_player(players[0].id);
    open_pack(packs[0].id);
    open_tower(towers[0].id);
    if (!route(new URLSearchParams(window.location.search))) open_page("Home");
});
replace_url();
init_scotw();
