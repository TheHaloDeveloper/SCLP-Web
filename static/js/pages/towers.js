import {state, towers, packs, games, mine, checked_player, find_player} from "/static/js/state.js";
import {esc, abbr, diff_name, diff_span, format_num, sub_range} from "/static/js/util.js";
import {QUALITY_ORDER, quality_span, enjoyability_span, tower_enjoyability, avg_enjoyability} from "/static/js/ratings.js";
import {td_right, tower_row, render_rows, render_victors, entity_link} from "/static/js/table.js";
import {fetch_json} from "/static/js/api.js";
import {open_page, openers, searches, query} from "/static/js/router.js";
import {read_sort, sort_items, bind_sort} from "/static/js/sort.js";

let columns = {
    difficulty: {value: t => -t.rank, show: t => diff_span(t.difficulty)},
    victors: {value: t => t.victors, show: t => t.victors},
    quality: {value: t => -QUALITY_ORDER[t.quality], show: t => quality_span(t.quality), has: t => t.quality != null},
    enjoyability: {value: tower_enjoyability, show: t => enjoyability_span(tower_enjoyability(t)), has: t => tower_enjoyability(t) != null},
    length: {value: t => t.length, show: t => `${t.length}+`, has: t => t.length},
};

let check_errors = {
    missing: "Badge not found.",
    private: "Your inventory is private.",
    busy: "API busy, try again in a minute.",
    error: "Could not check. Try again later.",
};

let creators_expanded = false;

function diff_range() {
    return [+$("#diff-min").val(), +$("#diff-max").val()];
}

export function render_towers() {
    let sort = read_sort("tower", "difficulty");
    let search = query();
    let place = $("#game-filter").val();
    let [low, high] = diff_range();

    let matches = towers.filter(t => state.tower_names[t.id].some(name => name.includes(search)) && t.difficulty >= low && t.difficulty <= high && (!place || t.places.some(p => p[0] == place)));
    let sorted = sort_items(matches, columns, sort, (a, b, sign) => sign * (b.rank - a.rank));
    render_rows("towers-table", sorted, t => tower_row(t, td_right(columns[sort.key].show(t)), state.my_done.has(t.id) ? "tower-link-done" : "tower-link", `data-id="${t.id}"`));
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

function init_range() {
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
    show_range();
}

function places_html(tower) {
    return tower.places.map(([abbr, extra]) => {
        let href = abbr == "Place" ? tower.place_link : state.game_lookup[abbr]?.link;
        let label = esc([abbr, extra].filter(Boolean).join(", "));
        return href ? `<a href='${esc(href)}' target='_blank'>${label}</a>` : label;
    }).join(" / ");
}

function row_html(label, value) {
    return `<span class="label">${label}</span><span>${value}</span>`;
}

function show_info(selector, content, method = "html") {
    $(selector)[method](content).toggle(Boolean(content));
}

function render_tower_creators(creators) {
    let creator_links = names => names.map(c => {
        let player = find_player(c);
        return player ? entity_link("u", player.id, esc(c)) : esc(c);
    }).join(", ");
    let toggle = label => `<button type="button" class="link-button" data-action="toggle-creators">${label}</button>`;
    if (creators.length <= 5) return creator_links(creators);
    if (creators_expanded) return `${creator_links(creators)} ${toggle("(Show Less)")}`;
    return `${creator_links(creators.slice(0, 4))}, ${toggle(`and ${creators.length - 4} other creators`)}`;
}

function render_enjoyability(tower) {
    let player = checked_player();
    show_info("#tower-enjoyability", row_html("Enjoyability", `${enjoyability_span(tower_enjoyability(tower))} (${tower.votes == 1 ? "1 vote" : `${tower.votes || "no"} votes`})`));
    show_info("#tower-check", player && tower.checkable && !state.my_done.has(tower.id) ? `<span class="label">Badge</span><span><button id="check-badge">Check</button> <span id="check-error"></span></span>` : "");
    show_info("#tower-rating", player && state.my_done.has(tower.id) ? row_html("Your rating", `<input type="number" id="my-rating" min="0" max="100" value="${mine[tower.id] ?? ""}"> <button id="rating-save">Save</button> <span id="rating-error"></span>`) : "");
}

function init_actions() {
    $(document).on("click", '[data-action="toggle-creators"]', () => {
        creators_expanded = !creators_expanded;
        $("#tower-creator").html(row_html("Creators", render_tower_creators(state.tower_lookup[state.tower_id].creators)));
    });

    $(document).on("click", "#rating-save", function () {
        let rating = $("#my-rating").val().trim();
        rating = rating == "" ? null : Number(rating);
        fetch("/enjoyability", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({tower_id: state.tower_id, rating})}).then(r => r.json().then(body => ({ok: r.ok, body}))).then(({ok, body}) => {
            if (!ok) return $("#rating-error").text(body.error);
            let tower = state.tower_lookup[state.tower_id];
            tower.enjoyability = body.enjoyability;
            tower.votes = body.votes;
            if (rating == null) delete mine[tower.id];
            else mine[tower.id] = rating;
            for (let p of packs) state.pack_info[p.id].avg_enjoyability = avg_enjoyability(p.towers);
            render_enjoyability(tower);
        });
    });

    $(document).on("click", "#check-badge", function () {
        $(this).prop("disabled", true);
        check_badge(state.tower_id);
    });
}

function check_badge(id, tries = 0) {
    let slow = setTimeout(() => $("#check-error").text("Waiting for your turn..."), 6000);
    fetch("/check_tower", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({tower_id: id})}).then(r => r.json()).catch(() => ({status: "error"})).then(({status, seconds}) => {
        clearTimeout(slow);
        if (status == "busy" && tries < 5) {
            $("#check-error").text("Waiting for your turn...");
            return setTimeout(() => check_badge(id, tries + 1), 3000);
        }
        if (status != "added" && status != "have") {
            $("#check-badge").prop("disabled", false);
            return $("#check-error").text(status == "wait" ? `Try again in ${Math.floor(seconds / 60)}m ${seconds % 60}s.` : check_errors[status] || check_errors.error);
        }
        window.location.reload();
    });
}

export function open_tower(id) {
    state.tower_id = id;
    creators_expanded = false;
    open_page("Towers", true);
    let tower = state.tower_lookup[id];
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
    $("#tower-victor-count").html(tower.victors);
    show_info("#tower-quality", tower.quality ? row_html("Quality", quality_span(tower.quality)) : "");
    render_enjoyability(tower);
    show_info("#tower-length", tower.length ? row_html("Length", `${tower.length}+ minutes`) : "");
    let tower_packs = packs.filter(pack => pack.towers.includes(id));
    show_info("#tower-packs", tower_packs.length ? row_html("Packs", tower_packs.map(pack => entity_link("pk", pack.id, esc(pack.name))).join(", ")) : "");
    $("#tower-victors").empty();
    fetch_json(`/api/tower/${id}/victors.js`).then(ids => {
        if (state.tower_id == id) render_victors("tower-victors", ids, "No SCLP victors yet");
    });
}

export function init_towers() {
    bind_sort("tower", "difficulty", "desc", render_towers);
    $("#game-filter").html("<option value=''>All</option><option value='Place'>Place</option>");
    for (let game of games) {
        $("#game-filter").append(`<option value='${esc(game.abbr)}'>${esc(game.abbr)}</option>`);
    }
    init_range();
    init_actions();
    openers.t = key => open_tower(parseInt(key));
    searches.Towers = render_towers;
}
