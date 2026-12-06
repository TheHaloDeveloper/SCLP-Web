import {state} from "/static/js/state.js";
import {diff_row, empty_row} from "/static/js/table.js";

let created = false;

let errors = {
    private: "Your Roblox inventory is private. Make it public and try again.",
    wait: "Too many attempts. Try again in a few minutes.",
    error: "Something went wrong. Try again later.",
};

function show(step) {
    for (let name of ["checking", "done", "discord"]) $(`#onboard-${name}`).toggleClass("hidden", name != step);
}

function create() {
    show("checking");
    $("#onboard").removeClass("hidden");
    $("#onboard-status").text("Checking your badges...");
    $("#onboard-spin").removeClass("hidden");
    $("#onboard-retry").addClass("hidden");
    
    fetch("/create_profile", {method: "POST"}).then(r => r.json()).catch(() => ({status: "error"})).then(({status, towers, count}) => {
        if (status != "created" && status != "exists") {
            $("#onboard-status").text(errors[status] || errors.error);
            $("#onboard-spin").addClass("hidden");
            $("#onboard-retry").toggleClass("hidden", status == "wait");
            return;
        }
        created = true;
        $("#onboard-towers").html(towers.length ? towers.map(id => diff_row(state.tower_lookup[id])).join("") : empty_row("No towers found"));
        $("#onboard-towers [data-open]").removeAttr("data-open");
        $("#onboard-more").text(count > 10 ? `+ ${count - 10} more` : "").toggleClass("hidden", count <= 10);
        show("done");
    });
}

export function init_onboard() {
    if (!$("#onboard").length) return;
    $("#create-profile").on("click", e => {
        e.preventDefault();
        create();
    });
    $("#onboard-retry").on("click", create);
    $("#onboard-next").on("click", () => show("discord"));
    $("#onboard-close").on("click", () => created ? location.assign("/?page=home") : $("#onboard").addClass("hidden"));
    let avatar = $("#onboard-avatar").on("error", () => avatar.addClass("hidden"));
    if (avatar.length && avatar[0].complete && !avatar[0].naturalWidth) avatar.addClass("hidden");
    if (new URLSearchParams(location.search).has("create")) create();
}
