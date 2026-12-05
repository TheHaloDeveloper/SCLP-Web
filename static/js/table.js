import {state, cool_members, roles, role_colors} from "/static/js/state.js";
import {esc, colored, diff_name, diff_span} from "/static/js/util.js";

let tables = {};

export function open_attrs(kind, key, rank) {
    return `data-open="${kind}" data-key="${encodeURIComponent(key)}"${rank == null ? "" : ` data-rank="${rank}"`}`;
}

export function entity_link(kind, key, label) {
    return `<a href="/?${kind}=${encodeURIComponent(key)}" ${open_attrs(kind, key)}>${label}</a>`;
}

export function td_right(html) {
    return `<td class="end">${html}</td>`;
}

export function empty_row(msg) {
    return `<tr><td colspan="3" class="muted center">${msg}</td></tr>`;
}

export function role(name, html = false) {
    let found = roles[name];
    if (!html) return found || "";
    if (found) return colored(esc(name), role_colors[found]);
    return cool_members.includes(name) ? `<span class="cool">${esc(name)}</span>` : esc(name);
}

export function tower_row(t, last, button = "tower-link", attrs = "") {
    return `
        <tr ${attrs}>
            <td class="${diff_name(t.difficulty)}">#${t.rank}</td>
            <td><a class="table-row-link ${button}" href="/?t=${t.id}" ${open_attrs("t", t.id)}>${esc(t.name)}</a></td>
            ${last}
        </tr>
    `;
}

export function diff_row(t, button) {
    return tower_row(t, `<td>${diff_span(t.difficulty)}</td>`, button);
}

export function pack_button(pack, button = "pack-link") {
    return `<button class="${button}" ${open_attrs("pk", pack.id)}>${esc(pack.name)}</button>`;
}

export function player_row(player, rank, last) {
    return `
        <tr data-name="${esc(player.username.toLowerCase())}">
            <td>#${rank}</td>
            <td><a class="table-row-link player-link" href="/?u=${player.id}" ${open_attrs("u", player.id, rank)}>${role(player.username, true)}</a></td>
            ${last}
        </tr>
    `;
}

export function render_rows(table, items, row) {
    tables[table] = {items, row, count: 0};
    $("#" + table).empty();
    more_rows(table);
}

function more_rows(table) {
    let rows = tables[table];
    if (rows.count >= rows.items.length) return;
    let next = rows.items.slice(rows.count, rows.count + 100);
    rows.count += next.length;
    $("#" + table).append(next.map(rows.row).join(""));
}

export function render_victors(table, ids, empty) {
    if (!ids.length) {
        delete tables[table];
        $("#" + table).html(empty_row(empty));
        return;
    }
    render_rows(table, ids, id => {
        let p = state.player_lookup[id];
        return player_row(p, p.rank, td_right(`Level ${p.level}`));
    });
}

export function filter_rows(table, keep) {
    for (let row of document.getElementById(table).rows) {
        row.style.display = keep(row) ? "" : "none";
    }
}

export function init_table_scroll() {
    $(".list, #tower-details, #pack-details, #player-details").on("scroll", function () {
        if (this.scrollTop + this.clientHeight < this.scrollHeight - 800) return;
        $(this).find("table").each((i, table) => tables[table.id] && more_rows(table.id));
    });
}
