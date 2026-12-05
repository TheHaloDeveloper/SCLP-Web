let tower_lookup = {};
let player_lookup = {};
let game_lookup = {};
let pack_info = {};
let pack_counts = {};
let tower_names = {};
let victors_by_tower = {};
let pack_victors = {};
let player_hardest = {};
let diff_counts = {};
let player_towers = {};
let tower_creators_expanded = false;
let player_created_towers = [];

let my_enjoyability = mine;

function victors(id) {
    return victors_by_tower[id].length;
}

function derive_data() {
    victors_by_tower = Object.fromEntries(towers.map(t => [t.id, []]));
    pack_victors = Object.fromEntries(packs.map(p => [p.id, []]));
    for (let p of players) {
        let done = new Set(p.completions);
        let owned = p.completions.map(id => tower_lookup[id]).filter(Boolean);
        let counts = {};
        for (let t of owned) {
            let diff = diff_name(t.difficulty);
            counts[diff] = (counts[diff] || 0) + 1;
            victors_by_tower[t.id].push(p.id);
        }
        player_hardest[p.id] = owned.reduce((max, t) => Math.max(max, t.difficulty), 0);
        diff_counts[p.id] = counts;
        player_towers[p.id] = owned.sort((a, b) => a.rank - b.rank).map(t => t.id);
        for (let pack of packs) {
            if (pack.towers.length && pack.towers.every(id => done.has(id))) pack_victors[pack.id].push(p.id);
        }
    }
    pack_counts = {};
    for (let ids of Object.values(pack_victors)) {
        for (let id of ids) pack_counts[id] = (pack_counts[id] || 0) + 1;
    }
}

function add_completion(player, id) {
    let tower = tower_lookup[id];
    player.completions.push(id);
    player.xp += tower.xp;
    player.total_xp += tower.xp;
    let done = new Set(player.completions);
    for (let pack of packs) {
        if (pack.towers.includes(id) && pack.towers.every(tid => done.has(tid))) player.total_xp += pack.xp;
    }
}

function build_lookups() {
    tower_lookup = Object.fromEntries(towers.map(t => [t.id, t]));
    player_lookup = Object.fromEntries(players.map(p => [p.id, p]));
    game_lookup = Object.fromEntries(games.map(g => [g.abbr, g]));
    for (let t of towers) Object.assign(t, ratings[t.id] || {enjoyability: null, votes: 0});
    let me_player = checked_player();
    if (me_player) {
        for (let id of my_completions) {
            if (tower_lookup[id] && !me_player.completions.includes(id)) add_completion(me_player, id);
        }
    }
    derive_data();
    tower_names = Object.fromEntries(towers.map(t => {
        let others = [...t.alternate_names, ...t.previous_names].filter(n => n.length > 1);
        return [t.id, [t.name, abbr(t.name), ...others, ...others.map(abbr)].map(n => n.toLowerCase())];
    }));

    pack_info = Object.fromEntries(packs.map(p => [p.id, {
        hardest: hardest(p.towers),
        avg_diff: avg_diff(p.towers),
        avg_quality: avg_quality(p.towers),
        avg_enjoyability: avg_enjoyability(p.towers),
    }]));
    [...packs].sort((a, b) => b.xp - a.xp).forEach((p, i) => pack_info[p.id].rank = i + 1);
}

function td_right(html) {
    return `<td class="end">${html}</td>`;
}

function empty_row(msg) {
    return `<tr><td colspan="3" class="muted center">${msg}</td></tr>`;
}

function diff_span(d) {
    return `<span class="${diff_name(d)}">${format_num(d)}</span>`;
}

function plain_click(event) {
    return event.button == 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
}

function open_tower_row_link(event, id) {
    if (!plain_click(event)) return true;
    open_tower(id);
    return false;
}

function open_player_row_link(event, id, rank) {
    if (!plain_click(event)) return true;
    open_player(id, rank);
    return false;
}

function middle_click(event, url) {
    if (event.button != 1) return;
    event.preventDefault();
    window.open(url, "_blank", "noopener");
}

function tower_row(t, last, button = "tower-link", attrs = "") {
    return `
        <tr ${attrs}>
            <td class="${diff_name(t.difficulty)}">#${t.rank}</td>
            <td><a class="table-row-link ${button}" href="/?t=${t.id}" onclick="return open_tower_row_link(event, ${t.id})">${esc(t.name)}</a></td>
            ${last}
        </tr>
    `;
}

function diff_row(t, button) {
    return tower_row(t, `<td>${diff_span(t.difficulty)}</td>`, button);
}

function pack_button(pack, button = "pack-link") {
    return `<button class="${button}" onclick="open_pack('${pack.id}')" onmousedown="middle_click(event, '/?pk=${encodeURIComponent(pack.id)}')">${esc(pack.name)}</button>`;
}

function player_row(player, rank, last) {
    return `
        <tr data-name="${esc(player.username.toLowerCase())}">
            <td>#${rank}</td>
            <td><a class="table-row-link player-link" href="/?u=${player.id}" onclick="return open_player_row_link(event, '${player.id}', ${rank})">${role(player.username, true)}</a></td>
            ${last}
        </tr>
    `;
}

let tables = {};

function render_rows(table, items, row) {
    tables[table] = {items, row, count: 0};
    $("#" + table).empty();
    more_rows(table);
}

function more_rows(table) {
    let state = tables[table];
    if (state.count >= state.items.length) return;
    let next = state.items.slice(state.count, state.count + 100);
    state.count += next.length;
    $("#" + table).append(next.map(state.row).join(""));
}

function render_victors(table, ids, empty) {
    if (!ids.length) {
        delete tables[table];
        $("#" + table).html(empty_row(empty));
        return;
    }
    render_rows(table, ids, id => {
        let p = player_lookup[id];
        return player_row(p, p.rank, td_right(`Level ${level_text(p.total_xp, true)}`));
    });
}

$(".list, #tower-details, #pack-details, #player-details").on("scroll", function () {
    if (this.scrollTop + this.clientHeight < this.scrollHeight - 800) return;
    $(this).find("table").each((i, table) => tables[table.id] && more_rows(table.id));
});

function diff_range() {
    return [+$("#diff-min").val(), +$("#diff-max").val()];
}

function render_towers() {
    let sort = $("#tower-sort").val() || "difficulty";
    let sign = $("#tower-sort-dir").attr("data-dir") == "asc" ? -1 : 1;
    let value = {
        difficulty: t => -t.rank,
        victors: t => victors(t.id),
        quality: t => -QUALITY_ORDER[t.quality],
        enjoyability: tower_enjoyability,
        length: t => t.length,
    }[sort];
    let last = {
        difficulty: t => diff_span(t.difficulty),
        victors: t => victors(t.id),
        quality: t => quality_span(t.quality),
        enjoyability: t => enjoyability_span(tower_enjoyability(t)),
        length: t => `${t.length}+`,
    }[sort];

    let search = query();
    let place = $("#game-filter").val();
    let [low, high] = diff_range();
    let player = checked_player();
    let done_towers = new Set(player ? player.completions : []);

    let matches = towers.filter(t => {
        if (sort == "length" && !t.length) return false;
        if (sort == "quality" && t.quality == null) return false;
        if (sort == "enjoyability" && tower_enjoyability(t) == null) return false;
        return tower_names[t.id].some(name => name.includes(search)) && t.difficulty >= low && t.difficulty <= high && (!place || t.places.some(p => p[0] == place));
    });
    matches.sort((a, b) => sign * (value(b) - value(a)) || sign * (b.rank - a.rank));
    render_rows("towers-table", matches, t => tower_row(t, td_right(last(t)), done_towers.has(t.id) ? "tower-link-done" : "tower-link", `data-id="${t.id}"`));
}

function render_players() {
    let sort = $("#player-sort").val() || "xp";
    let asc = $("#player-sort-dir").attr("data-dir") == "asc";
    let sign = asc ? -1 : 1;
    let diff = sort.startsWith("most-") ? title_case(sort.slice(5)) : null;
    let value = {
        xp: p => p.total_xp,
        completions: p => p.completions.length,
        packs: p => pack_counts[p.id] || 0,
        hardest: p => player_hardest[p.id],
    }[sort] || (p => diff_counts[p.id][diff] || 0);
    let text = {
        xp: v => `Level ${level_text(v, true)}`,
        completions: v => `${v} SCs`,
        packs: v => `${v} Packs`,
        hardest: v => diff_span(v),
    }[sort] || (v => `<span class="${diff}">${v} ${diff}s</span>`);

    let search = query();
    let country = $("#country-filter").val();
    let ranked = [...players].sort((a, b) => sign * (value(b) - value(a)) || b.total_xp - a.total_xp).filter(p => value(p) != 0 || !(asc || diff));

    let matches = [];
    ranked.forEach((p, i) => {
        if (p.username.toLowerCase().includes(search) && (!country || p.nationality == country)) matches.push([p, i + 1, value(p)]);
    });
    render_rows("players-table", matches, ([p, rank, v]) => player_row(p, rank, td_right(text(v))));
}

function filter_packs() {
    let search = query();
    filter_rows("packs-table", row => row.dataset.name.includes(search));
}

function checked_player() {
    if (!me) return false;
    return player_lookup[me.id];
}

function done_count(pack, player) {
    return player ? pack.towers.filter(id => player.completions.includes(id)).length : 0;
}

function render_packs() {
    let sort = $("#pack-sort").val() || "xp";
    let sign = $("#pack-sort-dir").attr("data-dir") == "asc" ? -1 : 1;
    let player = checked_player();
    let value = {
        xp: p => p.xp,
        towers: p => p.towers.length,
        hardest: p => pack_info[p.id].hardest,
        progress_towers_left: p => p.towers.length - done_count(p, player),
        progress_percentage: p => p.towers.length ? done_count(p, player) / p.towers.length : 0,
        quality: p => -QUALITY_ORDER[pack_info[p.id].avg_quality],
        enjoyability: p => pack_info[p.id].avg_enjoyability,
        victors: p => pack_victors[p.id].length,
    }[sort];
    let last = {
        xp: p => `${format_num(p.xp)} XP`,
        towers: p => `${done_count(p, player)}/${p.towers.length}`,
        hardest: p => diff_span(pack_info[p.id].hardest),
        progress_towers_left: p => `${p.towers.length - done_count(p, player)} left`,
        progress_percentage: p => `${(value(p) * 100).toFixed(1)}%`,
        quality: p => quality_span(pack_info[p.id].avg_quality),
        enjoyability: p => enjoyability_span(pack_info[p.id].avg_enjoyability),
        victors: p => pack_victors[p.id].length,
    }[sort];

    let sorted_packs = packs.filter(p => (sort != "quality" || pack_info[p.id].avg_quality != null) && (sort != "enjoyability" || pack_info[p.id].avg_enjoyability != null));
    sorted_packs.sort((a, b) => sign * (value(b) - value(a)) || (sort == "xp" ? -sign * (pack_info[b.id].rank - pack_info[a.id].rank) : 0));

    $("#packs-table").html(sorted_packs.map(pack => {
        let done = pack.towers.length > 0 && done_count(pack, player) == pack.towers.length;
        return `
            <tr data-name="${esc(pack.name.toLowerCase())}">
                <td class="${diff_name(pack_info[pack.id].avg_diff)}">#${pack_info[pack.id].rank}</td>
                <td>${pack_button(pack, done ? "pack-link-done" : "pack-link")}</td>
                ${td_right(last(pack))}
            </tr>
        `;
    }).join(""));
    filter_packs();
}

function open_pack(id) {
    current_pack_id = id;
    open_page("Packs", true);
    let pack = packs.find(p => p.id == id);
    let player = checked_player();
    let victor_ids = pack_victors[id];

    $("#pack-name").html(esc(pack.name));
    $("#pack-progress").html(`${done_count(pack, player)}/${pack.towers.length}`);
    $("#pack-bonus").html(`${format_num(pack.xp)} XP`);
    $("#pack-victor-count").html(victor_ids.length);

    let pack_towers = pack.towers.map(tid => tower_lookup[tid]).filter(Boolean).sort((a, b) => a.difficulty - b.difficulty);
    $("#pack-towers").html(pack_towers.map(t => diff_row(t, player && player.completions.includes(t.id) ? "tower-link-done" : "tower-link")).join(""));
    render_victors("pack-victors", victor_ids, "No pack victors yet");
}

function range_color(value) {
    let stops = [[0x00, 0x3F, 0xFF], [0x00, 0x9F, 0xFF], [0x00, 0xFF, 0xFF], [0xFF, 0xFF, 0xFF], [0xEC, 0xB2, 0xFA], [0x9F, 0x3F, 0xFF]];
    let pos = Math.min(Math.max((value - 8) / 5.99 * 6 - 0.5, 0), 5);
    let i = Math.min(Math.floor(pos), 4);
    return `rgb(${stops[i].map((c, k) => Math.round(c + (stops[i + 1][k] - c) * (pos - i))).join(",")})`;
}

function show_range() {
    let [low, high] = diff_range();
    $("#diff-min").css("--knob", range_color(low));
    $("#diff-max").css("--knob", range_color(high));
    $("#diff-min-text").val(format_num(low));
    $("#diff-max-text").val(format_num(high));
    $("#range-dim-low").css("width", `${(low - 8) / 5.99 * 100}%`);
    $("#range-dim-high").css("width", `${(13.99 - high) / 5.99 * 100}%`);
}

$("#diff-min, #diff-max").on("input", function () {
    let [low, high] = diff_range();
    if (low > high) $(this.id == "diff-min" ? "#diff-max" : "#diff-min").val(this.value);
    show_range();
});
$(".range").on("pointerdown", function (e) {
    if ($(e.target).is("input")) return;
    let box = this.getBoundingClientRect();
    let to_value = x => Math.round((8 + Math.min(Math.max((x - box.left - 9) / (box.width - 18), 0), 1) * 5.99) * 100) / 100;
    let value = to_value(e.clientX);
    let [low, high] = diff_range();
    let knob = $(value - low < high - value ? "#diff-min" : "#diff-max");
    knob.val(value).trigger("input");
    $(document).on("pointermove.range", e => knob.val(to_value(e.clientX)).trigger("input"));
    $(document).one("pointerup.range", () => $(document).off("pointermove.range"));
    e.preventDefault();
});
$(".diff-text").on("change", function () {
    let value = Math.round(parseFloat(this.value) * 100) / 100;
    if (!isNaN(value)) $(this.id == "diff-min-text" ? "#diff-min" : "#diff-max").val(Math.min(Math.max(value, 8), 13.99)).trigger("input");
    show_range();
});
$(".diff-text").on("keydown", function (e) {
    if (e.key == "Enter") this.blur();
    if (e.key != "ArrowUp" && e.key != "ArrowDown") return;
    e.preventDefault();
    let slider = $(this.id == "diff-min-text" ? "#diff-min" : "#diff-max");
    let step = e.shiftKey ? 0.1 : 0.01;
    slider.val(Math.min(Math.max(Math.round((+slider.val() + (e.key == "ArrowUp" ? step : -step)) * 100) / 100, 8), 13.99)).trigger("input");
});
$("#game-filter, #diff-min, #diff-max").on("input", render_towers);
$("#country-filter").on("change", render_players);

function bind_sort(name, sort, dir, render) {
    let select = $(`#${name}-sort`);
    let button = $(`#${name}-sort-dir`);
    let show = d => button.attr("data-dir", d).html(d == "desc" ? "↓" : "↑");

    select.val(localStorage.getItem(`sclp-${name}-sort`) || sort);
    select.on("change", function () {
        localStorage.setItem(`sclp-${name}-sort`, $(this).val());
        render();
    });

    show(localStorage.getItem(`sclp-${name}-sort-dir`) || dir);
    button.on("click", function () {
        let next = button.attr("data-dir") == "asc" ? "desc" : "asc";
        show(next);
        localStorage.setItem(`sclp-${name}-sort-dir`, next);
        render();
    });
}
bind_sort("tower", "difficulty", "desc", render_towers);
bind_sort("player", "xp", "desc", render_players);
bind_sort("pack", "xp", "asc", render_packs);

function places_html(tower) {
    return tower.places.map(([abbr, extra]) => {
        let href = abbr == "Place" ? tower.place_link : game_lookup[abbr]?.link;
        let label = esc([abbr, extra].filter(Boolean).join(", "));
        return href ? `<a href='${esc(href)}' target='_blank'>${label}</a>` : label;
    }).join(" / ");
}

function entity_link(kind, key, label) {
    return `<a href="/?${kind}=${encodeURIComponent(key)}" data-open="${kind}" data-key="${encodeURIComponent(key)}">${label}</a>`;
}

$(document).on("click", "a[data-open]", function (e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.which > 1) return;
    e.preventDefault();
    let key = decodeURIComponent(this.getAttribute("data-key"));
    let kind = this.getAttribute("data-open");
    if (kind == "u") open_player(key);
    else if (kind == "pk") open_pack(key);
    else open_tower(+key);
});

function render_tower_creators(creators) {
    let creator_links = names => names.map(c => {
        let player = find_player(c);
        return player ? entity_link("u", player.id, esc(c)) : esc(c);
    }).join(", ");
    let toggle = label => `<button type="button" class="link-button" onclick="toggle_tower_creators()">${label}</button>`;
    if (creators.length <= 5) return creator_links(creators);
    if (tower_creators_expanded) {
        return `${creator_links(creators)} ${toggle("(Show Less)")}`;
    }
    return `${creator_links(creators.slice(0, 4))}, ${toggle(`and ${creators.length - 4} other creators`)}`;
}

function toggle_tower_creators() {
    tower_creators_expanded = !tower_creators_expanded;
    $("#tower-creator").html(row_html("Creators", render_tower_creators(tower_lookup[current_tower_id].creators)));
}

function row_html(label, value) {
    return `<span class="label">${label}</span><span>${value}</span>`;
}

function show_info(selector, content, method = "html") {
    $(selector)[method](content).toggle(Boolean(content));
}

function render_enjoyability(tower) {
    let player = checked_player();
    show_info("#tower-enjoyability", row_html("Enjoyability", `${enjoyability_span(tower_enjoyability(tower))} (${tower.votes == 1 ? "1 vote" : `${tower.votes || "no"} votes`})`));
    show_info("#tower-check", player && tower.checkable && !player.completions.includes(tower.id) ? `<span class="label">Badge</span><span><button id="check-badge">Check</button> <span id="check-error"></span></span>` : "");
    show_info("#tower-rating", player && player.completions.includes(tower.id) ? row_html("Your rating", `<input type="number" id="my-rating" min="0" max="100" value="${my_enjoyability[tower.id] ?? ""}"> <button id="rating-save">Save</button> <span id="rating-error"></span>`) : "");
}

$(document).on("click", "#rating-save", function () {
    let rating = $("#my-rating").val().trim();
    rating = rating == "" ? null : Number(rating);
    fetch("/enjoyability", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({tower_id: current_tower_id, rating})}).then(r => r.json().then(body => ({ok: r.ok, body}))).then(({ok, body}) => {
        if (!ok) return $("#rating-error").text(body.error);
        let tower = tower_lookup[current_tower_id];
        tower.enjoyability = body.enjoyability;
        tower.votes = body.votes;
        if (rating == null) delete my_enjoyability[tower.id];
        else my_enjoyability[tower.id] = rating;
        for (let p of packs) pack_info[p.id].avg_enjoyability = avg_enjoyability(p.towers);
        render_enjoyability(tower);
    });
});

let check_errors = {
    missing: "Badge not found.",
    private: "Your inventory is private.",
    error: "Could not check. Try again later.",
};

$(document).on("click", "#check-badge", function () {
    let id = current_tower_id;
    $(this).prop("disabled", true);
    fetch("/check_tower", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({tower_id: id})}).then(r => r.json()).catch(() => ({status: "error"})).then(({status, seconds}) => {
        if (status != "added" && status != "have") {
            $("#check-badge").prop("disabled", false);
            return $("#check-error").text(status == "wait" ? `Try again in ${Math.floor(seconds / 60)}m ${seconds % 60}s.` : check_errors[status] || check_errors.error);
        }
        let player = checked_player();
        if (!player.completions.includes(id)) add_completion(player, id);
        derive_data();
        render_towers();
        render_players();
        render_packs();
        if (current_tower_id == id) open_tower(id);
    });
});

function open_tower(id) {
    current_tower_id = id;
    tower_creators_expanded = false;
    open_page("Towers", true);
    let tower = tower_lookup[id];
    let diff = diff_name(tower.difficulty);

    let known_as = (field, label) => {
        let names = tower[field].join(", ");
        return names ? `${label}: ${names}` : "";
    };

    $("#tower-name").html(`(${esc(abbr(tower.name))}) ${esc(tower.name)}`);
    show_info("#tower-alternate-names", known_as("alternate_names", "also known as"), "text");
    show_info("#tower-previous-names", known_as("previous_names", "previously known as"), "text");
    $("#tower-diff").html(`<span class="${diff}">${sub_range(tower.difficulty)} ${diff}</span> (${format_num(tower.difficulty)})`);
    $("#tower-location").html(places_html(tower));
    $("#tower-rank").html(tower.rank);
    show_info("#tower-creator", tower.creators.length ? row_html("Creators", render_tower_creators(tower.creators)) : "");
    $("#tower-xp").html(tower.xp);
    $("#tower-victor-count").html(victors(id));
    show_info("#tower-quality", tower.quality ? row_html("Quality", quality_span(tower.quality)) : "");
    render_enjoyability(tower);
    show_info("#tower-length", tower.length ? row_html("Length", `${tower.length}+ minutes`) : "");
    let tower_packs = packs.filter(pack => pack.towers.includes(id));
    show_info("#tower-packs", tower_packs.length ? row_html("Packs", tower_packs.map(pack => entity_link("pk", pack.id, esc(pack.name))).join(", ")) : "");
    render_victors("tower-victors", victors_by_tower[id], "No SCLP victors yet");
}

function level_text(xp, level_only) {
    let level = 0;
    let need = 175;
    while (xp >= need) {
        xp -= need;
        level++;
        need = 150 + 25 * (level + 1) ** 2;
    }
    return level_only ? level : `${level} (${xp}/${need})`;
}

function role(name, html = false) {
    let found = roles[name];
    if (!html) return found || "";
    if (found) return colored(esc(name), role_colors[found]);
    return cool_members.includes(name) ? `<span class="cool">${esc(name)}</span>` : esc(name);
}

function add_badges(player, role) {
    let badges = [];
    if (player.rank <= 3) badges.push(`top${player.rank}`);
    if (role != "" && !role.includes("Former")) badges.push("staff");

    let sc_level = [500, 400, 300, 200, 100, 50].find(level => player.completions.length >= level);
    if (sc_level) badges.push(sc_level);

    let top = hardest(player.completions);
    if (top >= 1100) badges.push(diff_name(top).toLowerCase());

    $("#player-name").append(badges.map(b => `<img src='/static/images/badges/${b}.png' class="badge">`).join(""));
}

function flag_html(x) {
    if (!x) return `<span class="fi-placeholder" title="Unknown"></span>`;
    return `<span class="fi fi-${x.toLowerCase()}" title="${x.toUpperCase()}"></span>`;
}

function show_player_tower_view(view) {
    let panes = {completions: "#player-towers", packs: "#player-packs", creations: "#player-creations"};
    for (let [name, pane] of Object.entries(panes)) {
        $(pane).toggleClass("hidden", name != view);
        $(`#player-${name}-tab`).toggleClass("active", name == view).attr("aria-pressed", String(name == view));
    }
    $("#player-creation-filters").toggleClass("hidden", view != "creations");
}

function render_player_creations() {
    let solo = player_created_towers.filter(t => t.creators.length == 1);
    $("#player-creation-filter option[value=all]").text(`All creations (${player_created_towers.length})`);
    $("#player-creation-filter option[value=solo]").text(`Solo projects (${solo.length})`);
    $("#player-creation-filter option[value=collab]").text(`Collaborations (${player_created_towers.length - solo.length})`);
    let kind = $("#player-creation-filter").val();
    $("#player-creations").html(player_created_towers.filter(t => kind == "all" || (kind == "solo") == (t.creators.length == 1)).map(t => diff_row(t)).join(""));
}

function open_player(key, rank) {
    let player = find_player(key);
    if (!player) return;
    let username = player.username;
    current_player_id = player.id;
    open_page("Leaderboard", true);
    let job = role(username);
    let counts = diff_counts[player.id];
    let sum = (a, b) => a + b;
    let percent = (got, total) => (total ? got / total * 100 : 0).toFixed(2);
    let got_all = Object.values(counts).reduce(sum, 0);
    let total_all = Object.values(diff_totals).reduce(sum, 0);

    $("#player-name").html(`${esc(username)} ${flag_html(player.nationality)}`);
    $("#player-role").html(job ? colored(esc(job), role_colors[job]) : "");
    $("#player-xp").html(format_num(player.total_xp));
    $("#player-level").html(level_text(player.total_xp));
    $("#player-rank").html(`#${rank || player.rank}`);

    let diff_rows = [8, 9, 10, 11, 12, 13].map(d => {
        let diff = diff_name(d);
        let got = counts[diff] || 0;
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

    let completed = player_towers[player.id];
    render_rows("player-towers", completed, id => diff_row(tower_lookup[id]));
    let created = towers.filter(t => t.creators.some(creator => creator.toLowerCase() == username.toLowerCase()))
        .sort((a, b) => b.difficulty - a.difficulty || a.rank - b.rank);
    player_created_towers = created;
    render_player_creations();
    let completed_packs = packs.filter(pack => pack_victors[pack.id].includes(player.id))
        .sort((a, b) => pack_info[a.id].rank - pack_info[b.id].rank);
    $("#player-packs").html(completed_packs.length ? completed_packs.map(pack => `
        <tr>
            <td class="${diff_name(pack_info[pack.id].avg_diff)}">#${pack_info[pack.id].rank}</td>
            <td>${pack_button(pack)}</td>
            ${td_right(`${format_num(pack.xp)} XP`)}
        </tr>
    `).join("") : empty_row("No packs completed"));
    $("#player-completions-tab").text(`Completions (${completed.length})`);
    $("#player-packs-tab").text(`Packs (${completed_packs.length})`);
    $("#player-creations-tab").text(`Creations (${created.length})`);
    let has_tabs = created.length > 0 || completed_packs.length > 0;
    $("#player-tower-view-title").toggleClass("hidden", has_tabs);
    $("#player-tower-views").toggleClass("hidden", !has_tabs);
    $("#player-completions-tab").toggleClass("hidden", !has_tabs);
    $("#player-packs-tab").toggleClass("hidden", completed_packs.length == 0);
    $("#player-creations-tab").toggleClass("hidden", created.length == 0); //this logic kinda ehhhhh
    show_player_tower_view("completions");

    add_badges(player, job);
}

$("#player-creation-filter").on("change", render_player_creations);

$("#game-filter").html("<option value=''>All</option><option value='Place'>Place</option>");
for (let game of games) {
    $("#game-filter").append(`<option value='${esc(game.abbr)}'>${esc(game.abbr)}</option>`);
}

window.addEventListener('popstate', event => restore(() => {
    if (!route(new URLSearchParams(window.location.search)) && event.state && event.state.page) {
        open_page(event.state.page);
    }
}));

show_range();
build_lookups();
render_towers();
render_players();
render_packs();

let countries = [...new Set(players.map(p => p.nationality).filter(Boolean))].sort();
for (let code of countries) {
    $("#country-filter").append(`<option value="${code}">${code.toUpperCase()}</option>`);
}

restore(() => {
    open_player(players[0].id);
    open_pack(packs[0].id);
    open_tower(towers[0].id);
    if (!route(new URLSearchParams(window.location.search))) open_page("Home");
});
window.history.replaceState({page: current_page}, '', current_url());

fetch("/get_scotw").then(res => res.json()).then(data => {
    scotw = data;
    render_scotw();
});
