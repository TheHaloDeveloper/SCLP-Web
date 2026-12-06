import {state, countries, my_country} from "/static/js/state.js";
import {esc} from "/static/js/util.js";
import {diff_row, empty_row} from "/static/js/table.js";

let created = false;
let onboarding = false;
let saved = my_country;
let picked = null;

let errors = {
    private: "Your Roblox inventory is private. Make it public and try again.",
    limit: "Daily limit reached. Try again tomorrow.",
    busy: "Busy right now. Try again in a minute.",
    error: "Something went wrong. Try again later.",
};

let path = "/create_profile";
let found = false;

function show(step) {
    for (let name of ["checking", "done", "country", "discord"]) $(`#onboard-${name}`).toggleClass("hidden", name != step);
}

function request(tries = 0) {
    show("checking");
    $("#onboard").removeClass("hidden");
    $("#onboard-status").text(tries ? "Waiting for your turn..." : "Checking your badges...");
    $("#onboard-spin").removeClass("hidden");
    $("#onboard-retry").addClass("hidden");
    let slow = setTimeout(() => $("#onboard-status").text("Waiting for your turn..."), 6000);
    fetch(path, {method: "POST"}).then(r => r.json()).catch(() => ({status: "error"})).then(({status, towers, count, seconds}) => {
        clearTimeout(slow);
        if (status == "busy" && tries < 5) return setTimeout(() => request(tries + 1), 3000);
        if (status != "created" && status != "exists" && status != "done") {
            $("#onboard-status").text(status == "wait" ? `Try again in ${Math.floor(seconds / 60)}m ${seconds % 60}s.` : errors[status] || errors.error);
            $("#onboard-spin").addClass("hidden");
            $("#onboard-retry").toggleClass("hidden", status == "wait" || status == "limit");
            return;
        }
        let recheck = status == "done";
        found = recheck && count > 0;
        created = !recheck;
        $("#onboard-done-title").text(recheck ? `Added ${count} ${count == 1 ? "completion" : "completions"}` : "Profile created");
        $("#onboard-towers").html(towers.length ? towers.map(id => diff_row(state.tower_lookup[id])).join("") : empty_row("No towers found")).toggleClass("hidden", recheck && !found);
        $("#onboard-towers [data-open]").removeAttr("data-open");
        $("#onboard-more").text(count > 10 ? `+ ${count - 10} more` : "").toggleClass("hidden", count <= 10);
        $("#onboard-next").toggleClass("hidden", recheck);
        $("#onboard-finish").toggleClass("hidden", !recheck);
        show("done");
    });
}

function start(next) {
    path = next;
    request();
}

function country_button() {
    let changed = picked != saved;
    $("#country-save").text(onboarding ? (picked ? "Next" : "Skip") : "Save").prop("disabled", !onboarding && !changed);
}

function open_country(first) {
    onboarding = first;
    picked = first ? null : saved;
    $("#country-title").text(first ? "Where are you from?" : "Country");
    $("#country-search").val("");
    $("#country-error").addClass("hidden");
    $("#country-list").removeClass("busy").html(Object.entries(countries).sort((a, b) => a[1].localeCompare(b[1])).map(([code, name]) => `<div class="country-row${code == picked ? " on" : ""}" data-code="${code}" data-name="${esc(name.toLowerCase())}"><span class="fi fi-${code}"></span><span>${esc(name)}</span></div>`).join("") + `<p id="country-empty" class="hidden">No countries found</p>`);
    country_button();
    show("country");
    $("#onboard").removeClass("hidden");
    let row = $("#country-list .on")[0];
    if (row) $("#country-list")[0].scrollTop = row.offsetTop - 120;
}

function save_country() {
    if (onboarding && !picked) return show("discord");
    $("#country-list").addClass("busy");
    $("#country-save").prop("disabled", true);
    $("#country-error").addClass("hidden");
    fetch("/country", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({code: picked})}).then(r => r.ok ? r.json() : Promise.reject()).then(() => {
        saved = picked;
        if (onboarding) show("discord");
        else location.reload();
    }).catch(() => {
        $("#country-list").removeClass("busy");
        $("#country-error").removeClass("hidden");
        country_button();
    });
}

export function init_onboard() {
    if (!$("#onboard").length) return;
    $("#create-profile").on("click", e => {
        e.preventDefault();
        $("#account").removeAttr("open");
        start("/create_profile");
    });
    $(document).on("click", ".recheck", e => {
        e.preventDefault();
        $("#account").removeAttr("open");
        start("/recheck");
    });
    $("#onboard-retry").on("click", () => request());
    $("#onboard-finish").on("click", () => found ? location.reload() : $("#onboard").addClass("hidden"));
    $("#onboard-next").on("click", () => open_country(true));
    $("#country-open").on("click", e => {
        e.preventDefault();
        $("#account").removeAttr("open");
        open_country(false);
    });
    $("#country-list").on("click", ".country-row", function () {
        picked = picked == this.dataset.code ? null : this.dataset.code;
        $(".country-row").removeClass("on");
        if (picked) $(this).addClass("on");
        country_button();
    });
    $("#country-search").on("input", function () {
        let search = this.value.trim().toLowerCase();
        $(".country-row").each((i, row) => $(row).toggleClass("hidden", !row.dataset.name.includes(search)));
        $("#country-empty").toggleClass("hidden", $(".country-row:not(.hidden)").length > 0);
    });
    $("#country-save").on("click", save_country);
    $("#country-flag").addClass(my_country ? `fi fi-${my_country}` : "");
    $("#onboard-close").on("click", () => created ? location.assign("/?page=home") : found ? location.reload() : $("#onboard").addClass("hidden"));
    let params = new URLSearchParams(location.search);
    if (params.has("create") && $("#create-profile").length) start("/create_profile");
    if (params.has("country") && $("#country-open").length) open_country(false);
}
