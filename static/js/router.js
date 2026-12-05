import {state} from "/static/js/state.js";

export let openers = {};
export let searches = {};

let pages = ["Home", "Towers", "Leaderboard", "Packs", "SCoTW"];

let search_slots = {
    "Towers": "#towers-search",
    "Leaderboard": "#players-search",
    "Packs": "#packs-search",
    "SCoTW": "#scotw-search",
};

let restoring = false;

export function query() {
    return $("#search").val().toLowerCase();
}

function current_url() {
    let qs = `page=${state.page.toLowerCase()}`;
    if (state.detail && state.page == "Towers") qs = `t=${state.tower_id}`;
    else if (state.detail && state.page == "Leaderboard") qs = `u=${encodeURIComponent(state.player_id)}`;
    else if (state.detail && state.page == "Packs") qs = `pk=${state.pack_id}`;
    return `${window.location.pathname}?${qs}`;
}

export function open_page(page_name, detail = false) {
    let changed = page_name != state.page;
    state.page = page_name;
    state.detail = detail;
    $(".nav-link").each(function () {
        $(this).toggleClass("active", $(this).data("page") == page_name);
    });
    $("#menu-label").text(page_name);
    document.querySelector(".nav-link.active")?.scrollIntoView({inline: "center", block: "nearest"});
    for (let page of pages) {
        $(`#${page.toLowerCase()}-page`).toggleClass("hidden", page != page_name).toggleClass("detail", detail);
    }
    if (changed && search_slots[page_name]) {
        $("#search").appendTo(search_slots[page_name]).val("");
    }
    if (!restoring) window.history.pushState({page: state.page}, '', current_url());
}

export function restore(fn) {
    restoring = true;
    fn();
    restoring = false;
}

export function route(params) {
    let page_name = pages.find(p => p.toLowerCase() == (params.get("page") || "").toLowerCase());
    if (params.get("t")) openers.t(params.get("t"));
    else if (params.get("u")) openers.u(params.get("u"));
    else if (params.get("pk")) openers.pk(params.get("pk"));
    else if (page_name) open_page(page_name);
    else return false;
    return true;
}

export function init_router() {
    $("#nav-links").on("click", ".nav-link", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.which > 1) return;
        e.preventDefault();
        $("#nav").removeClass("open");
        open_page($(this).data("page"));
    });
    $("#menu").on("click", () => $("#nav").toggleClass("open"));
    $("#search").on("input", () => searches[state.page]?.());

    $(document).on("click", ".back", () => open_page(state.page));
    $(document).on("click", e => {
        if (!$(e.target).closest("#nav-links, #menu").length) $("#nav").removeClass("open");
        if (!$(e.target).closest("#account").length) $("#account").removeAttr("open");
    });

    $(document).on("click", "[data-open]", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.which > 1) return;
        e.preventDefault();
        openers[this.dataset.open](decodeURIComponent(this.dataset.key), this.dataset.rank);
    });
    $(document).on("mousedown", "button[data-open]", function (e) {
        if (e.button != 1) return;
        e.preventDefault();
        window.open(`/?${this.dataset.open}=${this.dataset.key}`, "_blank", "noopener");
    });

    window.addEventListener("popstate", event => restore(() => {
        if (!route(new URLSearchParams(window.location.search)) && event.state && event.state.page) {
            open_page(event.state.page);
        }
    }));
}

export function replace_url() {
    window.history.replaceState({page: state.page}, '', current_url());
}
