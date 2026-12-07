import {towers, players, packs, staff, avatars, find_player} from "/static/js/state.js";
import {esc} from "/static/js/util.js";
import {build_lookups} from "/static/js/lookups.js";
import {init_router, restore, route, open_page, replace_url} from "/static/js/router.js";
import {init_table_scroll, open_attrs} from "/static/js/table.js";
import {init_towers, render_towers, open_tower} from "/static/js/pages/towers.js";
import {init_players, render_players, open_player} from "/static/js/pages/players.js";
import {init_packs, render_packs, open_pack} from "/static/js/pages/packs.js";
import {init_scotw} from "/static/js/pages/scotw.js";
import {init_onboard} from "/static/js/onboard.js";

document.querySelectorAll("input").forEach(input => {
    input.setAttribute("autocomplete", "off");
    input.setAttribute("autocorrect", "off");
    input.setAttribute("autocapitalize", "off");
    input.setAttribute("spellcheck", false);
});

$("#staff").html(staff.flatMap(({name, color, members}) => members.map(member => {
    let player = find_player(member);
    let tag = player ? "a" : "span";
    return `<${tag} class="staff"${player ? ` href="/?u=${player.id}" ${open_attrs("u", player.id)}` : ""} style="--c: ${color}"><img${avatars[member] ? ` src="${avatars[member]}"` : ""} alt="" loading="lazy"><b>${esc(member)}<em>${esc(name)}</em></b></${tag}>`;
})).join(""));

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
init_onboard();
replace_url();
init_scotw();
